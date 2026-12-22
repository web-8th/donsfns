import type { Client, Invoice, InvoiceSnapshot } from '@/types/database';
import { docDraftTotal, listDrafts, type DocDraftValues } from '@/lib/invoicing/drafts';
import { computeIsStale } from '@/lib/invoicing/is-stale';
import { InvoicesTable } from '@/components/invoicing/InvoicesTable';
import { requireUser } from '@/utils/supabase/require-user';
import { createAdminClient } from '@/utils/supabase/server-admin';

export default async function InvoicesPage() {
  await requireUser();
  const supabase = createAdminClient();

  const [{ data }, { data: allLogs }, drafts] = await Promise.all([
    supabase
      .from('invoices')
      .select('*, clients(*)')
      .order('created_at', { ascending: false }),
    supabase
      .from('invoice_email_log')
      .select('invoice_id, sent_at, recipient_email, snapshot')
      .order('sent_at', { ascending: false }),
    listDrafts<DocDraftValues>('invoice'),
  ]);

  // An unsaved new invoice shows as a row at the top
  const nd = drafts.newDraft;
  const { data: draftClient } = nd?.values.client_id
    ? await supabase
        .from('clients')
        .select('name')
        .eq('id', nd.values.client_id)
        .maybeSingle()
    : { data: null };
  const newDraft = nd
    ? {
        updated_at: nd.updated_at,
        client_name: draftClient?.name ?? null,
        issue_date: nd.values.issue_date ?? null,
        total: docDraftTotal(nd.values),
      }
    : null;

  // Keep only the latest log per invoice (logs are already desc by sent_at)
  const latestLogMap = new Map<
    string,
    { sent_at: string; recipient_email: string; snapshot: InvoiceSnapshot }
  >();
  for (const log of allLogs ?? []) {
    if (!latestLogMap.has(log.invoice_id)) {
      latestLogMap.set(
        log.invoice_id,
        log as unknown as {
          sent_at: string;
          recipient_email: string;
          snapshot: InvoiceSnapshot;
        }
      );
    }
  }

  const rawInvoices = (data ?? []) as unknown as (Invoice & { clients: Client })[];

  const invoices = rawInvoices.map((inv) => {
    const latestLog = latestLogMap.get(inv.id) ?? null;
    return {
      ...inv,
      isStale: computeIsStale(inv, latestLog?.snapshot ?? null),
      latestLog: latestLog
        ? { sent_at: latestLog.sent_at, recipient_email: latestLog.recipient_email }
        : null,
    };
  });

  return (
    <InvoicesTable invoices={invoices} newDraft={newDraft} editedIds={drafts.editedIds} />
  );
}
