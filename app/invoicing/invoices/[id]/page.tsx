import { format, formatDate } from 'date-fns';
import { ChevronLeft, Info, Pencil } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import type {
  Client,
  Invoice,
  InvoiceEmailLog,
  InvoiceSnapshot,
  Payment,
} from '@/types/database';
import { PaymentsPanel } from '@/components/invoicing/PaymentsPanel';
import { etransferEmail, getSettings } from '@/lib/invoicing/server';
import { owing, paymentRequestText, round2 } from '@/lib/invoicing/shared';
import { computeIsStale } from '@/lib/invoicing/is-stale';
import { LineItemsSummary } from '@/components/invoicing/LineItemsSummary';
import { SentHistory } from '@/components/invoicing/SentHistory';
import { DuplicateButton } from '@/components/invoicing/DuplicateButton';
import { SendInvoiceButton } from '@/components/invoicing/SendInvoiceButton';
import { Text } from '@/components/Text';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { createAdminClient } from '@/utils/supabase/server-admin';

export default async function InvoiceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const { id } = await params;
  // Opened from the activity feed: the back link returns there
  const fromActivity = (await searchParams).from === 'activity';
  const supabase = createAdminClient();

  const [{ data: raw }, { data: logData }, settings] = await Promise.all([
    supabase
      .from('invoices')
      .select('*, clients(*), quotes(quote_number)')
      .eq('id', id)
      .single(),
    supabase
      .from('invoice_email_log')
      .select('*')
      .eq('invoice_id', id)
      .order('sent_at', { ascending: false }),
    getSettings(supabase),
  ]);

  if (!raw) notFound();

  const invoice = raw as unknown as Invoice & {
    clients: Client;
    quotes: { quote_number: string } | null;
  };
  const client = invoice.clients;
  const logs = (logData ?? []) as unknown as InvoiceEmailLog[];

  const latestLog = logs[0] ?? null;
  const latestSnapshot = latestLog
    ? (latestLog.snapshot as unknown as InvoiceSnapshot)
    : null;

  const isStale = computeIsStale(invoice, latestSnapshot);

  // Payments on this invoice, plus the deposit paid on the quote it came from
  const { data: payData } = await supabase
    .from('payments')
    .select('*')
    .eq('status', 'received')
    .or(
      [`invoice_id.eq.${id}`, invoice.quote_id && `quote_id.eq.${invoice.quote_id}`]
        .filter(Boolean)
        .join(',')
    )
    .order('received_at');
  const payments = (payData ?? []) as Payment[];
  const paid = round2(payments.reduce((t, p) => t + Number(p.amount), 0));
  const balance = owing(invoice.total, paid);

  return (
    <div className='space-y-4'>
      <Button variant='outline' size='sm' asChild className='mb-2 w-full lg:w-auto'>
        <Link href={fromActivity ? '/invoicing/activity' : '/invoicing/invoices'}>
          <ChevronLeft />
          {fromActivity ? 'Back to Activity' : 'Back to Invoices'}
        </Link>
      </Button>

      {isStale && latestLog && (
        <div
          className='flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50
            px-4 py-3 text-sm text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/30
            dark:text-amber-200 max-w-4xl mx-auto'
        >
          <Info className='mt-0.5 h-4 w-4 shrink-0' />
          <span>
            This invoice was sent to <strong>{latestLog.recipient_email}</strong> on{' '}
            <strong>
              {formatDate(new Date(latestLog.sent_at), "MMM d, yyyy 'at' h:mm a")}
            </strong>
            , and has changed since then. The client may have an outdated version — resend
            to update them.
          </span>
        </div>
      )}

      <div className='max-w-4xl mx-auto space-y-8'>
        {/* Header */}
        <div className='flex flex-wrap items-start justify-between gap-4'>
          <div>
            <div className='flex items-center gap-3'>
              <Text as='h2' variant='hd-lg' className='font-mono'>
                {invoice.invoice_number}
              </Text>
              <Badge
                className='font-mono'
                variant={invoice.status === 'sent' ? 'default' : 'secondary'}
              >
                status: {invoice.status}
              </Badge>
            </div>
            <Text variant='muted' size='sm' className='mt-1'>
              Issued {format(new Date(invoice.issue_date + 'T00:00:00'), 'MMMM d, yyyy')}
              {invoice.due_date &&
                ` · Due ${format(new Date(invoice.due_date + 'T00:00:00'), 'MMMM d, yyyy')}`}
              {invoice.quote_id && invoice.quotes && (
                <>
                  {' · From '}
                  <Link
                    href={`/invoicing/quotes/${invoice.quote_id}`}
                    className='font-mono underline-offset-4 hover:underline'
                  >
                    {invoice.quotes.quote_number}
                  </Link>
                </>
              )}
            </Text>
          </div>
          <div className='flex flex-col items-end gap-1 w-full'>
            <div className='flex flex-wrap justify-end gap-2'>
              <DuplicateButton kind='invoice' id={id} number={invoice.invoice_number} />
              <Button variant='outline' asChild>
                <Link href={`/invoicing/invoices/${id}/edit`}>
                  <Pencil />
                  Edit
                </Link>
              </Button>
              <SendInvoiceButton
                invoiceId={id}
                recipientEmail={client.email}
                invoiceNumber={invoice.invoice_number}
                status={invoice.status as 'draft' | 'sent'}
              />
            </div>
            {invoice.status === 'sent' && (
              <Text variant='muted' size='xs' className='flex items-center gap-1'>
                <Info className='h-3 w-3 shrink-0' />
                New work = new invoice, even for the same client. Use Resend on an
                existing invoice incase there was an edit on it.
              </Text>
            )}
          </div>
        </div>

        {/* Client + meta */}
        <div className='grid gap-6 sm:grid-cols-2'>
          <div className='rounded-md border p-4'>
            <Text
              as='p'
              size='xs'
              variant='muted'
              className='mb-2 font-medium uppercase tracking-wide'
            >
              Bill To
            </Text>
            <Text as='p' size='sm' className='font-semibold'>
              {client.name}
            </Text>
            {client.address && (
              <Text as='p' size='sm' variant='muted' className='mt-0.5'>
                {client.address}
              </Text>
            )}
            <Text as='p' size='sm' variant='muted' className='mt-0.5'>
              {client.email}
            </Text>
            {client.phone && (
              <Text as='p' size='sm' variant='muted' className='mt-0.5'>
                {client.phone}
              </Text>
            )}
          </div>
          <div className='rounded-md border p-4'>
            <Text
              as='p'
              size='xs'
              variant='muted'
              className='mb-2 font-medium uppercase tracking-wide'
            >
              Last Sent
            </Text>
            {logs.length === 0 ? (
              <Text as='p' size='sm' variant='muted'>
                Not sent yet. Click <span className='font-bold'>Send Invoice</span> above
                to send it.
              </Text>
            ) : (
              <div className='space-y-1'>
                {logs.slice(0, 3).map((log, i) => (
                  <Text
                    key={log.id}
                    size='sm'
                    variant={i === 0 ? undefined : 'muted'}
                    className={i === 0 ? 'font-semibold' : ''}
                  >
                    {format(new Date(log.sent_at), 'MMM d, yyyy · h:mm a')}
                  </Text>
                ))}
                {logs.length > 3 && (
                  <a
                    href='#send-history'
                    className='text-xs text-muted-foreground underline-offset-4
                      hover:underline'
                  >
                    See more
                  </a>
                )}
              </div>
            )}
          </div>
        </div>

        {(invoice.status === 'sent' || invoice.quote_id) && (
          <PaymentsPanel
            payments={payments}
            target={{ invoice_id: id }}
            dueLabel='Balance'
            amount={invoice.total}
            amountLabel='Invoice total'
            due={balance}
            paid={paid}
            reminders={
              invoice.due_date
                ? {
                    table: 'invoices',
                    id,
                    paused: invoice.reminders_paused,
                    count: invoice.reminder_count,
                  }
                : undefined
            }
            requestText={paymentRequestText({
              name: client.name,
              kind: 'balance',
              number: invoice.invoice_number,
              amount: balance,
              etransferEmail: etransferEmail(settings),
            })}
          />
        )}

        <LineItemsSummary {...invoice} />

        {/* Notes */}
        {invoice.notes && (
          <div className='rounded-md border p-4'>
            <Text
              as='p'
              size='xs'
              variant='muted'
              className='mb-2 font-medium uppercase tracking-wide'
            >
              Notes
            </Text>
            <Text as='p' size='sm' className='whitespace-pre-wrap'>
              {invoice.notes}
            </Text>
          </div>
        )}
        {/* Sent history */}
        <div id='send-history'>
          <Text as='h3' variant='hd-sm' className='mb-4'>
            Send History
          </Text>
          <SentHistory logs={logs} />
        </div>
      </div>
    </div>
  );
}
