import type { Client, Supplier } from '@/types/database';
import { InvoiceForm } from '@/components/invoicing/InvoiceForm';
import { Text } from '@/components/Text';
import { requireUser } from '@/utils/supabase/require-user';
import { createAdminClient } from '@/utils/supabase/server-admin';

/** The new-document form: shared by the full page and the side panel. */
export async function NewQuote() {
  await requireUser();
  const db = createAdminClient();
  const [{ data }, { data: suppliers }] = await Promise.all([
    db.from('clients').select('*').order('name', { ascending: true }),
    db.from('suppliers').select('*').order('name', { ascending: true }),
  ]);

  return (
    <div>
      <div className='mx-auto max-w-5xl'>
        <Text as='h2' variant='hd-md' className='mb-6'>
          New Quote
        </Text>
        <InvoiceForm
          clients={(data ?? []) as Client[]}
          suppliers={(suppliers ?? []) as Supplier[]}
          kind='quote'
        />
      </div>
    </div>
  );
}
