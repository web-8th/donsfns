'use client';

import { useState, useTransition } from 'react';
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

export function DeleteDraftQuoteButton({
  quoteId,
  number,
}: {
  quoteId: string;
  number: string;
}) {
  const router = useRouter();
  const { mode, go } = usePanelNav();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant='destructive' disabled={isPending}>
          <Trash2 />
          Delete
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete draft {number}?</AlertDialogTitle>
          <AlertDialogDescription>
            The draft, its sketch and its cost sheet are deleted. This can&apos;t be
            undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant='destructive'
            onClick={() =>
              startTransition(async () => {
                const res = await fetch(`/api/invoicing/quotes/${quoteId}`, {
                  method: 'DELETE',
                });
                if (!res.ok) {
                  toast.error('Something went wrong. Please try again or refresh.');
                  return;
                }
                toast.success(`Draft ${number} deleted.`);
                // In the side panel: close it (the list reloads as it closes)
                if (mode === 'panel') router.back();
                else go('/invoicing/quotes');
              })
            }
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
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
