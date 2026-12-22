import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';

import type { Invoice } from '@/types/database';
import { createJob, deleteJobIfEmpty } from '@/lib/invoicing/jobs';
import { nextNumber } from '@/lib/invoicing/server';
import { computeTotals } from '@/lib/invoicing/shared';
import { serverError } from '@/lib/api-error';
import { createAdminClient } from '@/utils/supabase/server-admin';

/**
 * Duplicate: a new draft invoice on its own invoice-only job with the same client,
 * line items and notes, dated today. Payments, sends and the quote link don't carry over.
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const db = createAdminClient();
  const { data: raw } = await db.from('invoices').select('*').eq('id', id).single();
  if (!raw) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
  const invoice = raw as Invoice;

  const job = await createJob(db, invoice.client_id, 'completed');
  if ('error' in job) return NextResponse.json({ error: job.error }, { status: 500 });

  const { data: row, error } = await db
    .from('invoices')
    .insert({
      client_id: invoice.client_id,
      job_id: job.id,
      issue_date: new Date().toISOString().split('T')[0],
      line_items: invoice.line_items,
      tax_rate: invoice.tax_rate,
      gst_exempt: invoice.gst_exempt,
      notes: invoice.notes,
      ...computeTotals(invoice.line_items, invoice.tax_rate),
      invoice_number: await nextNumber(db, 'invoices'),
    })
    .select('id')
    .single();
  if (error) {
    await deleteJobIfEmpty(db, job.id);
    return serverError(error);
  }
  revalidatePath('/invoicing/invoices');
  return NextResponse.json({ id: row.id }, { status: 201 });
}
