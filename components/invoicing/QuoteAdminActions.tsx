'use client';

import { useTransition } from 'react';
import { Copy, Trash2 } from 'lucide-react';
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
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';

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
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant='outline' disabled={isPending}>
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
                router.push('/invoicing/quotes');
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
