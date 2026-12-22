import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';

import { serverError } from '@/lib/api-error';
import { createAdminClient } from '@/utils/supabase/server-admin';

// Mark one activity item read
export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { error } = await createAdminClient()
    .from('activity')
    .update({ read_at: new Date().toISOString() })
    .eq('id', id)
    .is('read_at', null);
  if (error) return serverError(error);
  revalidatePath('/invoicing', 'layout');
  return NextResponse.json({});
}
