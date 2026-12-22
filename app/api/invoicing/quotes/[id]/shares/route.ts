import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { logActivity, nextNumber } from '@/lib/invoicing/server';
import { DEFAULT_TAX_PCT, pct } from '@/lib/invoicing/shared';
import { isInvoiced, jobQuotes, syncSplit } from '@/lib/invoicing/split';
import { serverError } from '@/lib/api-error';
import { createAdminClient } from '@/utils/supabase/server-admin';

const schema = z.object({
  parties: z
    .array(
      z.object({
        // Existing party's quote, or a new party (client_id only)
        quote_id: z.string().uuid().optional(),
        client_id: z.string().uuid(),
        rate: z.number().gt(0).lte(1),
      })
    )
    .min(1)
    .max(10),
});

/**
 * Sets who shares a job and in what proportion. Covers splitting a quote with a
 * neighbour, re-splitting, one party taking the full amount after the other declines
 * (one party at 100%), and dropping a party. A dropped party's draft is deleted;
 * a sent one is cancelled. Parties whose price changes must re-sign.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success)
    return NextResponse.json({ error: 'Invalid split' }, { status: 400 });
  const { parties } = parsed.data;

  const total = parties.reduce((t, p) => t + p.rate, 0);
  if (Math.abs(total - 1) > 1e-6) {
    return NextResponse.json({ error: 'Shares must add up to 100%' }, { status: 400 });
  }
  const clientIds = parties.map((p) => p.client_id);
  if (new Set(clientIds).size !== clientIds.length) {
    return NextResponse.json(
      { error: 'Each client can only be in once' },
      { status: 400 }
    );
  }

  const db = createAdminClient();
  const { data: source } = await db.from('quotes').select('*').eq('id', id).single();
  if (!source || source.status === 'cancelled') {
    return NextResponse.json({ error: 'Quote not found' }, { status: 404 });
  }
  const current = await jobQuotes(db, source.job_id);
  if (current.some(isInvoiced)) {
    return NextResponse.json(
      { error: 'A party on this job is already invoiced, so the split is final.' },
      { status: 409 }
    );
  }
  const byId = new Map(current.map((q) => [q.id, q]));
  if (parties.some((p) => p.quote_id && !byId.has(p.quote_id))) {
    return NextResponse.json({ error: 'Unknown party' }, { status: 400 });
  }
  if (
    parties.some((p) => p.quote_id && byId.get(p.quote_id)!.client_id !== p.client_id)
  ) {
    return NextResponse.json(
      { error: "An existing party's client can't change here" },
      { status: 400 }
    );
  }

  // Dropped parties: refuse if they paid anything (cancel them with a refund instead)
  const keep = new Set(parties.map((p) => p.quote_id).filter(Boolean));
  const dropped = current.filter((q) => !keep.has(q.id));
  if (dropped.length) {
    const { count } = await db
      .from('payments')
      .select('id', { count: 'exact', head: true })
      .in(
        'quote_id',
        dropped.map((q) => q.id)
      );
    if (count) {
      return NextResponse.json(
        {
          error:
            'A party you removed has paid. Use Cancel Quote on their quote to refund them first.',
        },
        { status: 409 }
      );
    }
  }

  const now = new Date().toISOString();
  for (const q of dropped) {
    if (q.status === 'draft') await db.from('quotes').delete().eq('id', q.id);
    else {
      await db
        .from('quotes')
        .update({ status: 'cancelled', cancelled_at: now, updated_at: now })
        .eq('id', q.id);
    }
  }

  // New parties copy the scope; GST follows each client's own exemption
  const newOnes = parties.filter((p) => !p.quote_id);
  if (newOnes.length) {
    const { data: clients } = await db
      .from('clients')
      .select('id, gst_exempt')
      .in(
        'id',
        newOnes.map((p) => p.client_id)
      );
    const exempt = new Map((clients ?? []).map((c) => [c.id, !!c.gst_exempt]));
    const baseRate = source.gst_exempt ? DEFAULT_TAX_PCT / 100 : Number(source.tax_rate);
    for (const p of newOnes) {
      if (!exempt.has(p.client_id)) {
        return NextResponse.json({ error: 'Client not found' }, { status: 400 });
      }
      const { error } = await db.from('quotes').insert({
        quote_number: await nextNumber(db, 'quotes'),
        job_id: source.job_id,
        client_id: p.client_id,
        issue_date: now.slice(0, 10),
        line_items: source.line_items,
        notes: source.notes,
        deposit_rate: source.deposit_rate,
        gst_exempt: exempt.get(p.client_id),
        tax_rate: exempt.get(p.client_id) ? 0 : baseRate,
        share_rate: p.rate,
      });
      if (error) return serverError(error);
    }
  }

  for (const p of parties.filter((p) => p.quote_id)) {
    await db.from('quotes').update({ share_rate: p.rate }).eq('id', p.quote_id!);
  }

  const synced = await syncSplit(db, source.job_id);
  if (synced.error) return NextResponse.json({ error: synced.error }, { status: 409 });

  const after = await jobQuotes(db, source.job_id);
  await logActivity(
    db,
    {
      job_id: source.job_id,
      quote_id: id,
      type: 'split_updated',
      message: `Split updated: ${after.map((q) => `${q.quote_number} ${pct(Number(q.share_rate))}`).join(', ')}`,
    },
    { email: false }
  );

  revalidatePath('/invoicing', 'layout');
  return NextResponse.json({});
}
