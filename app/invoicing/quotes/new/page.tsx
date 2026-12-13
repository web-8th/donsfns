import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';

import type { Client, Supplier } from '@/types/database';
import { InvoiceForm } from '@/components/invoicing/InvoiceForm';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui/button';
import { createAdminClient } from '@/utils/supabase/server-admin';

export default async function NewQuotePage() {
  const db = createAdminClient();
  const [{ data }, { data: suppliers }] = await Promise.all([
    db.from('clients').select('*').order('name', { ascending: true }),
    db.from('suppliers').select('*').order('name', { ascending: true }),
  ]);

  return (
    <div>
      <Button variant='outline' size='sm' asChild className='mb-2 w-full lg:w-auto'>
        <Link href='/invoicing/quotes'>
          <ChevronLeft />
          Back to Quotes
        </Link>
      </Button>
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
