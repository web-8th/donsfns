import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { syncJobPaid } from '@/lib/invoicing/payments';
import { serverError } from '@/lib/api-error';
import { createAdminClient } from '@/utils/supabase/server-admin';

const schema = z
  .object({
    quote_id: z.string().uuid().optional(),
    invoice_id: z.string().uuid().optional(),
    amount: z.number().positive().max(1_000_000),
    method: z.enum(['etransfer', 'cheque']),
    reference: z.string().trim().max(200).optional(),
    received_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .refine((v) => !!v.quote_id !== !!v.invoice_id, 'quote_id or invoice_id');

// Don records an e-Transfer or cheque he received. Several partial payments are fine.
export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success)
    return NextResponse.json({ error: 'Invalid payment' }, { status: 400 });
  const p = parsed.data;
  const db = createAdminClient();

  // The job (and, for an invoice from a quote, the quote) come from the database
  const { data: doc } = p.quote_id
    ? await db.from('quotes').select('job_id').eq('id', p.quote_id).single()
    : await db
        .from('invoices')
        .select('job_id, quote_id')
        .eq('id', p.invoice_id!)
        .single();
  if (!doc) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const { error } = await db.from('payments').insert({
    job_id: doc.job_id,
    quote_id: p.quote_id ?? ('quote_id' in doc ? doc.quote_id : null),
    invoice_id: p.invoice_id ?? null,
    amount: p.amount,
    method: p.method,
    status: 'received',
    reference: p.reference || null,
    received_at: new Date(p.received_at + 'T12:00:00').toISOString(),
    recorded_by: 'don',
  });
  if (error) return serverError(error);
  await syncJobPaid(db, doc.job_id);

  revalidatePath('/invoicing', 'layout');
  return NextResponse.json({}, { status: 201 });
}
