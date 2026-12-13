import { computeIsStale } from '@/lib/invoicing/is-stale';
import {
  etransferEmail,
  getSettings,
  paidToward,
  signSketches,
} from '@/lib/invoicing/server';
import { owing } from '@/lib/invoicing/shared';
import type { Quote, QuoteSnapshot, Sketch } from '@/types/database';
import { createAdminClient } from '@/utils/supabase/server-admin';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Columns the public page may read. Keep this explicit: never select('*') here and
// never join job_cost_items (the private cost sheet).
const PUBLIC_COLUMNS = `id, job_id, status, token, expires_at, viewed_at, accepted_at,
  signature_name, accepted_snapshot, signed_pdf_path, change_requested_at,
  subtotal, tax_amount, total, tax_rate, issue_date, notes, line_items, gst_exempt,
  clients(email), jobs(sketches)`;

type Row = Pick<
  Quote,
  | 'id'
  | 'job_id'
  | 'status'
  | 'token'
  | 'expires_at'
  | 'viewed_at'
  | 'accepted_at'
  | 'signature_name'
  | 'accepted_snapshot'
  | 'signed_pdf_path'
  | 'change_requested_at'
  | 'subtotal'
  | 'tax_amount'
  | 'total'
  | 'tax_rate'
  | 'issue_date'
  | 'notes'
  | 'line_items'
  | 'gst_exempt'
> & { clients: { email: string }; jobs: { sketches: Sketch[] } };

/**
 * Public quote by token. Customers only ever see the last *sent* snapshot (or the
 * accepted one), never the live row, so unsent edits stay private.
 */
export async function getPublicQuote(token: string) {
  if (!UUID.test(token)) return null;
  const db = createAdminClient();
  const { data } = await db
    .from('quotes')
    .select(PUBLIC_COLUMNS)
    .eq('token', token)
    .maybeSingle();
  if (!data) return null;
  const quote = data as unknown as Row;
  if (quote.status === 'draft') return null;

  const { data: log } = await db
    .from('quote_email_log')
    .select('snapshot, pdf_path')
    .eq('quote_id', quote.id)
    .order('sent_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const sent = (log?.snapshot ?? null) as QuoteSnapshot | null;
  if (!sent) return null;

  const snapshot = quote.accepted_snapshot ?? sent;
  const isExpired =
    quote.status === 'sent' &&
    !!quote.expires_at &&
    new Date(quote.expires_at) < new Date();
  // Unsent edits: the customer can't accept until Don resends.
  const isStale =
    quote.status === 'sent' &&
    computeIsStale({ ...quote, sketches: quote.jobs.sketches }, sent);

  return {
    id: quote.id,
    job_id: quote.job_id,
    status: quote.status,
    viewed_at: quote.viewed_at,
    accepted_at: quote.accepted_at,
    signature_name: quote.signature_name,
    change_requested_at: quote.change_requested_at,
    snapshot,
    sketches: await signSketches(db, snapshot.sketches ?? []),
    // After acceptance: what's left of the deposit and where to send it
    depositDue:
      quote.status === 'accepted'
        ? owing(snapshot.deposit_amount, await paidToward(db, { quote_id: quote.id }))
        : snapshot.deposit_amount,
    etransferEmail: etransferEmail(await getSettings(db)),
    pdfPath: quote.signed_pdf_path ?? (log?.pdf_path as string | null) ?? null,
    canRespond: quote.status === 'sent' && !isExpired && !isStale,
    isExpired,
    isStale,
  };
}

export type PublicQuote = NonNullable<Awaited<ReturnType<typeof getPublicQuote>>>;
