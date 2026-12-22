import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';

import { createJob, deleteJobIfEmpty } from '@/lib/invoicing/jobs';
import { quoteInputSchema } from '@/lib/invoicing/quote-input';
import { nextNumber } from '@/lib/invoicing/server';
import { computeTotals } from '@/lib/invoicing/shared';
import { serverError } from '@/lib/api-error';
import { createAdminClient } from '@/utils/supabase/server-admin';

// New quote = new job (status "quoted"). The sketch and cost sheet live on the job.
export async function POST(request: NextRequest) {
  const parsed = quoteInputSchema.safeParse(await request.json());
  if (!parsed.success)
    return NextResponse.json({ error: 'Invalid quote' }, { status: 400 });
  const { cost_items, sketches, ...q } = parsed.data;
  const taxRate = q.gst_exempt ? 0 : q.tax_rate;

  const db = createAdminClient();
  const job = await createJob(db, q.client_id, 'quoted', sketches);
  if ('error' in job) return NextResponse.json({ error: job.error }, { status: 500 });

  const { data: row, error } = await db
    .from('quotes')
    .insert({
      ...q,
      job_id: job.id,
      tax_rate: taxRate,
      notes: q.notes ?? null,
      // Totals are recomputed here, never trusted from the browser
      ...computeTotals(q.line_items, taxRate),
      quote_number: await nextNumber(db, 'quotes'),
    })
    .select('id')
    .single();
  if (error) {
    await deleteJobIfEmpty(db, job.id);
    return serverError(error);
  }

  if (cost_items.length) {
    await db
      .from('job_cost_items')
      .insert(cost_items.map((c, position) => ({ ...c, job_id: job.id, position })));
  }
  revalidatePath('/invoicing/quotes');
  return NextResponse.json({ id: row.id }, { status: 201 });
}
