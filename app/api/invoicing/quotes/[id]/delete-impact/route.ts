import { NextRequest, NextResponse } from 'next/server';

import { quoteDeleteImpact } from '@/lib/invoicing/delete-quote';
import { createAdminClient } from '@/utils/supabase/server-admin';

// What else goes when this quote is deleted, for the confirm dialog
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const impact = await quoteDeleteImpact(createAdminClient(), id);
  if (!impact) return NextResponse.json({ error: 'Quote not found' }, { status: 404 });
  return NextResponse.json(impact);
}
