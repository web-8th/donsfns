'use client';

import { useState, useTransition } from 'react';
import { format } from 'date-fns';
import {
  CopyPlus,
  Eye,
  FileSignature,
  MoreHorizontal,
  Pencil,
  Send,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import type { Quote } from '@/types/database';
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
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import { useDuplicate } from '@/components/invoicing/DuplicateButton';
import { DeleteQuoteDialog } from '@/components/invoicing/QuoteAdminActions';
import { GstNumberDialog } from '@/components/invoicing/GstNumberDialog';
import { useToast } from '@/hooks/use-toast';
import { GST_NUMBER_MISSING } from '@/lib/invoicing/shared';
import { cn } from '@/lib/utils';

interface Props {
  id: string;
  number: string;
  status: Quote['status'];
  recipientEmail: string;
  /** Storage path of the copy the customer signed, once accepted */
  signedPdfPath?: string | null;
  /** Edited since the last send: highlights Resend, like the invoices list */
  isStale?: boolean;
  latestLog?: { sent_at: string; recipient_email: string } | null;
}

/**
 * Row menu for the quotes list, same as the invoices list: send, view, signed copy, edit,
 * duplicate, delete (any status; the linked invoice goes too, after a warning).
 */
export function QuoteRowActions({
  id,
  number,
  status,
  recipientEmail,
  signedPdfPath,
  isStale = false,
  latestLog = null,
}: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [menuOpen, setMenuOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [gstOpen, setGstOpen] = useState(false);
  const copy = useDuplicate('quote', id);

  // Mirrors the API: accepted/cancelled quotes can't be edited or sent
  const locked = status === 'accepted' || status === 'cancelled';
  const isResend = status !== 'draft';

  function openSigned(path: string) {
    setMenuOpen(false);
    // Open the tab inside the click, before the fetch, so mobile browsers don't block it
    const tab = window.open('', '_blank');
    startTransition(async () => {
      const res = await fetch(
        `/api/invoicing/quotes/${id}/pdf-url?pdf_path=${encodeURIComponent(path)}`
      );
      const { url } = await res.json().catch(() => ({}));
      if (url && tab) tab.location.href = url;
      else {
        tab?.close();
        toast.error('Could not open the signed copy. Please try again or refresh.');
      }
    });
  }

  function run(url: string, method: string, done: string) {
    startTransition(async () => {
      const res = await fetch(url, { method });
      const result = await res.json();
      if (result.error) {
        if (result.error === GST_NUMBER_MISSING) {
          setGstOpen(true);
          return;
        }
        // 400/409s carry a message Don can act on (e.g. split quote)
        toast.error(
          res.status === 400 || res.status === 409
            ? result.error
            : 'Something went wrong. Please try again or refresh.'
        );
        return;
      }
      router.refresh();
      toast.success(done);
    });
  }

  return (
    <div className='inline-flex'>
      <Popover open={menuOpen} onOpenChange={setMenuOpen}>
        <PopoverTrigger asChild>
          <Button
            variant='outline'
            size='icon'
            className='relative h-8 w-8'
            aria-label={`Actions for quote ${number}`}
          >
            {isPending || copy.isPending ? (
              <Spinner className='h-4 w-4' />
            ) : (
              <MoreHorizontal className='h-4 w-4' />
            )}
            {isStale && !isPending && !copy.isPending && (
              <span
                className='absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-amber-500'
              />
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent align='end' className='w-44 p-1'>
          <div className='flex flex-col'>
            {!locked && (
              <Button
                variant='ghost'
                size='sm'
                className={cn(
                  'justify-start font-normal',
                  isStale &&
                    `text-amber-600 hover:text-amber-700 dark:text-amber-500
                    dark:hover:text-amber-400`
                )}
                disabled={isPending}
                onClick={() => {
                  setMenuOpen(false);
                  setSendOpen(true);
                }}
              >
                <Send className='h-3.5 w-3.5' />
                {isResend ? 'Resend' : 'Send'}
              </Button>
            )}
            <Button
              variant='ghost'
              size='sm'
              className='justify-start font-normal'
              asChild
            >
              <Link href={`/invoicing/quotes/${id}`}>
                <Eye className='h-3.5 w-3.5' />
                View
              </Link>
            </Button>
            {signedPdfPath && (
              <Button
                variant='ghost'
                size='sm'
                className='justify-start font-normal'
                disabled={isPending}
                onClick={() => openSigned(signedPdfPath)}
              >
                <FileSignature className='h-3.5 w-3.5' />
                Signed copy
              </Button>
            )}
            {!locked && (
              <Button
                variant='ghost'
                size='sm'
                className='justify-start font-normal'
                asChild
              >
                <Link href={`/invoicing/quotes/${id}/edit`}>
                  <Pencil className='h-3.5 w-3.5' />
                  Edit
                </Link>
              </Button>
            )}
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
              disabled={isPending}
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

      <AlertDialog open={sendOpen} onOpenChange={setSendOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {isStale
                ? 'Quote edited since last send'
                : isResend
                  ? `Resend ${number}?`
                  : `Send ${number}?`}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className='space-y-3 text-left text-sm text-muted-foreground'>
                {isStale && latestLog && (
                  <div
                    className='rounded-md border border-amber-200 bg-amber-50 px-3 py-2
                      text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/30
                      dark:text-amber-200'
                  >
                    This quote was sent to <strong>{latestLog.recipient_email}</strong> on{' '}
                    <strong>{format(new Date(latestLog.sent_at), 'MMM d, yyyy')}</strong>{' '}
                    but has since been edited. The client may have an outdated version.
                  </div>
                )}
                <p>
                  {isResend ? 'A new PDF' : 'A PDF'} of {number} will be generated and
                  emailed to {recipientEmail}.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                run(
                  `/api/invoicing/quotes/${id}/send`,
                  'POST',
                  `Quote ${number} sent to ${recipientEmail}.`
                )
              }
            >
              {isResend ? 'Resend' : 'Send'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <DeleteQuoteDialog
        quoteId={id}
        number={number}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onDeleted={() => router.refresh()}
      />

      <GstNumberDialog open={gstOpen} onOpenChange={setGstOpen} />
    </div>
  );
}
