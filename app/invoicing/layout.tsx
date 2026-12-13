import { redirect } from 'next/navigation';

import { InvoicingNav } from '@/components/invoicing/InvoicingNav';
import { Text } from '@/components/Text';
import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/server-admin';

export default async function InvoicingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/');

  const { count: unread } = await createAdminClient()
    .from('activity')
    .select('id', { count: 'exact', head: true })
    .is('read_at', null);

  return (
    <div className='mx-auto max-w-7xl px-4 nb-padding sm:px-6 lg:px-8'>
      <div className='mb-6'>
        <Text as='h1' variant='hd-xl'>
          Invoicing
        </Text>
        <Text variant='muted' size='sm' className='mt-1'>
          Don&apos;s Fences & Services — internal billing tool
        </Text>
      </div>
      <InvoicingNav unread={unread ?? 0} />
      {children}
    </div>
  );
}
