'use client';

import { format } from 'date-fns';
import { CopyPlus, Eye, MoreHorizontal, Pencil, Plus, Send, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import type { Client, Invoice } from '@/types/database';
import { useDuplicate } from '@/components/invoicing/DuplicateButton';
import { useListSearch } from '@/components/invoicing/ListSearch';
import { GstNumberDialog } from '@/components/invoicing/GstNumberDialog';
import { useToast } from '@/hooks/use-toast';
import { GST_NUMBER_MISSING } from '@/lib/invoicing/shared';
import { cn } from '@/lib/utils';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import { Text } from '@/components/Text';
import { DraftBadge, DraftRow } from './DraftRow';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface LatestLog {
  sent_at: string;
  recipient_email: string;
}

interface InvoiceRow extends Invoice {
  clients: Client;
  isStale: boolean;
  latestLog: LatestLog | null;
}

interface NewInvoiceDraft {
  updated_at: string;
  client_name: string | null;
  issue_date: string | null;
  total: number;
}

interface Props {
  invoices: InvoiceRow[];
  // An unsaved new invoice, shown as the first row
  newDraft?: NewInvoiceDraft | null;
  // Invoices with unsaved edits
  editedIds?: string[];
}

export function InvoicesTable({ invoices, newDraft = null, editedIds = [] }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [gstOpen, setGstOpen] = useState(false);

  const {
    bar: searchBar,
    filtered,
    hasSearch,
  } = useListSearch(invoices, {
    number: { label: 'Invoice #', prefix: 'INV-', get: (inv) => inv.invoice_number },
    client: (inv) => inv.clients,
    date: (inv) => inv.issue_date,
    status: {
      label: 'Status',
      get: (inv) => inv.status,
      options: [
        { value: 'draft', label: 'Draft' },
        { value: 'sent', label: 'Sent' },
      ],
    },
  });

  function handleDelete(id: string) {
    startTransition(async () => {
      const res = await fetch(`/api/invoicing/invoices/${id}`, { method: 'DELETE' });
      const result = await res.json();
      if (result.error) {
        toast.error('Something went wrong. Please try again or refresh.');
        return;
      }
      router.refresh();
      toast.success('Invoice deleted.');
    });
  }

  async function handleSend(id: string) {
    setSendingId(id);
    try {
      const res = await fetch(`/api/invoicing/invoices/${id}/send`, { method: 'POST' });
      const result = await res.json();
      if (result.error === GST_NUMBER_MISSING) {
        setGstOpen(true);
      } else if (result.error) {
        toast.error('Something went wrong. Please try again or refresh.');
      } else {
        router.refresh();
        toast.success('Invoice sent.');
      }
    } finally {
      setSendingId(null);
    }
  }

  return (
    <div className='space-y-4'>
      {searchBar}

      <div className='flex items-center justify-between'>
        <Text size='sm' variant='muted'>
          {hasSearch
            ? `${filtered.length} of ${invoices.length} invoice${invoices.length !== 1 ? 's' : ''}`
            : `${invoices.length} invoice${invoices.length !== 1 ? 's' : ''}`}
        </Text>
        <Button size='sm' asChild>
          <Link href='/invoicing/invoices/new'>
            <Plus />
            New Invoice
          </Link>
        </Button>
      </div>

      <div className='rounded-md border'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Invoice #</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className='text-right'>Total</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {newDraft && !hasSearch && (
              <DraftRow
                draftKey='invoice:new'
                updatedAt={newDraft.updated_at}
                href='/invoicing/invoices/new'
              >
                <TableCell>
                  <DraftBadge />
                </TableCell>
                <TableCell>{newDraft.client_name ?? '—'}</TableCell>
                <TableCell className='text-muted-foreground'>
                  {newDraft.issue_date
                    ? format(new Date(newDraft.issue_date + 'T00:00:00'), 'MMM d, yyyy')
                    : '—'}
                </TableCell>
                <TableCell />
                <TableCell className='text-right font-medium'>
                  ${newDraft.total.toFixed(2)}
                </TableCell>
              </DraftRow>
            )}
            {filtered.length === 0 && !(newDraft && !hasSearch) && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className='py-10 text-center text-muted-foreground'
                >
                  {hasSearch
                    ? 'No invoices match your search.'
                    : 'No invoices yet. Create your first invoice to get started.'}
                </TableCell>
              </TableRow>
            )}
            {filtered.map((inv) => {
              const isSending = sendingId === inv.id;

              return (
                <TableRow
                  key={inv.id}
                  className='cursor-pointer'
                  onClick={() => router.push(`/invoicing/invoices/${inv.id}`)}
                >
                  <TableCell className='font-mono text-sm font-medium'>
                    {inv.invoice_number}
                  </TableCell>
                  <TableCell>{inv.clients?.name ?? '—'}</TableCell>
                  <TableCell className='text-muted-foreground'>
                    {format(new Date(inv.issue_date + 'T00:00:00'), 'MMM d, yyyy')}
                  </TableCell>
                  <TableCell>
                    <div className='flex flex-wrap items-center gap-1.5'>
                      <Badge
                        className='font-mono'
                        variant={inv.status === 'sent' ? 'default' : 'secondary'}
                      >
                        {inv.status}
                      </Badge>
                      {editedIds.includes(inv.id) && (
                        <Link
                          href={`/invoicing/invoices/${inv.id}/edit`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <DraftBadge changes />
                        </Link>
                      )}
                      {/* Edited after the last send: the client has an outdated copy */}
                      {inv.isStale && (
                        <Badge
                          variant='outline'
                          className='border-amber-300 bg-amber-50 font-mono text-amber-700
                            dark:border-amber-800/60 dark:bg-amber-950/30
                            dark:text-amber-400'
                        >
                          needs resend
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className='text-right font-medium'>
                    ${inv.total.toFixed(2)}
                  </TableCell>
                  <TableCell className='text-right'>
                    <InvoiceRowActions
                      inv={inv}
                      isSending={isSending}
                      sendDisabled={sendingId !== null}
                      deleteDisabled={isPending}
                      onSend={() => handleSend(inv.id)}
                      onDelete={() => handleDelete(inv.id)}
                    />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <GstNumberDialog open={gstOpen} onOpenChange={setGstOpen} />
    </div>
  );
}

interface InvoiceRowActionsProps {
  inv: InvoiceRow;
  isSending: boolean;
  sendDisabled: boolean;
  deleteDisabled: boolean;
  onSend: () => void;
  onDelete: () => void;
}

function InvoiceRowActions({
  inv,
  isSending,
  sendDisabled,
  deleteDisabled,
  onSend,
  onDelete,
}: InvoiceRowActionsProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const recipientEmail = inv.latestLog?.recipient_email ?? inv.clients?.email;
  const isResend = inv.status === 'sent' || inv.latestLog !== null;
  const copy = useDuplicate('invoice', inv.id);
  const busy = isSending || deleteDisabled || copy.isPending;

  // Stop clicks here (React bubbles portal events too: popover, dialogs) from
  // reaching the row, which opens the invoice
  return (
    <div className='inline-flex' onClick={(e) => e.stopPropagation()}>
      <Popover open={menuOpen} onOpenChange={setMenuOpen}>
        <PopoverTrigger asChild>
          <Button
            variant='outline'
            size='icon'
            className='relative h-8 w-8'
            aria-label={`Actions for invoice ${inv.invoice_number}`}
          >
            {busy ? (
              <Spinner className='h-4 w-4' />
            ) : (
              <MoreHorizontal className='h-4 w-4' />
            )}
            {inv.isStale && !busy && (
              <span
                className='absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-amber-500'
              />
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent align='end' className='w-44 p-1'>
          <div className='flex flex-col'>
            <Button
              variant='ghost'
              size='sm'
              className={cn(
                'justify-start font-normal',
                inv.isStale &&
                  `text-amber-600 hover:text-amber-700 dark:text-amber-500
                  dark:hover:text-amber-400`
              )}
              disabled={sendDisabled}
              onClick={() => {
                setMenuOpen(false);
                setSendOpen(true);
              }}
            >
              <Send className='h-3.5 w-3.5' />
              {isResend ? 'Resend' : 'Send'}
            </Button>
            <Button
              variant='ghost'
              size='sm'
              className='justify-start font-normal'
              asChild
            >
              <Link href={`/invoicing/invoices/${inv.id}`}>
                <Eye className='h-3.5 w-3.5' />
                View
              </Link>
            </Button>
            <Button
              variant='ghost'
              size='sm'
              className='justify-start font-normal'
              asChild
            >
              <Link href={`/invoicing/invoices/${inv.id}/edit`}>
                <Pencil className='h-3.5 w-3.5' />
                Edit
              </Link>
            </Button>
            <Button
              variant='ghost'
              size='sm'
              className='justify-start font-normal'
              disabled={copy.isPending}
              onClick={() => {
                setMenuOpen(false);
                copy.duplicate();
              }}
            >
              <CopyPlus className='h-3.5 w-3.5' />
              Duplicate
            </Button>
            <Separator className='my-1' />
            <Button
              variant='ghost'
              size='sm'
              className='justify-start font-normal text-destructive hover:text-white'
              disabled={deleteDisabled}
              onClick={() => {
                setMenuOpen(false);
                setDeleteOpen(true);
              }}
            >
              <Trash2 className='h-3.5 w-3.5' />
              Delete
            </Button>
          </div>
        </PopoverContent>
      </Popover>

      {/* Send / Resend confirmation */}
      <AlertDialog open={sendOpen} onOpenChange={setSendOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {inv.isStale
                ? 'Invoice edited since last send'
                : isResend
                  ? `Resend ${inv.invoice_number}?`
                  : `Send ${inv.invoice_number}?`}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className='space-y-3 text-left text-sm text-muted-foreground'>
                {inv.isStale && inv.latestLog && (
                  <div
                    className='rounded-md border border-amber-200 bg-amber-50 px-3 py-2
                      text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/30
                      dark:text-amber-200'
                  >
                    This invoice was sent to{' '}
                    <strong>{inv.latestLog.recipient_email}</strong> on{' '}
                    <strong>
                      {format(new Date(inv.latestLog.sent_at), 'MMM d, yyyy')}
                    </strong>{' '}
                    but has since been edited. The client may have an outdated version.
                  </div>
                )}
                <p>
                  {isResend
                    ? `A new PDF of ${inv.invoice_number} will be generated and emailed to ${recipientEmail}.`
                    : `A PDF of ${inv.invoice_number} will be generated and emailed to ${recipientEmail}.`}
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={onSend}>
              {isResend ? 'Resend' : 'Send'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete confirmation */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete invoice?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete invoice <strong>{inv.invoice_number}</strong>{' '}
              and its email log.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={onDelete}
              className='bg-destructive text-destructive-foreground
                hover:bg-destructive/90'
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
