import { NextRequest, NextResponse } from 'next/server';

import { QUOTES_BUCKET } from '@/lib/invoicing/server';
import { serverError } from '@/lib/api-error';
import { createAdminClient } from '@/utils/supabase/server-admin';

// Admin download of a sent quote PDF from the send history
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const pdfPath = request.nextUrl.searchParams.get('pdf_path');
  if (!pdfPath) return NextResponse.json({ error: 'pdf_path required' }, { status: 400 });
  const db = createAdminClient();
  // Only this quote's sent or signed PDFs, so the route can't sign arbitrary files
  const [{ data: log }, { data: signed }] = await Promise.all([
    db
      .from('quote_email_log')
      .select('id')
      .eq('quote_id', id)
      .eq('pdf_path', pdfPath)
      .maybeSingle(),
    db
      .from('quotes')
      .select('id')
      .eq('id', id)
      .eq('signed_pdf_path', pdfPath)
      .maybeSingle(),
  ]);
  if (!log && !signed) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const { data, error } = await db.storage
    .from(QUOTES_BUCKET)
    .createSignedUrl(pdfPath, 3600);
  if (error) return serverError(error);
  return NextResponse.json({ url: data.signedUrl });
}
