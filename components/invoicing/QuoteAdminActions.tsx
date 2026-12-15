'use client';

import { useEffect, useState, useTransition } from 'react';
import { Ban, CircleCheck, Copy, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Text } from '@/components/Text';
import { usePanelNav } from '@/components/invoicing/PanelNav';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { useToast } from '@/hooks/use-toast';
import type { QuoteDeleteImpact } from '@/lib/invoicing/delete-quote';
import { money } from '@/lib/invoicing/shared';

export function CopyQuoteLinkButton({ token }: { token: string }) {
  const { toast } = useToast();
  return (
    <Button
      variant='outline'
      onClick={async () => {
        await navigator.clipboard.writeText(`${window.location.origin}/quote/${token}`);
        toast.success('Quote link copied.');
      }}
    >
      <Copy />
      Copy Link
    </Button>
  );
}

/**
 * Confirm dialog for deleting a quote. Loads what else goes with it first: the invoice
 * made from the quote is deleted too (chain effect), so it says so plainly.
 */
export function DeleteQuoteDialog({
  quoteId,
  number,
  open,
  onOpenChange,
  onDeleted,
}: {
  quoteId: string;
  number: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}) {
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [impact, setImpact] = useState<QuoteDeleteImpact | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!open) return;
    let live = true;
    fetch(`/api/invoicing/quotes/${quoteId}/delete-impact`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: QuoteDeleteImpact) => live && setImpact(d))
      .catch(() => live && setLoadError(true));
    return () => {
      live = false;
      // Fresh check next time the dialog opens
      setImpact(null);
      setLoadError(false);
    };
  }, [open, quoteId]);

  const inv = impact?.invoice;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {inv
              ? `Delete ${number} and invoice ${inv.invoice_number}?`
              : `Delete ${number}?`}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className='space-y-3 text-left text-sm text-muted-foreground'>
              {!impact && !loadError && (
                <div className='flex items-center gap-2'>
                  <Spinner className='h-4 w-4' />
                  Checking what is linked to this quote…
                </div>
              )}
              {loadError && (
                <Text as='p' size='sm' className='text-destructive'>
                  Could not check what is linked to this quote. Close and try again.
                </Text>
              )}
              {impact?.split && (
                <Text as='p' size='sm'>
                  This quote is part of a split. Remove the party from the split instead.
                </Text>
              )}
              {impact && !impact.split && (
                <>
                  {inv && (
                    <div
                      className='rounded-md border border-destructive/40 bg-destructive/10
                        px-3 py-2 text-destructive'
                    >
                      <strong>Chain effect:</strong> invoice{' '}
                      <strong>{inv.invoice_number}</strong> ({inv.status}) was made from
                      this quote, so it will be deleted too, with its email history and
                      PDFs.
                    </div>
                  )}
                  <Text as='p' size='sm'>
                    {number} ({impact.status.replace('_', ' ')}) is deleted with its
                    sketch, cost sheet, email history, signed copy and activity.
                    {impact.status !== 'draft' &&
                      ' The link the customer has stops working.'}
                  </Text>
                  {impact.payments > 0 && (
                    <Text as='p' size='sm'>
                      {impact.payments} recorded payment
                      {impact.payments === 1 ? ' is' : 's are'} kept.
                    </Text>
                  )}
                  <Text as='p' size='sm' className='font-medium text-foreground'>
                    This can&apos;t be undone.
                  </Text>
                </>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant='destructive'
            disabled={!impact || impact.split || isPending}
            onClick={(e) => {
              e.preventDefault();
              startTransition(async () => {
                const res = await fetch(`/api/invoicing/quotes/${quoteId}`, {
                  method: 'DELETE',
                });
                const result = await res.json().catch(() => ({}));
                if (!res.ok) {
                  toast.error(
                    res.status === 409 && result.error
                      ? result.error
                      : 'Something went wrong. Please try again or refresh.'
                  );
                  return;
                }
                onOpenChange(false);
                toast.success(
                  inv
                    ? `Quote ${number} and invoice ${inv.invoice_number} deleted.`
                    : `Quote ${number} deleted.`
                );
                onDeleted();
              });
            }}
          >
            {isPending && <Spinner />}
            {inv ? 'Delete both' : 'Delete'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Delete button on the quote page; closes the panel or goes back to the list after. */
export function DeleteQuoteButton({
  quoteId,
  number,
}: {
  quoteId: string;
  number: string;
}) {
  const router = useRouter();
  const { mode, go } = usePanelNav();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant='destructive' onClick={() => setOpen(true)}>
        <Trash2 />
        Delete
      </Button>
      <DeleteQuoteDialog
        quoteId={quoteId}
        number={number}
        open={open}
        onOpenChange={setOpen}
        onDeleted={() => {
          // In the side panel: close it (the list reloads as it closes)
          if (mode === 'panel') router.back();
          else go('/invoicing/quotes');
        }}
      />
    </>
  );
}

export function SignedPdfLink({ quoteId, path }: { quoteId: string; path: string }) {
  const { toast } = useToast();
  return (
    <Button
      variant='link'
      className='h-auto p-0'
      onClick={async () => {
        const res = await fetch(
          `/api/invoicing/quotes/${quoteId}/pdf-url?pdf_path=${encodeURIComponent(path)}`
        );
        const { url } = await res.json();
        if (url) window.open(url, '_blank');
        else toast.error('Something went wrong. Please try again or refresh.');
      }}
    >
      Download PDF
    </Button>
  );
}

export function MarkCompleteButton({ quoteId }: { quoteId: string }) {
  const { go } = usePanelNav();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button disabled={isPending}>
          {isPending ? <Spinner /> : <CircleCheck />}
          Mark Complete
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Job done?</AlertDialogTitle>
          <AlertDialogDescription>
            This makes a draft invoice from the accepted quote, due in 7 days, with the
            deposit shown as paid. Add any extras, then send it to ask for the balance.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() =>
              startTransition(async () => {
                const res = await fetch(`/api/invoicing/quotes/${quoteId}/complete`, {
                  method: 'POST',
                });
                const { id, error } = await res.json();
                if (!res.ok || !id) {
                  toast.error(
                    error ?? 'Something went wrong. Please try again or refresh.'
                  );
                  return;
                }
                go(`/invoicing/invoices/${id}`);
              })
            }
          >
            Create Invoice
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function CancelQuoteButton({
  quoteId,
  number,
  paid,
}: {
  quoteId: string;
  number: string;
  paid: number;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [fee, setFee] = useState('0');
  const feeN = Number(fee) || 0;
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant='destructive' disabled={isPending}>
          <Ban />
          Cancel Quote
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Cancel {number}?</AlertDialogTitle>
          <AlertDialogDescription>
            The customer can no longer accept it.
            {paid > 0 &&
              ` They paid ${money(paid)}. If materials were already brought in, keep a restocking fee; the rest is refunded by e-Transfer.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {paid > 0 && (
          <div className='space-y-1.5'>
            <Label htmlFor='cancel-fee'>Restocking fee</Label>
            <Input
              id='cancel-fee'
              type='number'
              inputMode='decimal'
              step='0.01'
              min='0'
              max={paid}
              value={fee}
              onChange={(e) => setFee(e.target.value)}
            />
            <Text size='xs' variant='muted'>
              Refund owed: {money(Math.max(0, paid - feeN))}
            </Text>
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Keep Quote</AlertDialogCancel>
          <AlertDialogAction
            variant='destructive'
            disabled={feeN < 0 || feeN > paid}
            onClick={() =>
              startTransition(async () => {
                const res = await fetch(`/api/invoicing/quotes/${quoteId}/cancel`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ fee: feeN }),
                });
                const { error } = await res.json();
                if (!res.ok) {
                  toast.error(
                    error ?? 'Something went wrong. Please try again or refresh.'
                  );
                  return;
                }
                toast.success(`Quote ${number} cancelled.`);
                router.refresh();
              })
            }
          >
            Cancel Quote
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
