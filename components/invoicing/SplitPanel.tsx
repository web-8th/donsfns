'use client';

import { useState, useTransition } from 'react';
import { Plus, Users, X } from 'lucide-react';
import { useRouter } from 'next/navigation';

import type { Client, Quote } from '@/types/database';
import { PanelLink } from '@/components/invoicing/PanelNav';
import { QuoteStatusBadge } from '@/components/invoicing/QuoteStatusBadge';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { useToast } from '@/hooks/use-toast';
import { money, pct, round2 } from '@/lib/invoicing/shared';

import { ClientCombobox } from './ClientCombobox';

export interface Party {
  quote_id: string;
  quote_number: string;
  status: Quote['status'];
  client_id: string;
  client_name: string;
  share_rate: number;
}

type Row = { quote_id?: string; client_id: string; value: string };

/**
 * Shared fences: who pays what share of the job. Each party gets their own quote, link,
 * signature, deposit, reminders and invoice.
 */
export function SplitPanel({
  quoteId,
  parties,
  clients,
  jobSubtotal,
  locked,
}: {
  quoteId: string;
  parties: Party[];
  clients: Client[];
  /** Pre-tax job total the shares split */
  jobSubtotal: number;
  /** True once a party is invoiced: the split is final */
  locked: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [mode, setMode] = useState<'pct' | 'amount'>('pct');
  const [editing, setEditing] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);

  const split = parties.length > 1;
  const accepted = parties.filter((p) => p.status === 'accepted').length;
  const declined = parties.some((p) => p.status === 'declined');

  const toValue = (rate: number) =>
    mode === 'pct' ? String(round2(rate * 100)) : round2(rate * jobSubtotal).toFixed(2);
  const toRate = (v: string) =>
    mode === 'pct' ? Number(v) / 100 : jobSubtotal ? Number(v) / jobSubtotal : 0;

  function start(extra?: Row) {
    setRows([
      ...parties.map((p) => ({
        quote_id: p.quote_id,
        client_id: p.client_id,
        // A first split starts as an even 50/50 with the new neighbour
        value: extra && parties.length === 1 ? extra.value : toValue(p.share_rate),
      })),
      ...(extra ? [extra] : []),
    ]);
    setEditing(true);
  }

  function save(payload: { quote_id?: string; client_id: string; rate: number }[]) {
    startTransition(async () => {
      const res = await fetch(`/api/invoicing/quotes/${quoteId}/shares`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ parties: payload }),
      });
      const { error } = await res.json().catch(() => ({ error: null }));
      if (!res.ok) {
        toast.error(error ?? 'Something went wrong. Please try again or refresh.');
        return;
      }
      toast.success('Split saved. Resend the quotes that changed.');
      setEditing(false);
      router.refresh();
    });
  }

  const rates = rows.map((r) => toRate(r.value));
  const sum = rates.reduce((t, r) => t + r, 0);
  // Cents can't always split evenly: within half a cent counts as 100%
  const balanced =
    Math.abs(sum * jobSubtotal - jobSubtotal) < 0.005 || Math.abs(sum - 1) < 1e-6;
  const valid =
    rows.length > 0 && rows.every((r, i) => r.client_id && rates[i] > 0) && balanced;

  return (
    <div className='space-y-3 rounded-md border p-4'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <Text variant='hd-sm'>Share fence cost</Text>
          {split && (
            <Text as='p' size='sm' className='mt-1'>
              Split between {parties.length} clients · {accepted} of {parties.length}{' '}
              accepted
            </Text>
          )}
        </div>
        {!locked && !editing && (
          <Button
            variant='outline'
            size='sm'
            onClick={() =>
              split ? start() : start({ client_id: '', value: toValue(0.5) })
            }
          >
            <Users />
            {split ? 'Edit Split' : 'Split With Neighbour'}
          </Button>
        )}
      </div>

      {split && !editing && (
        <ul className='divide-y rounded-md border'>
          {parties.map((p) => (
            <li
              key={p.quote_id}
              className='flex flex-wrap items-center justify-between gap-3 px-3 py-2'
            >
              <div className='flex items-center gap-3'>
                <PanelLink
                  href={`/invoicing/quotes/${p.quote_id}`}
                  className='font-mono text-sm underline-offset-4 hover:underline'
                >
                  {p.quote_number}
                </PanelLink>
                <Text as='span' size='sm'>
                  {p.client_name}
                </Text>
                <QuoteStatusBadge status={p.status} />
              </div>
              <div className='flex items-center gap-2'>
                <Text as='span' size='sm'>
                  {pct(p.share_rate)} · {money(round2(p.share_rate * jobSubtotal))}
                </Text>
                {/* One party declined: the other can take on the whole job */}
                {!locked && declined && p.status !== 'declined' && (
                  <Button
                    variant='outline'
                    size='sm'
                    disabled={isPending}
                    onClick={() =>
                      save([{ quote_id: p.quote_id, client_id: p.client_id, rate: 1 }])
                    }
                  >
                    Take Full Amount
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <div className='space-y-3'>
          <div className='flex items-center justify-between gap-3'>
            <Text size='sm' variant='muted'>
              Job subtotal{' '}
              <span className='font-semibold'>${jobSubtotal.toFixed(2)}</span> before GST.
            </Text>
            <Select
              value={mode}
              onValueChange={(v) => {
                const next = v as 'pct' | 'amount';
                // Keep each share, shown in the new unit
                setRows(
                  rows.map((r) => {
                    if (r.value === '') return r;
                    const rate = toRate(r.value);
                    return {
                      ...r,
                      value:
                        next === 'pct'
                          ? String(round2(rate * 100))
                          : round2(rate * jobSubtotal).toFixed(2),
                    };
                  })
                );
                setMode(next);
              }}
            >
              <SelectTrigger className='w-32' aria-label='Share as'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='pct'>Percent</SelectItem>
                <SelectItem value='amount'>Dollars</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {rows.map((r, i) => (
            <div key={r.quote_id ?? `new-${i}`} className='flex items-center gap-2'>
              <div className='flex-1'>
                {r.quote_id ? (
                  <Text size='sm'>
                    {parties.find((p) => p.quote_id === r.quote_id)?.client_name}
                  </Text>
                ) : (
                  <ClientCombobox
                    clients={clients}
                    value={r.client_id}
                    onChange={(id) =>
                      setRows(rows.map((x, j) => (j === i ? { ...x, client_id: id } : x)))
                    }
                  />
                )}
              </div>
              <Input
                className='w-32'
                type='number'
                inputMode='decimal'
                step={mode === 'pct' ? '1' : '0.01'}
                min='0'
                aria-label={mode === 'pct' ? 'Share percent' : 'Share amount'}
                value={r.value}
                onChange={(e) =>
                  setRows(
                    rows.map((x, j) => (j === i ? { ...x, value: e.target.value } : x))
                  )
                }
              />
              <Text as='span' size='sm' variant='muted' className='w-4'>
                {mode === 'pct' ? '%' : '$'}
              </Text>
              <Button
                variant='ghost'
                size='icon'
                className='text-destructive hover:bg-destructive/10
                  hover:text-destructive'
                aria-label='Remove party'
                disabled={rows.length === 1}
                onClick={() => setRows(rows.filter((_, j) => j !== i))}
              >
                <X />
              </Button>
            </div>
          ))}
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <Button
              variant='outline'
              size='sm'
              onClick={() => setRows([...rows, { client_id: '', value: '' }])}
            >
              <Plus />
              Add Party
            </Button>
            <Text size='sm' className={balanced ? '' : 'text-destructive'}>
              Total{' '}
              {mode === 'pct'
                ? `${round2(sum * 100)}%`
                : money(round2(sum * jobSubtotal))}
              {!balanced && ` (must be ${mode === 'pct' ? '100%' : money(jobSubtotal)})`}
            </Text>
          </div>
          <div className='flex gap-2'>
            <Button
              disabled={isPending || !valid}
              onClick={() => {
                // Snap the last party to the remainder so rates add to exactly 100%
                const fixed = rates.map((r, i) =>
                  i === rates.length - 1
                    ? 1 - rates.slice(0, -1).reduce((t, x) => t + x, 0)
                    : r
                );
                save(
                  rows.map((r, i) => ({
                    quote_id: r.quote_id,
                    client_id: r.client_id,
                    rate: fixed[i],
                  }))
                );
              }}
            >
              {isPending && <Spinner />}
              Save Split
            </Button>
            <Button variant='outline' onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
