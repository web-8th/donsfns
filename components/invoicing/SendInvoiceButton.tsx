'use client';

import { CheckCircle2, Send } from 'lucide-react';
import { useState, useTransition } from 'react';

import { useRouter } from 'next/navigation';

import { useToast } from '@/hooks/use-toast';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { GstNumberDialog } from '@/components/invoicing/GstNumberDialog';
import { GST_NUMBER_MISSING } from '@/lib/invoicing/shared';

interface Props {
  invoiceId: string;
  recipientEmail: string;
  invoiceNumber: string;
  status: string;
  onError?: (msg: string) => void;
  kind?: 'invoice' | 'quote';
}

export function SendInvoiceButton({
  invoiceId,
  recipientEmail,
  invoiceNumber,
  status,
  onError,
  kind = 'invoice',
}: Props) {
  const noun = kind === 'quote' ? 'Quote' : 'Invoice';
  const resend = status !== 'draft';
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [gstOpen, setGstOpen] = useState(false);

  function handleSend() {
    setConfirmOpen(false);
    setPhase('sending');
    startTransition(async () => {
      const res = await fetch(`/api/invoicing/${kind}s/${invoiceId}/send`, {
        method: 'POST',
      });
      const result = await res.json();
      if (result.error) {
        setPhase('idle');
        if (result.error === GST_NUMBER_MISSING) {
          setGstOpen(true);
          return;
        }
        // 400s carry a message Don can act on
        const msg =
          res.status === 400
            ? result.error
            : 'Something went wrong. Please try again or refresh.';
        onError?.(msg);
        toast.error(msg);
      } else {
        setPhase('sent');
        router.refresh();
        toast.success(`${noun} ${invoiceNumber} sent to ${recipientEmail}.`);
      }
    });
  }

  return (
    <>
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogTrigger asChild>
          <Button disabled={isPending}>
            <Send />
            {resend ? `Resend ${noun}` : `Send ${noun}`}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {resend ? `Resend ${kind}?` : `Send ${kind}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will generate a PDF of <strong>{invoiceNumber}</strong> and email it to{' '}
              <strong>{recipientEmail}</strong>
              {kind === 'quote'
                ? ' with a link to accept it online. The quote is valid for 30 days from today.'
                : '.'}
              {resend &&
                ' A new email log entry will be created — the previous send history is preserved.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleSend}>Send</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={phase !== 'idle'}
        onOpenChange={(open) => {
          if (!open && phase === 'sent') setPhase('idle');
        }}
      >
        <DialogContent
          className='flex max-w-xs flex-col items-center gap-4 py-10'
          onInteractOutside={(e) => phase === 'sending' && e.preventDefault()}
          onEscapeKeyDown={(e) => phase === 'sending' && e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle className='text-center'>
              {phase === 'sent' ? `${noun} ${invoiceNumber} Sent.` : `Sending ${kind}…`}
            </DialogTitle>
            <DialogDescription className='text-center'>
              {phase === 'sent'
                ? `${noun} ${invoiceNumber} has been sent to ${recipientEmail}.`
                : `Please wait while we send your ${kind}.`}
            </DialogDescription>
          </DialogHeader>
          {phase === 'sent' ? (
            <CheckCircle2 className='size-8 text-green-500' />
          ) : (
            <Spinner className='size-8' />
          )}
          {phase === 'sent' && (
            <DialogFooter>
              <Button onClick={() => setPhase('idle')}>Close</Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      <GstNumberDialog open={gstOpen} onOpenChange={setGstOpen} />
    </>
  );
}
