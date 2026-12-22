import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';

import type { JobCostItem, Quote, Sketch } from '@/types/database';
import { createJob, deleteJobIfEmpty } from '@/lib/invoicing/jobs';
import { nextNumber } from '@/lib/invoicing/server';
import { computeTotals } from '@/lib/invoicing/shared';
import { serverError } from '@/lib/api-error';
import { createAdminClient } from '@/utils/supabase/server-admin';

const QUOTES_BUCKET = 'donsfns_quotes';

/**
 * Duplicate: a new draft quote on a new job with the same client, line items, notes,
 * sketch and cost sheet, dated today. Nothing about sending or signing carries over.
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const db = createAdminClient();
  const { data: raw } = await db
    .from('quotes')
    .select('*, jobs(sketches, job_cost_items(*))')
    .eq('id', id)
    .single();
  if (!raw) return NextResponse.json({ error: 'Quote not found' }, { status: 404 });
  const quote = raw as unknown as Quote & {
    jobs: { sketches: Sketch[]; job_cost_items: (JobCostItem & { position: number })[] };
  };

  // Each job owns its sketch files (they're deleted with the job), so copy them
  const sketches: Sketch[] = [];
  for (const s of quote.jobs.sketches ?? []) {
    const ext = s.path.split('.').pop();
    const path = `sketches/${crypto.randomUUID()}.${ext}`;
    const { error } = await db.storage.from(QUOTES_BUCKET).copy(s.path, path);
    if (!error) sketches.push({ ...s, path });
  }

  const job = await createJob(db, quote.client_id, 'quoted', sketches);
  if ('error' in job) return NextResponse.json({ error: job.error }, { status: 500 });

  const { data: row, error } = await db
    .from('quotes')
    .insert({
      client_id: quote.client_id,
      job_id: job.id,
      issue_date: new Date().toISOString().split('T')[0],
      line_items: quote.line_items,
      tax_rate: quote.tax_rate,
      gst_exempt: quote.gst_exempt,
      deposit_rate: quote.deposit_rate,
      notes: quote.notes,
      ...computeTotals(quote.line_items, quote.tax_rate),
      quote_number: await nextNumber(db, 'quotes'),
    })
    .select('id')
    .single();
  if (error) {
    await deleteJobIfEmpty(db, job.id);
    return serverError(error);
  }

  const costItems = [...(quote.jobs.job_cost_items ?? [])].sort(
    (a, b) => a.position - b.position
  );
  if (costItems.length) {
    await db.from('job_cost_items').insert(
      costItems.map((c, position) => ({
        description: c.description,
        supplier: c.supplier,
        cost: c.cost,
        multiplier: c.multiplier,
        markup_pct: c.markup_pct,
        notes: c.notes,
        job_id: job.id,
        position,
      }))
    );
  }
  revalidatePath('/invoicing/quotes');
  return NextResponse.json({ id: row.id }, { status: 201 });
}
