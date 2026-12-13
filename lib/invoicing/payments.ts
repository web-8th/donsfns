import { paidToward } from '@/lib/invoicing/server';
import { owing } from '@/lib/invoicing/shared';
import { createAdminClient } from '@/utils/supabase/server-admin';

type DB = ReturnType<typeof createAdminClient>;

/** Job is paid once every invoice on it has no balance left. */
export async function syncJobPaid(db: DB, jobId: string) {
  // Split job: not paid while an accepted party still has no invoice
  const { data: open } = await db
    .from('quotes')
    .select('id, invoices(id)')
    .eq('job_id', jobId)
    .eq('status', 'accepted');
  if ((open ?? []).some((q) => ![q.invoices ?? []].flat().length)) return;

  const { data: invoices } = await db
    .from('invoices')
    .select('id, quote_id, total')
    .eq('job_id', jobId);
  if (!invoices?.length) return;
  for (const inv of invoices) {
    const paid = await paidToward(db, { quote_id: inv.quote_id, invoice_id: inv.id });
    if (owing(inv.total, paid) > 0) {
      // A deleted payment can reopen a paid job
      await db
        .from('jobs')
        .update({ status: 'completed' })
        .eq('id', jobId)
        .eq('status', 'paid');
      return;
    }
  }
  await db
    .from('jobs')
    .update({ status: 'paid', updated_at: new Date().toISOString() })
    .eq('id', jobId)
    .eq('status', 'completed');
}
