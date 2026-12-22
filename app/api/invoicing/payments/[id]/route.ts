import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';

import { syncJobPaid } from '@/lib/invoicing/payments';
import { serverError } from '@/lib/api-error';
import { createAdminClient } from '@/utils/supabase/server-admin';

// Remove a payment Don recorded by mistake. Webhook payments (later phases) stay.
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const db = createAdminClient();
  const { data, error } = await db
    .from('payments')
    .delete()
    .eq('id', id)
    .eq('recorded_by', 'don')
    .select('job_id');
  if (error) return serverError(error);
  if (data?.[0]) await syncJobPaid(db, data[0].job_id);
  revalidatePath('/invoicing', 'layout');
  return NextResponse.json({});
}
