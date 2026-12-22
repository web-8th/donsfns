import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { normalizeGstNumber } from '@/lib/invoicing/shared';
import { serverError } from '@/lib/api-error';
import { createAdminClient } from '@/utils/supabase/server-admin';

const schema = z.object({
  gst_number: z.string().trim(),
  etransfer_email: z.union([z.literal(''), z.string().trim().email()]),
  phone: z.string().trim().max(40),
  email: z.union([z.literal(''), z.string().trim().email()]),
  notify_email: z.boolean(),
});

export async function PATCH(request: NextRequest) {
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success)
    return NextResponse.json({ error: 'Invalid settings' }, { status: 400 });
  const v = parsed.data;
  const gst = v.gst_number ? normalizeGstNumber(v.gst_number) : null;
  if (v.gst_number && !gst) {
    return NextResponse.json(
      { error: 'GST number must look like 123456789 RT0001' },
      { status: 400 }
    );
  }
  const { error } = await createAdminClient()
    .from('business_settings')
    .upsert({
      id: 1,
      gst_number: gst,
      etransfer_email: v.etransfer_email || null,
      phone: v.phone || null,
      email: v.email || null,
      notify_email: v.notify_email,
      updated_at: new Date().toISOString(),
    });
  if (error) return serverError(error);
  revalidatePath('/invoicing/settings');
  return NextResponse.json({ gst_number: gst });
}
