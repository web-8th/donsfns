import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';

import { buildQuoteEmailHtml } from '@/lib/invoicing/quote-email';
import { sendDocument } from '@/lib/invoicing/send-document';
import {
  buildQuoteSnapshot,
  ETRANSFER_MISSING,
  etransferEmail,
  getSettings,
  GST_NUMBER_MISSING,
  QUOTES_BUCKET,
  renderQuotePdf,
} from '@/lib/invoicing/server';
import { QUOTE_EXPIRY_DAYS } from '@/lib/invoicing/shared';
import type { Client, Quote, Sketch } from '@/types/database';
import { createAdminClient } from '@/utils/supabase/server-admin';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const db = createAdminClient();

  const { data: raw, error: qErr } = await db
    .from('quotes')
    .select('*, clients(*), jobs(sketches)')
    .eq('id', id)
    .single();
  if (qErr || !raw) {
    return NextResponse.json(
      { error: qErr?.message ?? 'Quote not found' },
      { status: 404 }
    );
  }

  const quote = raw as unknown as Quote & {
    clients: Client;
    jobs: { sketches: Sketch[] };
  };
  if (quote.status === 'accepted' || quote.status === 'cancelled') {
    return NextResponse.json(
      { error: `A ${quote.status} quote cannot be resent` },
      { status: 409 }
    );
  }

  const settings = await getSettings(db);
  if (quote.tax_rate > 0 && !settings.gst_number) {
    return NextResponse.json({ error: GST_NUMBER_MISSING }, { status: 400 });
  }
  if (!etransferEmail(settings)) {
    return NextResponse.json({ error: ETRANSFER_MISSING }, { status: 400 });
  }

  const now = new Date();
  // Each send restarts the expiry, so resending an expired quote extends it.
  const expires_at = new Date(now.getTime() + QUOTE_EXPIRY_DAYS * 864e5).toISOString();
  const snapshot = buildQuoteSnapshot(
    quote,
    quote.jobs.sketches ?? [],
    settings,
    expires_at
  );
  const sent_at = now.toISOString();

  const result = await sendDocument({
    renderPdf: () => renderQuotePdf(db, snapshot),
    bucket: QUOTES_BUCKET,
    filePath: `quotes/${quote.quote_number}_${now.getTime()}.pdf`,
    to: quote.clients.email,
    subject: `Quote ${quote.quote_number} from Don's Fences & Services`,
    html: buildQuoteEmailHtml(snapshot, `${request.nextUrl.origin}/quote/${quote.token}`),
    attachmentName: `${quote.quote_number}.pdf`,
    log: { table: 'quote_email_log', fk: { quote_id: id }, snapshot },
    sentAt: sent_at,
  });
  if (result.error) return NextResponse.json({ error: result.error }, { status: 500 });

  await db
    .from('quotes')
    .update({ status: 'sent', sent_at, expires_at, updated_at: sent_at })
    .eq('id', id);
  // A revised quote after a decline or expiry reopens the job
  await db
    .from('jobs')
    .update({ status: 'quoted', updated_at: sent_at })
    .eq('id', quote.job_id)
    .in('status', ['declined', 'expired']);

  revalidatePath(`/invoicing/quotes/${id}`);
  revalidatePath('/invoicing/quotes');
  return NextResponse.json({});
}
