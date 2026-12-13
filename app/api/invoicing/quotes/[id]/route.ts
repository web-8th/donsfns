import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';

import { deleteJobIfEmpty, syncJobClient } from '@/lib/invoicing/jobs';
import { quoteInputSchema } from '@/lib/invoicing/quote-input';
import { computeTotals } from '@/lib/invoicing/shared';
import { isInvoiced, jobQuotes, syncSplit } from '@/lib/invoicing/split';
import { createAdminClient } from '@/utils/supabase/server-admin';

// Accepted quotes are the signed agreement; cancelled ones are closed.
const LOCKED = ['accepted', 'cancelled'];

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const parsed = quoteInputSchema.safeParse(await request.json());
  if (!parsed.success)
    return NextResponse.json({ error: 'Invalid quote' }, { status: 400 });
  const { cost_items, sketches, ...q } = parsed.data;

  const db = createAdminClient();
  const { data: cur } = await db
    .from('quotes')
    .select('status, job_id')
    .eq('id', id)
    .single();
  if (!cur) return NextResponse.json({ error: 'Quote not found' }, { status: 404 });
  if (LOCKED.includes(cur.status)) {
    return NextResponse.json({ error: `Quote is ${cur.status}` }, { status: 409 });
  }
  // Split job: scope is shared, so it can't change once any party is invoiced
  const parties = await jobQuotes(db, cur.job_id);
  if (parties.length > 1 && parties.some(isInvoiced)) {
    return NextResponse.json(
      { error: 'A party on this job is already invoiced, so the scope is final.' },
      { status: 409 }
    );
  }

  const taxRate = q.gst_exempt ? 0 : q.tax_rate;
  const { error } = await db
    .from('quotes')
    .update({
      ...q,
      tax_rate: taxRate,
      notes: q.notes ?? null,
      ...computeTotals(q.line_items, taxRate),
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Same scope and fresh share totals for every party of a split job
  const synced = await syncSplit(db, cur.job_id, {
    line_items: q.line_items,
    notes: q.notes ?? null,
  });
  if (synced.error) return NextResponse.json({ error: synced.error }, { status: 409 });

  await db
    .from('jobs')
    .update({ sketches, updated_at: new Date().toISOString() })
    .eq('id', cur.job_id);
  await syncJobClient(db, cur.job_id, q.client_id);
  await db.from('job_cost_items').delete().eq('job_id', cur.job_id);
  if (cost_items.length) {
    await db
      .from('job_cost_items')
      .insert(cost_items.map((c, position) => ({ ...c, job_id: cur.job_id, position })));
  }

  revalidatePath('/invoicing', 'layout');
  return NextResponse.json({});
}

// Only drafts can be deleted; anything sent is part of the record.
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const db = createAdminClient();
  const { data: cur } = await db.from('quotes').select('job_id').eq('id', id).single();
  if (cur && (await jobQuotes(db, cur.job_id)).length > 1) {
    return NextResponse.json(
      {
        error: 'This quote is part of a split. Remove the party from the split instead.',
      },
      { status: 409 }
    );
  }
  const { data, error } = await db
    .from('quotes')
    .delete()
    .eq('id', id)
    .eq('status', 'draft')
    .select('job_id');
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data?.length) {
    return NextResponse.json(
      { error: 'Only draft quotes can be deleted' },
      { status: 409 }
    );
  }
  await deleteJobIfEmpty(db, data[0].job_id);
  revalidatePath('/invoicing/quotes');
  return NextResponse.json({});
}
