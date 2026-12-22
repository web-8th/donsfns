import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';

import { nextNumber } from '@/lib/invoicing/server';
import { addDays, BALANCE_DUE_DAYS, pct, round2 } from '@/lib/invoicing/shared';
import type { Quote } from '@/types/database';
import { serverError } from '@/lib/api-error';
import { createAdminClient } from '@/utils/supabase/server-admin';

/**
 * Mark complete: the accepted quote becomes a draft invoice due in 7 days, and the job
 * is completed. Don reviews the invoice (extras go on as line items) and sends it; the
 * invoice shows the deposit paid and asks for the balance.
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const db = createAdminClient();
  const { data: raw } = await db.from('quotes').select('*').eq('id', id).single();
  if (!raw) return NextResponse.json({ error: 'Quote not found' }, { status: 404 });
  const quote = raw as unknown as Quote;
  if (quote.status !== 'accepted' || !quote.accepted_snapshot) {
    return NextResponse.json({ error: 'Only accepted quotes' }, { status: 409 });
  }

  const { data: existing } = await db
    .from('invoices')
    .select('id')
    .eq('quote_id', id)
    .maybeSingle();
  if (existing) return NextResponse.json({ id: existing.id });

  // Bill exactly what was accepted; never the cost sheet. A split party's invoice keeps
  // the full scope and credits the other parties' share as one line, so the subtotal
  // matches the accepted share to the cent.
  const s = quote.accepted_snapshot;
  const today = new Date().toISOString().slice(0, 10);
  const credit = round2(s.subtotal - (s.job_subtotal ?? s.subtotal));
  const line_items = credit
    ? [
        ...s.line_items,
        {
          description: `Shared fence: other parties' share (${pct(1 - (s.share_rate ?? 1))})`,
          quantity: 1,
          rate: credit,
          amount: credit,
          hide_rate: true,
        },
      ]
    : s.line_items;
  const { data: row, error } = await db
    .from('invoices')
    .insert({
      invoice_number: await nextNumber(db, 'invoices'),
      client_id: quote.client_id,
      job_id: quote.job_id,
      quote_id: id,
      issue_date: today,
      due_date: addDays(today, BALANCE_DUE_DAYS),
      line_items,
      subtotal: s.subtotal,
      tax_rate: s.tax_rate,
      tax_amount: s.tax_amount,
      total: s.total,
      gst_exempt: !!s.gst_exempt,
      notes: s.notes,
    })
    .select('id')
    .single();
  // Unique quote_id: a double click loses the race and gets the first invoice
  if (error?.code === '23505') {
    const { data } = await db.from('invoices').select('id').eq('quote_id', id).single();
    return NextResponse.json({ id: data?.id });
  }
  if (error) return serverError(error);

  const now = new Date().toISOString();
  await db
    .from('jobs')
    .update({ status: 'completed', completed_at: now, updated_at: now })
    .eq('id', quote.job_id)
    .in('status', ['accepted', 'in_progress']);

  revalidatePath('/invoicing', 'layout');
  return NextResponse.json({ id: row.id }, { status: 201 });
}
