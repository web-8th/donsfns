import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';

import { createAdminClient } from '@/utils/supabase/server-admin';

export async function GET() {
  const supabase = createAdminClient();
  const { data, error } = await supabase.from('suppliers').select('*').order('name');
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const name = String(body.name ?? '').trim();
  if (!name) return NextResponse.json({ error: 'Name is required' }, { status: 400 });
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('suppliers')
    .insert({
      name,
      email: body.email || null,
      phone: body.phone || null,
      address: body.address || null,
      notes: body.notes || null,
    })
    .select('*')
    .single();
  if (error) {
    const msg =
      error.code === '23505'
        ? 'A supplier with that name already exists.'
        : error.message;
    return NextResponse.json({ error: msg }, { status: 500 });
  }
  revalidatePath('/invoicing/suppliers');
  return NextResponse.json(data, { status: 201 });
}
