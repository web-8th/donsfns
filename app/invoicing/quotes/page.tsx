import type { Client, Quote, QuoteEmailLog, Sketch } from '@/types/database';
import { computeIsStale } from '@/lib/invoicing/is-stale';
import { QuotesTable } from '@/components/invoicing/QuotesTable';
import { docDraftTotal, listDrafts, type DocDraftValues } from '@/lib/invoicing/drafts';
import { requireUser } from '@/utils/supabase/require-user';
import { createAdminClient } from '@/utils/supabase/server-admin';
export default async function QuotesPage() {
  await requireUser();
  const db = createAdminClient();
  const [{ data }, { data: logs }, drafts] = await Promise.all([
    db
      .from('quotes')
      .select('*, clients(*), jobs(sketches, quotes(status))')
      .order('created_at', { ascending: false }),
    db
      .from('quote_email_log')
      .select('quote_id, sent_at, recipient_email, snapshot')
      .order('sent_at', { ascending: false }),
    listDrafts<DocDraftValues>('quote'),
  ]);
  const { newDraft } = drafts;
  const edited = new Set(drafts.editedIds);
  const draftClientId = newDraft?.values.client_id;
  const { data: draftClient } = draftClientId
    ? await db.from('clients').select('name').eq('id', draftClientId).maybeSingle()
    : { data: null };
  const quotes = (data ?? []) as unknown as (Quote & {
    clients: Client;
    jobs: { sketches: Sketch[]; quotes: { status: Quote['status'] }[] };
  })[];
  // Latest send per quote (logs are newest first)
  const latestLog = new Map<string, QuoteEmailLog>();
  for (const l of (logs ?? []) as unknown as QuoteEmailLog[]) {
    if (!latestLog.has(l.quote_id)) latestLog.set(l.quote_id, l);
  }
  // Same rule as the quote page: edited since its last send (accepted/cancelled are locked)
  const isStale = (q: (typeof quotes)[number]) =>
    q.status !== 'accepted' &&
    q.status !== 'cancelled' &&
    computeIsStale(
      { ...q, sketches: q.jobs.sketches },
      latestLog.get(q.id)?.snapshot ?? null
    );
  // Shared fence: "1 of 2 accepted" across the job's parties
  const splitStatus = (q: (typeof quotes)[number]) => {
    const parties = q.jobs.quotes.filter((p) => p.status !== 'cancelled');
    if (parties.length < 2) return null;
    const accepted = parties.filter((p) => p.status === 'accepted').length;
    return `Split · ${accepted} of ${parties.length} accepted`;
  };

  const newDraftRow = newDraft
    ? {
        updated_at: newDraft.updated_at,
        client_name: draftClient?.name ?? null,
        issue_date: newDraft.values.issue_date ?? null,
        total: docDraftTotal(newDraft.values),
      }
    : null;

  return (
    <QuotesTable
      quotes={quotes.map((q) => ({
        id: q.id,
        quote_number: q.quote_number,
        status: q.status,
        issue_date: q.issue_date,
        total: q.total,
        signed_pdf_path: q.signed_pdf_path,
        client: { id: q.clients.id, name: q.clients.name, email: q.clients.email },
        splitStatus: splitStatus(q),
        edited: edited.has(q.id),
        isStale: isStale(q),
        latestLog: latestLog.has(q.id)
          ? {
              sent_at: latestLog.get(q.id)!.sent_at,
              recipient_email: latestLog.get(q.id)!.recipient_email,
            }
          : null,
      }))}
      newDraft={newDraftRow}
    />
  );
}
