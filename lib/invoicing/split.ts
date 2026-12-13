import { logActivity } from '@/lib/invoicing/server';
import { computeTotals, round2, splitAmounts } from '@/lib/invoicing/shared';
import type { LineItem, Quote } from '@/types/database';
import { createAdminClient } from '@/utils/supabase/server-admin';

type DB = ReturnType<typeof createAdminClient>;

/** Active parties on a job (oldest first): every quote that isn't cancelled. */
export async function jobQuotes(db: DB, jobId: string) {
  const { data } = await db
    .from('quotes')
    .select('*, invoices(id)')
    .eq('job_id', jobId)
    .neq('status', 'cancelled')
    .order('created_at');
  return (data ?? []) as unknown as (Quote & {
    // Unique FK: one object (or null), older PostgREST versions an array
    invoices: { id: string } | { id: string }[] | null;
  })[];
}

export const isInvoiced = (q: { invoices: unknown }) =>
  [q.invoices ?? []].flat().length > 0;

/**
 * Brings every party of a job in line: same scope (line items, notes) and each party's
 * totals from its share. A party whose price or scope changes after accepting loses the
 * acceptance: their quote goes back to "sent" (stale, so it can't be accepted) until Don
 * resends it for a new signature. Their old signed PDF stays in storage.
 */
export async function syncSplit(
  db: DB,
  jobId: string,
  scope?: { line_items: LineItem[]; notes: string | null }
): Promise<{ error?: string }> {
  const quotes = await jobQuotes(db, jobId);
  if (!quotes.length) return {};
  if (quotes.length > 1 && quotes.some(isInvoiced)) {
    return { error: 'A party on this job is already invoiced, so the split is final.' };
  }

  const items = scope?.line_items ?? quotes[0].line_items;
  const jobSubtotal = round2(items.reduce((t, li) => t + Number(li.amount), 0));
  const amounts = splitAmounts(
    jobSubtotal,
    quotes.map((q) => Number(q.share_rate))
  );
  const now = new Date().toISOString();

  for (const [i, q] of quotes.entries()) {
    const next = {
      line_items: items,
      notes: scope ? scope.notes : q.notes,
      ...computeTotals([{ amount: amounts[i] }], q.tax_rate),
    };
    const changed =
      JSON.stringify(q.line_items) !== JSON.stringify(next.line_items) ||
      q.notes !== next.notes ||
      Number(q.subtotal) !== next.subtotal ||
      Number(q.total) !== next.total;
    if (!changed) continue;

    const reopen = q.status === 'accepted';
    const { error } = await db
      .from('quotes')
      .update({
        ...next,
        updated_at: now,
        ...(reopen && {
          status: 'sent',
          accepted_at: null,
          signature_name: null,
          accepted_ip: null,
          accepted_user_agent: null,
          accepted_snapshot: null,
          signed_pdf_path: null,
        }),
      })
      .eq('id', q.id);
    if (error) return { error: error.message };
    if (reopen) {
      await logActivity(
        db,
        {
          job_id: jobId,
          quote_id: q.id,
          type: 'acceptance_voided',
          message: `Quote ${q.quote_number} changed after it was accepted. Resend it for a new signature (old signed copy: ${q.signed_pdf_path}).`,
        },
        { email: false }
      );
    }
  }
  return {};
}
