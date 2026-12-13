import { format } from 'date-fns';
import { Download, FileText } from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { after } from 'next/server';

import { LineItemsSummary } from '@/components/invoicing/LineItemsSummary';
import { QuoteResponse } from '@/components/quote/QuoteResponse';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui/button';
import { getPublicQuote } from '@/lib/invoicing/public-quote';
import { shareLabel } from '@/lib/invoicing/shared';
import { logActivity } from '@/lib/invoicing/server';
import { createAdminClient } from '@/utils/supabase/server-admin';

export const metadata: Metadata = {
  title: 'Your Quote',
  robots: { index: false, follow: false },
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className='rounded-md border p-4'>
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

export default async function PublicQuotePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const quote = await getPublicQuote(token);
  if (!quote) notFound();
  const s = quote.snapshot;

  if (!quote.viewed_at && quote.status === 'sent') {
    after(async () => {
      // shortcut: email link scanners can count as a view; fine for a heads-up
      const db = createAdminClient();
      const { data } = await db
        .from('quotes')
        .update({ viewed_at: new Date().toISOString() })
        .eq('id', quote.id)
        .is('viewed_at', null)
        .select('id');
      if (!data?.length) return;
      await logActivity(db, {
        job_id: quote.job_id,
        quote_id: quote.id,
        type: 'viewed',
        message: `${s.client.name} opened quote ${s.quote_number}`,
      });
    });
  }

  const contact = [s.business?.phone, s.business?.email].filter(Boolean).join(' · ');

  return (
    <div className='mx-auto max-w-4xl space-y-8 px-4 pb-16 pt-28 sm:px-6 lg:px-8'>
      <div className='flex flex-wrap items-start justify-between gap-4'>
        <div>
          <Text as='h1' variant='hd-lg'>
            Quote{' '}
            <Text as='span' variant='hd-lg' className='font-mono'>
              {s.quote_number}
            </Text>
          </Text>
          <Text variant='muted' size='sm' className='mt-1'>
            For {s.client.name} · Issued{' '}
            {format(new Date(s.issue_date + 'T00:00:00'), 'MMMM d, yyyy')}
            {quote.status === 'sent' &&
              ` · Valid until ${format(new Date(s.expires_at), 'MMMM d, yyyy')}`}
          </Text>
          {s.business?.gst_number && s.tax_rate > 0 && (
            <Text variant='muted' size='xs' className='mt-1'>
              GST #{s.business.gst_number}
            </Text>
          )}
        </div>
        {quote.pdfPath && (
          <Button variant='outline' asChild>
            <a href={`/api/quote/${token}/pdf`}>
              <Download />
              {quote.status === 'accepted' ? 'Signed PDF' : 'Download PDF'}
            </a>
          </Button>
        )}
      </div>

      <div className='space-y-4'>
        <LineItemsSummary {...s} subtotalLabel={shareLabel(s)} />
        <div className='flex justify-end'>
          <Text size='sm' variant='muted'>
            Deposit due on acceptance: <strong>${s.deposit_amount.toFixed(2)}</strong>
          </Text>
        </div>
      </div>

      {s.notes && (
        <Section title='Notes'>
          <Text as='p' size='sm' className='whitespace-pre-wrap'>
            {s.notes}
          </Text>
        </Section>
      )}

      {quote.sketches.length > 0 && (
        <Section title='Fence sketch'>
          <Text size='sm' variant='muted' className='mb-3'>
            Please check the fence line. Accepting this quote approves the sketch.
          </Text>
          <div className='grid gap-4 sm:grid-cols-2'>
            {quote.sketches.map((sk) =>
              sk.type.startsWith('image/') ? (
                <a key={sk.path} href={sk.url} target='_blank' rel='noreferrer'>
                  <div className='relative aspect-4/3 w-full'>
                    <Image
                      src={sk.url}
                      alt={`Fence sketch for quote ${s.quote_number}`}
                      fill
                      unoptimized
                      sizes='(min-width: 640px) 50vw, 100vw'
                      className='rounded object-contain'
                    />
                  </div>
                </a>
              ) : (
                <a
                  key={sk.path}
                  href={sk.url}
                  target='_blank'
                  rel='noreferrer'
                  className='flex aspect-4/3 flex-col items-center justify-center gap-2
                    rounded border'
                >
                  <FileText className='size-8 text-muted-foreground' />
                  <Text size='sm'>{sk.name}</Text>
                </a>
              )
            )}
          </div>
        </Section>
      )}

      <Section title='Terms'>
        <ol className='list-decimal space-y-1 pl-5'>
          {s.terms.items.map((t, i) => (
            <li key={i}>
              <Text as='span' size='sm'>
                {t}
              </Text>
            </li>
          ))}
        </ol>
      </Section>

      <QuoteResponse
        token={token}
        status={quote.status}
        canRespond={quote.canRespond}
        isExpired={quote.isExpired}
        isStale={quote.isStale}
        total={s.total}
        depositAmount={s.deposit_amount}
        depositDue={quote.depositDue}
        etransferEmail={quote.etransferEmail}
        quoteNumber={s.quote_number}
        hasSketch={quote.sketches.length > 0}
        signatureName={quote.signature_name}
        acceptedAt={quote.accepted_at}
      />

      <Text variant='muted' size='sm'>
        Questions? Contact Don{contact ? ` at ${contact}` : ''}.
      </Text>
    </div>
  );
}
