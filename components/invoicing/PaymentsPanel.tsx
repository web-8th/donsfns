'use client';

import { useState, useTransition } from 'react';
import { format } from 'date-fns';
import { CalendarIcon, Copy, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';

import type { Payment } from '@/types/database';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { money, round2 } from '@/lib/invoicing/shared';

const METHOD = { etransfer: 'e-Transfer', cheque: 'Cheque', stripe: 'Card' } as const;

interface Props {
  payments: Payment[];
  /** Where a new payment is recorded */
  target: { quote_id: string } | { invoice_id: string };
  /** e.g. "Deposit" or "Balance" */
  dueLabel: string;
  /** What was asked for before any payment: the deposit, or the invoice total */
  amount: number;
  /** Label for `amount` on the receipt, e.g. "Deposit" or "Invoice total" */
  amountLabel: string;
  due: number;
  paid: number;
  /** Omit when no reminders apply (e.g. an invoice without a due date) */
  reminders?: {
    table: 'quotes' | 'invoices';
    id: string;
    paused: boolean;
    count: number;
  };
  requestText: string;
}

export function PaymentsPanel(p: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'etransfer' | 'cheque'>('etransfer');
  const [date, setDate] = useState(new Date());
  const [reference, setReference] = useState('');
  // owing() stops at zero, so the extra is worked out here
  const overpaid = round2(Math.max(0, p.paid - p.amount));
  const paidInFull = p.due <= 0;

  function call(url: string, init: RequestInit, ok: string, after?: () => void) {
    startTransition(async () => {
      const res = await fetch(url, {
        ...init,
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) {
        const { error } = await res.json().catch(() => ({ error: null }));
        toast.error(error ?? 'Something went wrong. Please try again or refresh.');
        return;
      }
      toast.success(ok);
      after?.();
      router.refresh();
    });
  }

  const recordButton = (
    <Button
      size='sm'
      onClick={() => {
        setAmount(p.due > 0 ? p.due.toFixed(2) : '');
        setOpen(true);
      }}
    >
      <Plus />
      Record Payment
    </Button>
  );

  return (
    <div className='space-y-3 rounded-md border p-4'>
      <div className='flex flex-wrap items-start justify-between gap-3'>
        <div>
          <Text
            as='p'
            size='xs'
            variant='muted'
            className='font-medium uppercase tracking-wide'
          >
            Payments
          </Text>
        </div>
        <div className='flex flex-wrap gap-2'>
          {p.due > 0 && (
            <Button
              variant='outline'
              size='sm'
              onClick={async () => {
                await navigator.clipboard.writeText(p.requestText);
                toast.success('Request text copied. Paste it into a text message.');
              }}
            >
              <Copy />
              Copy Request Text
            </Button>
          )}
          {/* Opened from the Record Payment button inside the receipt */}
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Record a payment</DialogTitle>
              </DialogHeader>
              <div className='grid gap-4 sm:grid-cols-2'>
                <div className='space-y-1.5'>
                  <Label htmlFor='pay-amount'>Amount</Label>
                  <Input
                    id='pay-amount'
                    type='number'
                    inputMode='decimal'
                    step='0.01'
                    min='0.01'
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </div>
                <div className='space-y-1.5'>
                  <Label htmlFor='pay-method'>Method</Label>
                  <Select
                    value={method}
                    onValueChange={(v) => setMethod(v as 'etransfer' | 'cheque')}
                  >
                    <SelectTrigger id='pay-method' className='w-full'>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value='etransfer'>Interac e-Transfer</SelectItem>
                      <SelectItem value='cheque'>Cheque</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className='space-y-1.5'>
                  <Label>Received</Label>
                  <Popover open={dateOpen} onOpenChange={setDateOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant='outline'
                        className='w-full justify-start font-normal'
                      >
                        <CalendarIcon />
                        {format(date, 'MMM d, yyyy')}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className='w-auto p-0' align='start'>
                      <Calendar
                        mode='single'
                        selected={date}
                        onSelect={(d) => {
                          if (d) setDate(d);
                          setDateOpen(false);
                        }}
                      />
                    </PopoverContent>
                  </Popover>
                </div>
                <div className='space-y-1.5'>
                  <Label htmlFor='pay-ref'>Reference (optional)</Label>
                  <Input
                    id='pay-ref'
                    placeholder='Cheque # or e-Transfer ref'
                    maxLength={200}
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button
                  disabled={isPending || !(Number(amount) > 0)}
                  onClick={() =>
                    call(
                      '/api/invoicing/payments',
                      {
                        method: 'POST',
                        body: JSON.stringify({
                          ...p.target,
                          amount: Math.round(Number(amount) * 100) / 100,
                          method,
                          reference,
                          received_at: format(date, 'yyyy-MM-dd'),
                        }),
                      },
                      'Payment recorded.',
                      () => {
                        setOpen(false);
                        setReference('');
                      }
                    )
                  }
                >
                  {isPending && <Spinner />}
                  Save Payment
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Receipt: what was asked for, each payment taken off, what's left */}
      <div className='rounded-md border text-sm'>
        <div className='flex items-center justify-between gap-3 px-3 py-2'>
          <Text as='span' size='sm'>
            {p.amountLabel}
          </Text>
          <Text as='span' size='sm' className='font-medium tabular-nums'>
            {money(p.amount)}
          </Text>
        </div>
        {/* No payments: the button shares the empty-state line */}
        {p.payments.length === 0 && (
          <div className='flex items-center justify-between gap-3 border-t px-3 py-2'>
            <Text as='span' size='sm' variant='muted' className='italic'>
              {'invoice_id' in p.target ? 'No payments yet' : 'No deposit paid yet'}
            </Text>
            {recordButton}
          </div>
        )}
        {p.payments.map((pay) => (
          <div
            key={pay.id}
            className='flex items-center justify-between gap-3 border-t px-3 py-2'
          >
            <Text as='span' size='sm' variant='muted'>
              {/* On an invoice, payments without an invoice_id were the quote's deposit */}
              {'invoice_id' in p.target && !pay.invoice_id ? 'Deposit paid' : 'Paid'}{' '}
              {format(new Date(pay.received_at), 'MMM d, yyyy')} by {METHOD[pay.method]}
              {pay.reference && ` (ref ${pay.reference})`}
            </Text>
            <div className='flex items-center gap-1'>
              <Text as='span' size='sm' className='tabular-nums'>
                −{money(pay.amount)}
              </Text>
              {pay.recorded_by === 'don' && (
                <Button
                  variant='ghost'
                  size='icon'
                  className='h-7 w-7 text-destructive hover:bg-destructive/10
                    hover:text-destructive'
                  aria-label='Delete payment'
                  disabled={isPending}
                  onClick={() =>
                    call(
                      `/api/invoicing/payments/${pay.id}`,
                      { method: 'DELETE' },
                      'Payment deleted.'
                    )
                  }
                >
                  <Trash2 />
                </Button>
              )}
            </div>
          </div>
        ))}
        {/* With payments: the button gets its own line under them */}
        {p.payments.length > 0 && (
          <div className='flex justify-end border-t px-3 py-2'>{recordButton}</div>
        )}
        <div
          className='flex items-center justify-between gap-3 border-t-2 bg-muted/40 px-3
            py-2'
        >
          {overpaid > 0 ? (
            <>
              <Text as='span' size='sm' className='font-semibold'>
                Overpaid
              </Text>
              <Text as='span' size='sm' className='font-semibold tabular-nums'>
                {money(overpaid)}
              </Text>
            </>
          ) : p.due > 0 ? (
            <>
              <Text as='span' size='sm' className='font-semibold'>
                {p.dueLabel} owing
              </Text>
              <Text as='span' size='sm' className='font-semibold tabular-nums'>
                {money(p.due)}
              </Text>
            </>
          ) : (
            <>
              <Text
                as='span'
                size='sm'
                className='font-semibold text-green-700 dark:text-green-400'
              >
                {p.dueLabel} paid in full
              </Text>
              <Text as='span' size='sm' className='font-semibold tabular-nums'>
                {money(0)}
              </Text>
            </>
          )}
        </div>
      </div>

      {p.reminders && (
        <div className='flex items-center justify-between gap-3 border-t pt-3'>
          <div>
            <Label htmlFor='reminders'>Email reminders every 3 days</Label>
            <Text size='xs' variant='muted'>
              {p.reminders.count
                ? `${p.reminders.count} reminder${p.reminders.count > 1 ? 's' : ''} sent. `
                : ''}
              {paidInFull
                ? `Off: the ${p.dueLabel.toLowerCase()} is paid in full.`
                : "Turn off if the customer told you when they'll pay."}
            </Text>
          </div>
          <Switch
            id='reminders'
            // Paid in full: the daily job sends nothing, so show it off and locked.
            // Delete a payment and it follows Don's own setting again.
            checked={!paidInFull && !p.reminders.paused}
            disabled={isPending || paidInFull}
            onCheckedChange={(on) =>
              call(
                '/api/invoicing/reminders',
                {
                  method: 'POST',
                  body: JSON.stringify({
                    table: p.reminders!.table,
                    id: p.reminders!.id,
                    paused: !on,
                  }),
                },
                on ? 'Reminders on.' : 'Reminders paused.'
              )
            }
          />
        </div>
      )}
    </div>
  );
}
