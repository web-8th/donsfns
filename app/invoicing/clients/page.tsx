import type { Client } from '@/types/database';
import { ClientsTable } from '@/components/invoicing/ClientsTable';
import { listDrafts } from '@/lib/invoicing/drafts';
import { createAdminClient } from '@/utils/supabase/server-admin';

export default async function ClientsPage() {
  const supabase = createAdminClient();
  const [{ data }, drafts] = await Promise.all([
    supabase.from('clients').select('*').order('name', { ascending: true }),
    listDrafts<Client>('client'),
  ]);

  const clients = (data ?? []) as Client[];

  return <ClientsTable clients={clients} drafts={drafts} />;
}
