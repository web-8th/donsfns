import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';

import { serverError } from '@/lib/api-error';
import { createAdminClient } from '@/utils/supabase/server-admin';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await request.json();
  const name = String(body.name ?? '').trim();
  if (!name) return NextResponse.json({ error: 'Name is required' }, { status: 400 });
  const supabase = createAdminClient();

  const { data: cur } = await supabase
    .from('suppliers')
    .select('name')
    .eq('id', id)
    .single();
  if (!cur) return NextResponse.json({ error: 'Supplier not found' }, { status: 404 });

  const { error } = await supabase
    .from('suppliers')
    .update({
      name,
      email: body.email || null,
      phone: body.phone || null,
      address: body.address || null,
      notes: body.notes || null,
    })
    .eq('id', id);
  if (error) {
    if (error.code !== '23505') return serverError(error);
    return NextResponse.json(
      { error: 'A supplier with that name already exists.' },
      { status: 409 }
    );
  }

  // Cost sheets keep the supplier's name: follow a rename
  if (cur.name !== name) {
    await supabase
      .from('job_cost_items')
      .update({ supplier: name })
      .eq('supplier', cur.name);
  }

  revalidatePath('/invoicing/suppliers');
  return NextResponse.json({});
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = createAdminClient();
  const { error } = await supabase.from('suppliers').delete().eq('id', id);
  if (error) return serverError(error);
  revalidatePath('/invoicing/suppliers');
  return NextResponse.json({});
}
