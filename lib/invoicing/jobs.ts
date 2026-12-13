// Jobs are the parent of quotes, invoices and payments (issue #9 architecture).
import type { JobStatus } from '@/types/database';
import { createAdminClient } from '@/utils/supabase/server-admin';

type DB = ReturnType<typeof createAdminClient>;

/** Invoice-only jobs (small repairs): create the job the invoice belongs to. */
export async function createJob(
  db: DB,
  clientId: string,
  status: JobStatus
): Promise<{ id: string } | { error: string }> {
  const { data: client } = await db
    .from('clients')
    .select('address')
    .eq('id', clientId)
    .single();
  const { data, error } = await db
    .from('jobs')
    .insert({ client_id: clientId, site_address: client?.address ?? null, status })
    .select('id')
    .single();
  return error ? { error: error.message } : { id: data.id };
}

/** Keep a single-document job on the same client when Don switches the invoice's client. */
export async function syncJobClient(db: DB, jobId: string, clientId: string) {
  const { count } = await db
    .from('invoices')
    .select('id', { count: 'exact', head: true })
    .eq('job_id', jobId);
  if (count !== 1) return;
  await db.from('jobs').update({ client_id: clientId }).eq('id', jobId);
}

/** Remove a job once its last invoice is gone. Jobs with payments are kept (money record). */
export async function deleteJobIfEmpty(db: DB, jobId: string) {
  const [{ count: docs }, { count: payments }] = await Promise.all([
    db.from('invoices').select('id', { count: 'exact', head: true }).eq('job_id', jobId),
    db.from('payments').select('id', { count: 'exact', head: true }).eq('job_id', jobId),
  ]);
  if (docs === 0 && payments === 0) await db.from('jobs').delete().eq('id', jobId);
}
