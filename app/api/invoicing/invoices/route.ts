import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';

import type { LineItem } from '@/types/database';
import { createJob, deleteJobIfEmpty } from '@/lib/invoicing/jobs';
import { nextNumber } from '@/lib/invoicing/server';
import { createAdminClient } from '@/utils/supabase/server-admin';

export async function GET() {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('invoices')
    .select('*, clients(*)')
    .order('created_at', { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const supabase = createAdminClient();
  const invoice_number = await nextNumber(supabase, 'invoices');
  // A new invoice without a quote is an invoice-only job (e.g. a small repair)
  const job = await createJob(supabase, body.client_id, 'completed');
  if ('error' in job) return NextResponse.json({ error: job.error }, { status: 500 });
  const { data: row, error } = await supabase
    .from('invoices')
    .insert({
      client_id: body.client_id,
      issue_date: body.issue_date,
      line_items: body.line_items as LineItem[],
      subtotal: body.subtotal,
      tax_rate: body.tax_rate,
      tax_amount: body.tax_amount,
      total: body.total,
      notes: body.notes ?? null,
      gst_exempt: !!body.gst_exempt,
      invoice_number,
      job_id: job.id,
    })
    .select('id')
    .single();
  if (error) {
    await deleteJobIfEmpty(supabase, job.id);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  revalidatePath('/invoicing/invoices');
  return NextResponse.json({ id: (row as { id: string }).id }, { status: 201 });
}
