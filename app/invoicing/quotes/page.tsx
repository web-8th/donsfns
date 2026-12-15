import { format } from 'date-fns';
import { Plus } from 'lucide-react';
import Link from 'next/link';

import type { Client, Quote } from '@/types/database';
import { DraftBadge, DraftRow } from '@/components/invoicing/DraftRow';
import { LinkRow } from '@/components/invoicing/LinkRow';
import { QuoteRowActions } from '@/components/invoicing/QuoteRowActions';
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
import { docDraftTotal, listDrafts, type DocDraftValues } from '@/lib/invoicing/drafts';
import { money } from '@/lib/invoicing/shared';
import { createAdminClient } from '@/utils/supabase/server-admin';

export default async function QuotesPage() {
  const db = createAdminClient();
  const [{ data }, drafts] = await Promise.all([
    db
      .from('quotes')
      .select('*, clients(*), jobs(quotes(status))')
      .order('created_at', { ascending: false }),
    listDrafts<DocDraftValues>('quote'),
  ]);
  const { newDraft } = drafts;
  const edited = new Set(drafts.editedIds);
  const draftClientId = newDraft?.values.client_id;
  const { data: draftClient } = draftClientId
    ? await db.from('clients').select('name').eq('id', draftClientId).maybeSingle()
    : { data: null };
  const quotes = (data ?? []) as unknown as (Quote & {
    clients: Client;
    jobs: { quotes: { status: Quote['status'] }[] };
  })[];
  // Shared fence: "1 of 2 accepted" across the job's parties
  const splitStatus = (q: (typeof quotes)[number]) => {
    const parties = q.jobs.quotes.filter((p) => p.status !== 'cancelled');
    if (parties.length < 2) return null;
    const accepted = parties.filter((p) => p.status === 'accepted').length;
    return `Split · ${accepted} of ${parties.length} accepted`;
  };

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
      {quotes.length === 0 && !newDraft ? (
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
              <TableHead className='w-12' />
            </TableRow>
          </TableHeader>
          <TableBody>
            {newDraft && (
              <DraftRow
                draftKey='quote:new'
                updatedAt={newDraft.updated_at}
                href='/invoicing/quotes/new'
              >
                <TableCell>
                  <DraftBadge />
                </TableCell>
                <TableCell>{draftClient?.name ?? '—'}</TableCell>
                <TableCell />
                <TableCell>
                  {newDraft.values.issue_date
                    ? format(
                        new Date(newDraft.values.issue_date + 'T00:00:00'),
                        'MMM d, yyyy'
                      )
                    : '—'}
                </TableCell>
                <TableCell className='text-right'>
                  {money(docDraftTotal(newDraft.values))}
                </TableCell>
              </DraftRow>
            )}
            {quotes.map((q) => (
              <LinkRow key={q.id} href={`/invoicing/quotes/${q.id}`}>
                <TableCell className='font-mono'>
                  <Link href={`/invoicing/quotes/${q.id}`} className='hover:underline'>
                    {q.quote_number}
                  </Link>
                </TableCell>
                <TableCell>{q.clients.name}</TableCell>
                <TableCell>
                  <div className='flex flex-wrap items-center gap-1.5'>
                    <QuoteStatusBadge status={q.status} />
                    {edited.has(q.id) && (
                      <Link href={`/invoicing/quotes/${q.id}/edit`}>
                        <DraftBadge changes />
                      </Link>
                    )}
                  </div>
                  {splitStatus(q) && (
                    <Text as='p' size='xs' variant='muted' className='mt-1'>
                      {splitStatus(q)}
                    </Text>
                  )}
                </TableCell>
                <TableCell>
                  {format(new Date(q.issue_date + 'T00:00:00'), 'MMM d, yyyy')}
                </TableCell>
                <TableCell className='text-right'>{money(q.total)}</TableCell>
                <TableCell className='text-right'>
                  <QuoteRowActions
                    id={q.id}
                    number={q.quote_number}
                    status={q.status}
                    recipientEmail={q.clients.email}
                    signedPdfPath={q.signed_pdf_path}
                  />
                </TableCell>
              </LinkRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
