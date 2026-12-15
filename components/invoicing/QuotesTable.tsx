'use client';

import { format } from 'date-fns';
import { Plus } from 'lucide-react';
import Link from 'next/link';

import type { Quote } from '@/types/database';
import { DraftBadge, DraftRow, NeedsResendBadge } from '@/components/invoicing/DraftRow';
import { LinkRow } from '@/components/invoicing/LinkRow';
import { useListSearch } from '@/components/invoicing/ListSearch';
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
import { money } from '@/lib/invoicing/shared';

export interface QuoteListRow {
  id: string;
  quote_number: string;
  status: Quote['status'];
  issue_date: string;
  total: number;
  signed_pdf_path: string | null;
  client: { id: string; name: string; email: string };
  /** Shared fence: "Split · 1 of 2 accepted" */
  splitStatus: string | null;
  /** Has unsaved edits */
  edited: boolean;
  /** Edited since the last send: the client has an outdated copy */
  isStale: boolean;
  latestLog: { sent_at: string; recipient_email: string } | null;
}

interface NewQuoteDraft {
  updated_at: string;
  client_name: string | null;
  issue_date: string | null;
  total: number;
}

const STATUSES: { value: Quote['status']; label: string }[] = [
  { value: 'draft', label: 'Draft' },
  { value: 'sent', label: 'Sent' },
  { value: 'changes_requested', label: 'Changes requested' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'declined', label: 'Declined' },
  { value: 'cancelled', label: 'Cancelled' },
];

const fmtDate = (d: string) => format(new Date(d + 'T00:00:00'), 'MMM d, yyyy');

export function QuotesTable({
  quotes,
  newDraft,
}: {
  quotes: QuoteListRow[];
  newDraft: NewQuoteDraft | null;
}) {
  const { bar, filtered, hasSearch } = useListSearch(quotes, {
    number: { label: 'Quote #', prefix: 'Q-', get: (q) => q.quote_number },
    client: (q) => q.client,
    date: (q) => q.issue_date,
    status: { label: 'Status', get: (q) => q.status, options: STATUSES },
  });
  const showDraft = !!newDraft && !hasSearch;

  return (
    <div className='space-y-4'>
      {bar}

      <div className='flex items-center justify-between'>
        <Text size='sm' variant='muted'>
          {hasSearch
            ? `${filtered.length} of ${quotes.length} quote${quotes.length !== 1 ? 's' : ''}`
            : `${quotes.length} quote${quotes.length !== 1 ? 's' : ''}`}
        </Text>
        <Button size='sm' asChild>
          <Link href='/invoicing/quotes/new'>
            <Plus />
            New Quote
          </Link>
        </Button>
      </div>

      <div className='rounded-md border'>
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
            {showDraft && (
              <DraftRow
                draftKey='quote:new'
                updatedAt={newDraft.updated_at}
                href='/invoicing/quotes/new'
              >
                <TableCell>
                  <DraftBadge />
                </TableCell>
                <TableCell>{newDraft.client_name ?? '—'}</TableCell>
                <TableCell />
                <TableCell>
                  {newDraft.issue_date ? fmtDate(newDraft.issue_date) : '—'}
                </TableCell>
                <TableCell className='text-right'>{money(newDraft.total)}</TableCell>
              </DraftRow>
            )}
            {filtered.length === 0 && !showDraft && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className='py-10 text-center text-muted-foreground'
                >
                  {hasSearch ? 'No quotes match your search.' : 'No quotes yet.'}
                </TableCell>
              </TableRow>
            )}
            {filtered.map((q) => (
              <LinkRow key={q.id} href={`/invoicing/quotes/${q.id}`}>
                <TableCell className='font-mono'>
                  <Link href={`/invoicing/quotes/${q.id}`} className='hover:underline'>
                    {q.quote_number}
                  </Link>
                </TableCell>
                <TableCell>{q.client.name}</TableCell>
                <TableCell>
                  <div className='flex flex-wrap items-center gap-1.5'>
                    <QuoteStatusBadge status={q.status} />
                    {q.edited && (
                      <Link href={`/invoicing/quotes/${q.id}/edit`}>
                        <DraftBadge changes />
                      </Link>
                    )}
                    {q.isStale && <NeedsResendBadge />}
                  </div>
                  {q.splitStatus && (
                    <Text as='p' size='xs' variant='muted' className='mt-1'>
                      {q.splitStatus}
                    </Text>
                  )}
                </TableCell>
                <TableCell>{fmtDate(q.issue_date)}</TableCell>
                <TableCell className='text-right'>{money(q.total)}</TableCell>
                <TableCell className='text-right'>
                  <QuoteRowActions
                    id={q.id}
                    number={q.quote_number}
                    status={q.status}
                    recipientEmail={q.client.email}
                    signedPdfPath={q.signed_pdf_path}
                    isStale={q.isStale}
                    latestLog={q.latestLog}
                  />
                </TableCell>
              </LinkRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
