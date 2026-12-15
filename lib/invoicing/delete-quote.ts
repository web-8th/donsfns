// Deleting a quote, and the invoice made from it (invoices.quote_id).
import { deleteJobIfEmpty } from '@/lib/invoicing/jobs';
import { QUOTES_BUCKET } from '@/lib/invoicing/server';
import { jobQuotes } from '@/lib/invoicing/split';
import { createAdminClient } from '@/utils/supabase/server-admin';

type DB = ReturnType<typeof createAdminClient>;

const INVOICES_BUCKET = 'donsfns_invoices';

export interface QuoteDeleteImpact {
  quote_number: string;
  status: string;
  /** Split parties are removed from the split panel, not deleted here */
  split: boolean;
  /** The invoice made from this quote: deleted with it */
  invoice: { id: string; invoice_number: string; status: string } | null;
  /** Payments recorded on the job: kept, they are the money record */
  payments: number;
}

export async function quoteDeleteImpact(
  db: DB,
  id: string
): Promise<QuoteDeleteImpact | null> {
  const { data: quote } = await db
    .from('quotes')
    .select('quote_number, status, job_id')
    .eq('id', id)
    .maybeSingle();
  if (!quote) return null;
  const [parties, { data: invoice }, { count: payments }] = await Promise.all([
    jobQuotes(db, quote.job_id),
    db
      .from('invoices')
      .select('id, invoice_number, status')
      .eq('quote_id', id)
      .maybeSingle(),
    db
      .from('payments')
      .select('id', { count: 'exact', head: true })
      .eq('job_id', quote.job_id),
  ]);
  return {
    quote_number: quote.quote_number,
    status: quote.status,
    split: parties.length > 1,
    invoice: invoice ?? null,
    payments: payments ?? 0,
  };
}

/**
 * Deletes the quote, its linked invoice, their email logs and stored PDFs, then the job
 * if nothing is left on it (a job with payments is kept).
 */
export async function deleteQuote(db: DB, id: string): Promise<{ error?: string }> {
  const { data: quote } = await db
    .from('quotes')
    .select('job_id, signed_pdf_path')
    .eq('id', id)
    .maybeSingle();
  if (!quote) return { error: 'Quote not found' };

  const { data: invoice } = await db
    .from('invoices')
    .select('id')
    .eq('quote_id', id)
    .maybeSingle();
  if (invoice) {
    const { data: logs } = await db
      .from('invoice_email_log')
      .select('pdf_path')
      .eq('invoice_id', invoice.id);
    const { error } = await db.from('invoices').delete().eq('id', invoice.id);
    if (error) return { error: error.message };
    const paths = (logs ?? []).map((l) => l.pdf_path).filter(Boolean) as string[];
    if (paths.length) await db.storage.from(INVOICES_BUCKET).remove(paths);
  }

  const { data: logs } = await db
    .from('quote_email_log')
    .select('pdf_path')
    .eq('quote_id', id);
  const { error } = await db.from('quotes').delete().eq('id', id);
  if (error) return { error: error.message };
  const paths = [...(logs ?? []).map((l) => l.pdf_path), quote.signed_pdf_path].filter(
    Boolean
  ) as string[];
  if (paths.length) await db.storage.from(QUOTES_BUCKET).remove(paths);

  await deleteJobIfEmpty(db, quote.job_id);
  return {};
}
