import { format } from 'date-fns';
import { ChevronLeft, FileText, Info, Pencil } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import type {
  Client,
  JobCostItem,
  Payment,
  Quote,
  QuoteEmailLog,
  Sketch,
} from '@/types/database';
import { PaymentsPanel } from '@/components/invoicing/PaymentsPanel';
import { SplitPanel } from '@/components/invoicing/SplitPanel';
import { isInvoiced, jobQuotes } from '@/lib/invoicing/split';
import { LineItemsSummary } from '@/components/invoicing/LineItemsSummary';
import {
  CancelQuoteButton,
  CopyQuoteLinkButton,
  DeleteDraftQuoteButton,
  MarkCompleteButton,
  SignedPdfLink,
} from '@/components/invoicing/QuoteAdminActions';
import { QuoteStatusBadge } from '@/components/invoicing/QuoteStatusBadge';
import { SendInvoiceButton } from '@/components/invoicing/SendInvoiceButton';
import { SentHistory } from '@/components/invoicing/SentHistory';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui/button';
import { computeIsStale } from '@/lib/invoicing/is-stale';
import { etransferEmail, getSettings, signSketches } from '@/lib/invoicing/server';
import {
  costPrice,
  money,
  owing,
  paymentRequestText,
  round2,
  shareLabel,
} from '@/lib/invoicing/shared';
import { createAdminClient } from '@/utils/supabase/server-admin';

const when = (iso: string) => format(new Date(iso), "MMM d, yyyy 'at' h:mm a");

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className='flex justify-between gap-4'>
      <Text as='span' size='sm' variant='muted'>
        {label}
      </Text>
      <Text as='span' size='sm' className='text-right'>
        {children}
      </Text>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className='space-y-1.5 rounded-md border p-4'>
      <Text
        as='p'
        size='xs'
        variant='muted'
        className='mb-2 font-medium uppercase tracking-wide'
      >
        {title}
      </Text>
      {children}
    </div>
  );
}

export default async function QuoteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const db = createAdminClient();
  const [{ data: raw }, { data: logData }, { data: payData }, settings] =
    await Promise.all([
      db
        .from('quotes')
        .select(
          '*, clients(*), invoices(id, invoice_number), jobs(status, sketches, job_cost_items(*))'
        )
        .eq('id', id)
        .single(),
      db
        .from('quote_email_log')
        .select('*')
        .eq('quote_id', id)
        .order('sent_at', { ascending: false }),
      db
        .from('payments')
        .select('*')
        .eq('quote_id', id)
        .eq('status', 'received')
        .order('received_at'),
      getSettings(db),
    ]);
  if (!raw) notFound();

  const quote = raw as unknown as Quote & {
    clients: Client;
    // Unique FK: PostgREST embeds it as one object (or null), older versions as an array
    invoices:
      | { id: string; invoice_number: string }
      | { id: string; invoice_number: string }[]
      | null;
    jobs: { status: string; sketches: Sketch[]; job_cost_items: JobCostItem[] };
  };
  const client = quote.clients;
  const logs = (logData ?? []) as unknown as QuoteEmailLog[];
  const latest = logs[0] ?? null;
  const locked = quote.status === 'accepted' || quote.status === 'cancelled';
  const isStale =
    !locked &&
    computeIsStale({ ...quote, sketches: quote.jobs.sketches }, latest?.snapshot ?? null);
  const sketches = await signSketches(db, quote.jobs.sketches ?? []);
  const costs = quote.jobs.job_cost_items ?? [];
  const materialCost = round2(costs.reduce((s, c) => s + Number(c.cost), 0));
  const payments = (payData ?? []) as Payment[];
  const paid = round2(payments.reduce((t, p) => t + Number(p.amount), 0));
  const invoice = [quote.invoices ?? []].flat()[0] ?? null;
  const deposit = quote.accepted_snapshot?.deposit_amount ?? 0;
  const depositDue = owing(deposit, paid);

  // Shared fence: every party on this job, and clients Don can add
  const [parties, { data: clientData }] = await Promise.all([
    jobQuotes(db, quote.job_id),
    db.from('clients').select('*').order('name'),
  ]);
  const { data: partyClients } = await db
    .from('clients')
    .select('id, name')
    .in(
      'id',
      parties.map((p) => p.client_id)
    );
  const nameOf = new Map((partyClients ?? []).map((c) => [c.id, c.name]));
  const jobSubtotal = round2(
    quote.line_items.reduce((t, li) => t + Number(li.amount), 0)
  );
  const shown = quote.accepted_snapshot ?? {
    ...quote,
    share_rate: Number(quote.share_rate),
    job_subtotal: jobSubtotal,
  };

  return (
    <div className='space-y-4'>
      <Button variant='outline' size='sm' asChild className='mb-2 w-full lg:w-auto'>
        <Link href='/invoicing/quotes'>
          <ChevronLeft />
          Back to Quotes
        </Link>
      </Button>

      {isStale && latest && (
        <div
          className='mx-auto flex max-w-4xl items-start gap-2 rounded-md border
            border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900
            dark:border-amber-800/50 dark:bg-amber-950/30 dark:text-amber-200'
        >
          <Info className='mt-0.5 h-4 w-4 shrink-0' />
          <Text as='span' size='sm'>
            This quote changed after it was sent on{' '}
            <strong>{when(latest.sent_at)}</strong>. The client can&apos;t accept it until
            you resend it.
          </Text>
        </div>
      )}

      <div className='mx-auto max-w-4xl space-y-8'>
        <div className='flex flex-wrap items-start justify-between gap-4'>
          <div>
            <div className='flex items-center gap-3'>
              <Text as='h2' variant='hd-lg' className='font-mono'>
                {quote.quote_number}
              </Text>
              <QuoteStatusBadge status={quote.status} />
            </div>
            <Text variant='muted' size='sm' className='mt-1'>
              Issued {format(new Date(quote.issue_date + 'T00:00:00'), 'MMMM d, yyyy')} ·
              Job {quote.jobs.status.replace('_', ' ')}
            </Text>
          </div>
          <div className='flex flex-wrap gap-2'>
            {['sent', 'changes_requested'].includes(quote.status) ||
            (quote.status === 'accepted' && !invoice) ? (
              <CancelQuoteButton quoteId={id} number={quote.quote_number} paid={paid} />
            ) : null}
            {quote.status === 'accepted' && !invoice && (
              <MarkCompleteButton quoteId={id} />
            )}
            {invoice && (
              <Button variant='outline' asChild>
                <Link href={`/invoicing/invoices/${invoice.id}`}>
                  <FileText />
                  Invoice {invoice.invoice_number}
                </Link>
              </Button>
            )}
            {quote.status === 'draft' && (
              <DeleteDraftQuoteButton quoteId={id} number={quote.quote_number} />
            )}
            {quote.status !== 'draft' && <CopyQuoteLinkButton token={quote.token} />}
            {!locked && (
              <>
                <Button variant='outline' asChild>
                  <Link href={`/invoicing/quotes/${id}/edit`}>
                    <Pencil />
                    Edit
                  </Link>
                </Button>
                <SendInvoiceButton
                  kind='quote'
                  invoiceId={id}
                  recipientEmail={client.email}
                  invoiceNumber={quote.quote_number}
                  status={quote.status}
                />
              </>
            )}
          </div>
        </div>

        <div className='grid gap-6 sm:grid-cols-2'>
          <Panel title='Quote For'>
            <Text as='p' size='sm' className='font-semibold'>
              {client.name}
              {client.gst_exempt && ' (GST exempt)'}
            </Text>
            {[client.address, client.email, client.phone].filter(Boolean).map((v) => (
              <Text key={v} as='p' size='sm' variant='muted'>
                {v}
              </Text>
            ))}
          </Panel>
          <Panel title='Activity'>
            <Row label='Sent'>
              {latest ? `${when(latest.sent_at)} (${logs.length}×)` : 'Not sent yet'}
            </Row>
            {quote.expires_at && !locked && (
              <Row label='Expires'>{when(quote.expires_at)}</Row>
            )}
            {quote.viewed_at && <Row label='First viewed'>{when(quote.viewed_at)}</Row>}
            {quote.accepted_at && (
              <Row label='Accepted'>
                {when(quote.accepted_at)} by {quote.signature_name}
              </Row>
            )}
            {quote.status === 'cancelled' && quote.cancelled_at && (
              <>
                <Row label='Cancelled'>{when(quote.cancelled_at)}</Row>
                {paid > 0 && (
                  <Row label='Refund owed'>
                    {money(owing(paid, quote.cancel_fee))} (fee {money(quote.cancel_fee)})
                  </Row>
                )}
              </>
            )}
            {quote.signed_pdf_path && (
              <Row label='Signed copy'>
                <SignedPdfLink quoteId={id} path={quote.signed_pdf_path} />
              </Row>
            )}
            {quote.status === 'declined' && quote.declined_at && (
              <>
                <Row label='Declined'>{when(quote.declined_at)}</Row>
                <Row label='Reason'>{quote.decline_reason}</Row>
                {quote.decline_note && <Row label='Note'>{quote.decline_note}</Row>}
              </>
            )}
          </Panel>
        </div>

        {quote.status === 'changes_requested' && quote.change_request_note && (
          <div
            className='rounded-md border border-amber-200 bg-amber-50 px-4 py-3
              dark:border-amber-800/50 dark:bg-amber-950/30'
          >
            <Text as='p' size='sm' className='font-medium'>
              {client.name} asked for changes
              {quote.change_requested_at && ` on ${when(quote.change_requested_at)}`}
            </Text>
            <Text as='p' size='sm' className='mt-1 whitespace-pre-wrap'>
              {quote.change_request_note}
            </Text>
            <Text as='p' size='xs' variant='muted' className='mt-2'>
              Edit the quote and resend it. The customer can accept the new version.
            </Text>
          </div>
        )}

        {quote.status === 'accepted' && !invoice && (
          <PaymentsPanel
            payments={payments}
            target={{ quote_id: id }}
            dueLabel='Deposit'
            due={depositDue}
            paid={paid}
            reminders={{
              table: 'quotes',
              id,
              paused: quote.reminders_paused,
              count: quote.reminder_count,
            }}
            requestText={paymentRequestText({
              name: client.name,
              kind: 'deposit',
              number: quote.quote_number,
              amount: depositDue,
              etransferEmail: etransferEmail(settings),
            })}
          />
        )}

        <div className='space-y-4'>
          <LineItemsSummary {...shown} subtotalLabel={shareLabel(shown)} />
        </div>

        {quote.notes && (
          <Panel title='Notes'>
            <Text as='p' size='sm' className='whitespace-pre-wrap'>
              {quote.notes}
            </Text>
          </Panel>
        )}

        {sketches.length > 0 && (
          <Panel title='Fence sketch'>
            <div className='grid grid-cols-2 gap-3 sm:grid-cols-3'>
              {sketches.map((s) =>
                s.type.startsWith('image/') ? (
                  <a key={s.path} href={s.url} target='_blank' rel='noreferrer'>
                    <div className='relative h-40 w-full'>
                      <Image
                        src={s.url}
                        alt={`Fence sketch ${s.name}`}
                        fill
                        unoptimized
                        sizes='300px'
                        className='rounded object-cover'
                      />
                    </div>
                  </a>
                ) : (
                  <a
                    key={s.path}
                    href={s.url}
                    target='_blank'
                    rel='noreferrer'
                    className='flex h-40 flex-col items-center justify-center gap-2
                      rounded border'
                  >
                    <FileText className='size-8 text-muted-foreground' />
                    <Text size='xs'>{s.name}</Text>
                  </a>
                )
              )}
            </div>
          </Panel>
        )}

        {quote.status !== 'cancelled' && (
          <SplitPanel
            quoteId={id}
            parties={parties.map((p) => ({
              quote_id: p.id,
              quote_number: p.quote_number,
              status: p.status,
              client_id: p.client_id,
              client_name: nameOf.get(p.client_id) ?? '',
              share_rate: Number(p.share_rate),
            }))}
            clients={(clientData ?? []) as Client[]}
            jobSubtotal={jobSubtotal}
            locked={parties.some(isInvoiced)}
          />
        )}

        {costs.length > 0 && (
          <Panel title='Cost sheet (private)'>
            {costs.map((c, i) => (
              <Row
                key={i}
                label={`${c.description}${c.supplier ? ` · ${c.supplier}` : ''}`}
              >
                {money(c.cost)} → {money(costPrice(c))}
              </Row>
            ))}
            <div className='border-t pt-1.5'>
              <Row label='Materials cost'>{money(materialCost)}</Row>
              <Row label='Job subtotal'>{money(jobSubtotal)}</Row>
              <Row label='Over materials cost'>
                {money(round2(jobSubtotal - materialCost))}
              </Row>
            </div>
          </Panel>
        )}

        <div>
          <Text as='h3' variant='hd-sm' className='mb-4'>
            Send History
          </Text>
          <SentHistory logs={logs} kind='quote' />
        </div>
      </div>
    </div>
  );
}
