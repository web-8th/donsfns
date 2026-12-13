import { NextRequest, NextResponse } from 'next/server';

import { getPublicQuote } from '@/lib/invoicing/public-quote';
import { QUOTES_BUCKET } from '@/lib/invoicing/server';
import { createAdminClient } from '@/utils/supabase/server-admin';

// Customer download: the signed copy once accepted, otherwise the last sent PDF.
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const quote = await getPublicQuote(token);
  if (!quote?.pdfPath) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const { data, error } = await createAdminClient()
    .storage.from(QUOTES_BUCKET)
    .createSignedUrl(quote.pdfPath, 300);
  if (error) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
