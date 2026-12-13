import { format } from 'date-fns';
import { Plus } from 'lucide-react';
import Link from 'next/link';

import type { Client, Quote } from '@/types/database';
import { QuoteStatusBadge } from '@/components/invoicing/QuoteStatusBadge';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { money } from '@/lib/invoicing/shared';
import { createAdminClient } from '@/utils/supabase/server-admin';

export default async function QuotesPage() {
  const { data } = await createAdminClient()
    .from('quotes')
    .select('*, clients(*)')
    .order('created_at', { ascending: false });
  const quotes = (data ?? []) as unknown as (Quote & { clients: Client })[];

  return (
    <div className='space-y-4'>
      <div className='flex justify-end'>
        <Button asChild>
          <Link href='/invoicing/quotes/new'>
            <Plus />
            New Quote
          </Link>
        </Button>
      </div>
      {quotes.length === 0 ? (
        <Text variant='muted' size='sm'>
          No quotes yet.
        </Text>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Quote</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Issued</TableHead>
              <TableHead className='text-right'>Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {quotes.map((q) => (
              <TableRow key={q.id}>
                <TableCell className='font-mono'>
                  <Link href={`/invoicing/quotes/${q.id}`} className='hover:underline'>
                    {q.quote_number}
                  </Link>
                </TableCell>
                <TableCell>{q.clients.name}</TableCell>
                <TableCell>
                  <QuoteStatusBadge status={q.status} />
                </TableCell>
                <TableCell>
                  {format(new Date(q.issue_date + 'T00:00:00'), 'MMM d, yyyy')}
                </TableCell>
                <TableCell className='text-right'>{money(q.total)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
