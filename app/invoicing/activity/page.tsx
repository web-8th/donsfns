import { formatDistanceToNow } from 'date-fns';
import Link from 'next/link';

import type { Activity } from '@/types/database';
import { MarkActivityReadButton } from '@/components/invoicing/MarkActivityReadButton';
import { Text } from '@/components/Text';
import { cn } from '@/lib/utils';
import { createAdminClient } from '@/utils/supabase/server-admin';

export default async function ActivityPage() {
  const { data } = await createAdminClient()
    .from('activity')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  const items = (data ?? []) as Activity[];
  const unread = items.some((a) => !a.read_at);

  return (
    <div className='mx-auto max-w-3xl space-y-4'>
      <div className='flex items-center justify-between'>
        <Text variant='muted' size='sm'>
          What customers did with your quotes and invoices.
        </Text>
        {unread && <MarkActivityReadButton />}
      </div>
      {items.length === 0 ? (
        <Text size='sm' variant='muted'>
          Nothing yet. Views, acceptances, declines and change requests show up here.
        </Text>
      ) : (
        <ul className='divide-y rounded-md border'>
          {items.map((a) => (
            <li key={a.id}>
              <Link
                href={
                  a.quote_id
                    ? `/invoicing/quotes/${a.quote_id}`
                    : `/invoicing/invoices/${a.invoice_id}`
                }
                className={cn(
                  'flex items-center justify-between gap-4 px-4 py-3 hover:bg-muted/50',
                  !a.read_at && 'bg-muted/30'
                )}
              >
                <Text as='span' size='sm' className={cn(!a.read_at && 'font-medium')}>
                  {a.message}
                </Text>
                <Text as='span' size='xs' variant='muted' className='shrink-0'>
                  {formatDistanceToNow(new Date(a.created_at), { addSuffix: true })}
                </Text>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
