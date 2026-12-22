import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';

import { serverError } from '@/lib/api-error';
import { createAdminClient } from '@/utils/supabase/server-admin';

// Mark every activity item read
export async function POST() {
  const { error } = await createAdminClient()
    .from('activity')
    .update({ read_at: new Date().toISOString() })
    .is('read_at', null);
  if (error) return serverError(error);
  revalidatePath('/invoicing', 'layout');
  return NextResponse.json({});
}
