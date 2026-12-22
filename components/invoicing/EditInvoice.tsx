import { notFound } from 'next/navigation';

import type { Client, Invoice } from '@/types/database';
import { InvoiceForm } from '@/components/invoicing/InvoiceForm';
import { Text } from '@/components/Text';
import { requireUser } from '@/utils/supabase/require-user';
import { createAdminClient } from '@/utils/supabase/server-admin';

/** The edit form: shared by the full page and the side panel. */
export async function EditInvoice({ id }: { id: string }) {
  await requireUser();
  const supabase = createAdminClient();

  const [{ data: raw }, { data: clientData }] = await Promise.all([
    supabase.from('invoices').select('*').eq('id', id).single(),
    supabase.from('clients').select('*').order('name', { ascending: true }),
  ]);

  if (!raw) notFound();

  const invoice = raw as unknown as Invoice;
  const clients = (clientData ?? []) as Client[];

  return (
    <>
      <div className='max-w-4xl mx-auto'>
        <Text variant='hd-md' className='mb-6 flex items-center gap-2'>
          Edit{' '}
          <Text variant='hd-md' className='font-mono'>
            {invoice.invoice_number}
          </Text>
        </Text>
        <InvoiceForm clients={clients} invoice={invoice} />
      </div>
    </>
  );
}
