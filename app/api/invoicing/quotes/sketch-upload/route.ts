import { NextRequest, NextResponse } from 'next/server';

import { QUOTES_BUCKET } from '@/lib/invoicing/server';
import { serverError } from '@/lib/api-error';
import { createAdminClient } from '@/utils/supabase/server-admin';

const TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

// Signed upload URL: the browser uploads straight to Storage (no 4.5 MB function body limit).
export async function POST(request: NextRequest) {
  const { type } = await request.json();
  const ext = TYPES[type];
  if (!ext) return NextResponse.json({ error: 'Unsupported file type' }, { status: 400 });
  const path = `sketches/${crypto.randomUUID()}.${ext}`;
  const { data, error } = await createAdminClient()
    .storage.from(QUOTES_BUCKET)
    .createSignedUploadUrl(path);
  if (error) return serverError(error);
  return NextResponse.json({ path, token: data.token });
}
