// Jobs are the parent of quotes, invoices and payments (issue #9 architecture).
import type { JobStatus, Sketch } from '@/types/database';
import { createAdminClient } from '@/utils/supabase/server-admin';

type DB = ReturnType<typeof createAdminClient>;

const QUOTES_BUCKET = 'donsfns_quotes';

/** New job for a quote, or for an invoice-only job (e.g. a small repair). */
export async function createJob(
  db: DB,
  clientId: string,
  status: JobStatus,
  sketches: Sketch[] = []
): Promise<{ id: string } | { error: string }> {
  const { data: client } = await db
    .from('clients')
    .select('address')
    .eq('id', clientId)
    .single();
  const { data, error } = await db
    .from('jobs')
    .insert({
      client_id: clientId,
      site_address: client?.address ?? null,
      status,
      sketches,
    })
    .select('id')
    .single();
  return error ? { error: error.message } : { id: data.id };
}

async function documentCount(db: DB, jobId: string) {
  const [{ count: invoices }, { count: quotes }] = await Promise.all([
    db.from('invoices').select('id', { count: 'exact', head: true }).eq('job_id', jobId),
    db.from('quotes').select('id', { count: 'exact', head: true }).eq('job_id', jobId),
  ]);
  return (invoices ?? 0) + (quotes ?? 0);
}

/** Keep a single-document job on the same client when Don switches the document's client. */
export async function syncJobClient(db: DB, jobId: string, clientId: string) {
  if ((await documentCount(db, jobId)) !== 1) return;
  await db.from('jobs').update({ client_id: clientId }).eq('id', jobId);
}

/** Remove a job once its last document is gone. Jobs with payments are kept (money record). */
export async function deleteJobIfEmpty(db: DB, jobId: string) {
  const { count: payments } = await db
    .from('payments')
    .select('id', { count: 'exact', head: true })
    .eq('job_id', jobId);
  if (payments || (await documentCount(db, jobId))) return;
  const { data } = await db.from('jobs').delete().eq('id', jobId).select('sketches');
  const paths = ((data?.[0]?.sketches ?? []) as Sketch[]).map((s) => s.path);
  if (paths.length) await db.storage.from(QUOTES_BUCKET).remove(paths);
}
