import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';

import { createAdminClient } from '@/utils/supabase/server-admin';

/**
 * Clicking an activity item: mark it read, then open its quote or invoice with a
 * "Back to Activity" link. Lives under /api/invoicing so the proxy requires login.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const db = createAdminClient();
  const { data: item } = await db
    .from('activity')
    .select('quote_id, invoice_id, read_at')
    .eq('id', id)
    .maybeSingle();
  if (!item) return NextResponse.redirect(new URL('/invoicing/activity', request.url));

  if (!item.read_at) {
    await db.from('activity').update({ read_at: new Date().toISOString() }).eq('id', id);
    // Refreshes the unread count in the invoicing nav
    revalidatePath('/invoicing', 'layout');
  }

  const path = item.quote_id
    ? `/invoicing/quotes/${item.quote_id}`
    : `/invoicing/invoices/${item.invoice_id}`;
  return NextResponse.redirect(new URL(`${path}?from=activity`, request.url));
}
