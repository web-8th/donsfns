import type { Supplier } from '@/types/database';
import { SuppliersTable } from '@/components/invoicing/SuppliersTable';
import { listDrafts } from '@/lib/invoicing/drafts';
import { requireUser } from '@/utils/supabase/require-user';
import { createAdminClient } from '@/utils/supabase/server-admin';

export default async function SuppliersPage() {
  await requireUser();
  const supabase = createAdminClient();
  const [{ data }, drafts] = await Promise.all([
    supabase.from('suppliers').select('*').order('name', { ascending: true }),
    listDrafts<Supplier>('supplier'),
  ]);

  const suppliers = (data ?? []) as Supplier[];

  return <SuppliersTable suppliers={suppliers} drafts={drafts} />;
}
