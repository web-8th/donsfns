import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import type { Client, JobCostItem, Quote, Sketch, Supplier } from '@/types/database';
import { InvoiceForm } from '@/components/invoicing/InvoiceForm';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui/button';
import { signSketches } from '@/lib/invoicing/server';
import { createAdminClient } from '@/utils/supabase/server-admin';

export default async function EditQuotePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const db = createAdminClient();
  const { data: raw } = await db
    .from('quotes')
    .select('*, jobs(sketches, job_cost_items(*))')
    .eq('id', id)
    .single();
  if (!raw) notFound();
  const quote = raw as unknown as Quote & {
    jobs: { sketches: Sketch[]; job_cost_items: (JobCostItem & { position: number })[] };
  };
  if (quote.status === 'accepted' || quote.status === 'cancelled') {
    redirect(`/invoicing/quotes/${id}`);
  }

  const [{ data: clients }, { data: suppliers }] = await Promise.all([
    db.from('clients').select('*').order('name'),
    db.from('suppliers').select('*').order('name'),
  ]);
  const { count: parties } = await db
    .from('quotes')
    .select('id', { count: 'exact', head: true })
    .eq('job_id', quote.job_id)
    .neq('status', 'cancelled');
  const sketches = quote.jobs.sketches ?? [];
  const previews = Object.fromEntries(
    (await signSketches(db, sketches)).map((s) => [s.path, s.url])
  );
  const costItems = [...quote.jobs.job_cost_items].sort(
    (a, b) => a.position - b.position
  );

  return (
    <>
      <Button variant='outline' size='sm' asChild className='mb-2 w-full lg:w-auto'>
        <Link href={`/invoicing/quotes/${id}`}>
          <ChevronLeft />
          Back to Quote
        </Link>
      </Button>
      <div className='mx-auto max-w-5xl'>
        <Text variant='hd-md' className='mb-6'>
          Edit{' '}
          <Text as='span' variant='hd-md' className='font-mono'>
            {quote.quote_number}
          </Text>
        </Text>
        {(parties ?? 0) > 1 && (
          <Text size='sm' className='mb-4 rounded-md border px-4 py-3'>
            Shared fence: line items and notes apply to all {parties} parties, and each
            pays their share. A party who already accepted must re-sign after you resend.
          </Text>
        )}
        <InvoiceForm
          clients={(clients ?? []) as Client[]}
          invoice={quote}
          kind='quote'
          sketches={sketches}
          sketchPreviews={previews}
          costItems={costItems}
          suppliers={(suppliers ?? []) as Supplier[]}
        />
      </div>
    </>
  );
}
