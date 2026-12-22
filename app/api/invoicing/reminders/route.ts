import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { serverError } from '@/lib/api-error';
import { createAdminClient } from '@/utils/supabase/server-admin';

const schema = z.object({
  table: z.enum(['quotes', 'invoices']),
  id: z.string().uuid(),
  paused: z.boolean(),
});

// Pause reminders, e.g. the customer called and said they'll pay Friday.
export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success)
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  const { table, id, paused } = parsed.data;
  const { error } = await createAdminClient()
    .from(table)
    .update({ reminders_paused: paused })
    .eq('id', id);
  if (error) return serverError(error);
  revalidatePath(`/invoicing/${table}/${id}`);
  return NextResponse.json({});
}
