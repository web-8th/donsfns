import type { Client } from '@/types/database';
import { InvoiceForm } from '@/components/invoicing/InvoiceForm';
import { Text } from '@/components/Text';
import { requireUser } from '@/utils/supabase/require-user';
import { createAdminClient } from '@/utils/supabase/server-admin';

/** The new-document form: shared by the full page and the side panel. */
export async function NewInvoice() {
  await requireUser();
  const supabase = createAdminClient();
  const { data } = await supabase
    .from('clients')
    .select('*')
    .order('name', { ascending: true });

  const clients = (data ?? []) as Client[];

  return (
    <div>
      <div className='mx-auto max-w-4xl'>
        <Text as='h2' variant='hd-md' className='mb-6'>
          New Invoice
        </Text>
        <InvoiceForm clients={clients} />
      </div>
    </div>
  );
}
