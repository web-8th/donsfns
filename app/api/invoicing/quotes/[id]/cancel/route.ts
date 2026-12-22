import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { buildCancellationHtml } from '@/lib/invoicing/quote-email';
import { logActivity, logEmail, paidToward, sendEmail } from '@/lib/invoicing/server';
import { owing } from '@/lib/invoicing/shared';
import type { Client, Quote } from '@/types/database';
import { serverError } from '@/lib/api-error';
import { createAdminClient } from '@/utils/supabase/server-admin';

// Restocking fee: Don's cost when materials were already brought in (fuel, return, handling)
const schema = z.object({ fee: z.number().min(0).default(0) });

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success)
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  const db = createAdminClient();

  const { data: raw } = await db
    .from('quotes')
    .select('*, clients(*)')
    .eq('id', id)
    .single();
  if (!raw) return NextResponse.json({ error: 'Quote not found' }, { status: 404 });
  const quote = raw as unknown as Quote & { clients: Client };
  if (!['sent', 'changes_requested', 'accepted'].includes(quote.status)) {
    return NextResponse.json(
      { error: `A ${quote.status} quote can't be cancelled` },
      { status: 409 }
    );
  }
  const { count: invoiced } = await db
    .from('invoices')
    .select('id', { count: 'exact', head: true })
    .eq('quote_id', id);
  if (invoiced) {
    return NextResponse.json({ error: 'This job is already invoiced' }, { status: 409 });
  }

  const paid = await paidToward(db, { quote_id: id });
  const fee = parsed.data.fee;
  if (fee > paid) {
    return NextResponse.json(
      { error: 'The restocking fee can only come out of money already paid' },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const { data, error } = await db
    .from('quotes')
    .update({ status: 'cancelled', cancelled_at: now, cancel_fee: fee, updated_at: now })
    .eq('id', id)
    .eq('status', quote.status)
    .select('id');
  if (error) return serverError(error);
  if (!data?.length)
    return NextResponse.json({ error: 'Quote changed, refresh' }, { status: 409 });
  // Split job: stays open while another party is still in
  const { count: others } = await db
    .from('quotes')
    .select('id', { count: 'exact', head: true })
    .eq('job_id', quote.job_id)
    .not('status', 'in', '(declined,cancelled)');
  if (!others) {
    await db
      .from('jobs')
      .update({ status: 'cancelled', updated_at: now })
      .eq('id', quote.job_id)
      .not('status', 'in', '(completed,paid)');
  }

  const refund = owing(paid, fee);
  // Tell the customer only once they had accepted; an unanswered quote just closes
  if (quote.status === 'accepted' && quote.accepted_snapshot) {
    const { data: sent, error: mailErr } = await sendEmail(
      quote.clients.email,
      `Quote ${quote.quote_number} cancelled`,
      buildCancellationHtml({ s: quote.accepted_snapshot, paid, fee, refund })
    );
    if (mailErr) console.error('Cancellation email failed:', mailErr.message);
    else {
      await logEmail(db, {
        job_id: quote.job_id,
        quote_id: id,
        kind: 'cancellation',
        recipient_email: quote.clients.email,
        resend_message_id: sent?.id,
      });
    }
  }
  await logActivity(
    db,
    {
      job_id: quote.job_id,
      quote_id: id,
      type: 'cancelled',
      message: `Quote ${quote.quote_number} (${quote.clients.name}) cancelled${refund ? `. Refund owed: $${refund.toFixed(2)}` : ''}`,
    },
    { email: false }
  );

  revalidatePath('/invoicing', 'layout');
  return NextResponse.json({ refund });
}
