import { formatDistanceToNow } from 'date-fns';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronRight,
  Clock,
  Eye,
  MessageSquare,
  Signature,
  Users,
  XCircle,
  type LucideIcon,
} from 'lucide-react';

import type { Activity } from '@/types/database';
import { ActivityLink } from '@/components/invoicing/ActivityLink';
import { ActivityList } from '@/components/invoicing/ActivityList';
import { MarkActivityReadButton } from '@/components/invoicing/MarkActivityReadButton';
import { Text } from '@/components/Text';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { money } from '@/lib/invoicing/shared';
import { cn } from '@/lib/utils';
import { requireUser } from '@/utils/supabase/require-user';
import { createAdminClient } from '@/utils/supabase/server-admin';

type Doc = { total: number; clients: { id: string; name: string } | null };
type Row = Activity & {
  quotes: (Doc & { quote_number: string; signature_name: string | null }) | null;
  invoices: (Doc & { invoice_number: string }) | null;
};

// Title and icon per activity type; unknown types fall back to the stored message.
const KINDS: Record<string, { title: string; icon: LucideIcon; tone: string }> = {
  viewed: { title: 'Quote opened', icon: Eye, tone: 'text-sky-500' },
  accepted: { title: 'Quote accepted', icon: CheckCircle2, tone: 'text-green-500' },
  declined: { title: 'Quote declined', icon: XCircle, tone: 'text-destructive' },
  changes_requested: {
    title: 'Changes requested',
    icon: MessageSquare,
    tone: 'text-amber-600',
  },
  cancelled: { title: 'Quote cancelled', icon: Ban, tone: 'text-muted-foreground' },
  deposit_overdue: { title: 'Deposit overdue', icon: Clock, tone: 'text-amber-600' },
  invoice_overdue: { title: 'Invoice past due', icon: Clock, tone: 'text-amber-600' },
  split_updated: { title: 'Split updated', icon: Users, tone: 'text-muted-foreground' },
  acceptance_voided: {
    title: 'Needs a new signature',
    icon: AlertTriangle,
    tone: 'text-amber-600',
  },
};

/**
 * The part of the stored message that isn't already shown as the title or the
 * client/number line: the signature, the client's reason or note, a refund.
 */
function detail(a: Row): string | null {
  switch (a.type) {
    case 'viewed':
      return null;
    case 'accepted':
      return a.quotes?.signature_name ? `Signed by ${a.quotes.signature_name}` : null;
    case 'declined':
    case 'changes_requested':
    case 'split_updated': {
      const i = a.message.indexOf(': ');
      return i >= 0 ? a.message.slice(i + 2) : null;
    }
    case 'cancelled': {
      const m = a.message.match(/Refund owed: \$[\d.,]+/);
      return m ? m[0] : null;
    }
    case 'deposit_overdue':
      return 'Not received after 3 days. Reminders started.';
    case 'invoice_overdue':
      return 'Reminders started.';
    case 'acceptance_voided':
      return 'Changed after it was accepted. Resend it for a new signature.';
    default:
      return a.message;
  }
}

export default async function ActivityPage() {
  await requireUser();
  const { data } = await createAdminClient()
    .from('activity')
    .select(
      `*, quotes(quote_number, total, signature_name, clients(id, name)),
       invoices(invoice_number, total, clients(id, name))`
    )
    .order('created_at', { ascending: false })
    .limit(100);
  const items = (data ?? []) as unknown as Row[];
  const unread = items.some((a) => !a.read_at);

  return (
    <Card className='mx-auto max-w-3xl bg-muted/40 py-5'>
      <CardContent className='space-y-4 px-5'>
        <div className='flex items-center justify-between gap-3'>
          <Text variant='muted' size='sm'>
            What customers did with your quotes and invoices.
          </Text>
          {unread && <MarkActivityReadButton />}
        </div>
        {items.length === 0 ? (
          <Text size='sm' variant='muted'>
            Nothing yet. Views, acceptances, declines and change requests show up here.
          </Text>
        ) : (
          <ActivityList
            types={Object.entries(KINDS).map(([value, k]) => ({ value, label: k.title }))}
            items={items.map((a) => {
              const kind = KINDS[a.type];
              const Icon = kind?.icon ?? MessageSquare;
              const doc = a.quotes ?? a.invoices;
              const number = a.quotes?.quote_number ?? a.invoices?.invoice_number;
              const more = detail(a);
              return {
                id: a.id,
                number: number ?? null,
                client: doc?.clients ?? null,
                created_at: a.created_at,
                type: a.type,
                node: (
                  <ActivityLink
                    id={a.id}
                    href={
                      a.quote_id
                        ? `/invoicing/quotes/${a.quote_id}`
                        : `/invoicing/invoices/${a.invoice_id}`
                    }
                    unread={!a.read_at}
                    className={cn(
                      'group flex gap-4 px-5 py-4 transition-colors hover:bg-muted/50',
                      !a.read_at && 'bg-muted/30'
                    )}
                  >
                    <Icon
                      className={cn('mt-0.5 size-5 shrink-0', kind?.tone)}
                      aria-hidden
                    />
                    <div className='min-w-0 flex-1 space-y-1'>
                      <Text as='p' className='font-semibold leading-snug'>
                        {kind?.title ?? a.message}
                        {!a.read_at && (
                          <span
                            className='ml-2 inline-block size-2 rounded-full bg-primary
                              align-middle'
                            aria-label='Unread'
                          />
                        )}
                      </Text>
                      {/* Client, number and total as separate pieces, no separator dots */}
                      {doc && (
                        <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
                          {doc.clients?.name && (
                            <Text as='span' size='sm' className='font-semibold'>
                              {doc.clients.name}
                            </Text>
                          )}
                          {number && (
                            <Badge variant='outline' className='font-mono'>
                              {number}
                            </Badge>
                          )}
                          <Text
                            as='span'
                            size='sm'
                            variant='muted'
                            className='tabular-nums'
                          >
                            {money(doc.total)}
                          </Text>
                        </div>
                      )}
                      {kind && more && (
                        <Text
                          as='p'
                          size='sm'
                          className='flex items-center gap-1.5 font-medium'
                        >
                          {a.type === 'accepted' && (
                            <Signature
                              className='size-4 shrink-0 text-muted-foreground'
                              aria-hidden
                            />
                          )}
                          {more}
                        </Text>
                      )}
                    </div>
                    <div className='flex shrink-0 items-start gap-2'>
                      <Text as='span' size='sm' variant='muted'>
                        {formatDistanceToNow(new Date(a.created_at), { addSuffix: true })}
                      </Text>
                      <ChevronRight
                        className='mt-0.5 size-4 text-muted-foreground
                          transition-transform group-hover:translate-x-0.5'
                        aria-hidden
                      />
                    </div>
                  </ActivityLink>
                ),
              };
            })}
          />
        )}
      </CardContent>
    </Card>
  );
}
