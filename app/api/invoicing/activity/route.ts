import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';

import { createAdminClient } from '@/utils/supabase/server-admin';

// Mark every activity item read
export async function POST() {
  const { error } = await createAdminClient()
    .from('activity')
    .update({ read_at: new Date().toISOString() })
    .is('read_at', null);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  revalidatePath('/invoicing', 'layout');
  return NextResponse.json({});
}
