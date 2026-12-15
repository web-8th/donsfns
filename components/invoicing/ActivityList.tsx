'use client';

import type { ReactNode } from 'react';
import { format } from 'date-fns';

import { useListSearch } from '@/components/invoicing/ListSearch';
import { Text } from '@/components/Text';

export interface ActivityListItem {
  id: string;
  /** The rendered row */
  node: ReactNode;
  number: string | null;
  client: { id: string; name: string } | null;
  created_at: string;
  type: string;
}

/** Activity rows with the same search bar as the quotes and invoices lists. */
export function ActivityList({
  items,
  types,
}: {
  items: ActivityListItem[];
  types: { value: string; label: string }[];
}) {
  const { bar, filtered, hasSearch } = useListSearch(items, {
    number: {
      label: 'Quote / Invoice #',
      placeholder: 'Q-2026-001 or INV-2026-001',
      get: (a) => a.number,
    },
    client: (a) => a.client,
    // Local day, so "today" matches what Don sees on his clock
    date: (a) => format(new Date(a.created_at), 'yyyy-MM-dd'),
    status: { label: 'Type', get: (a) => a.type, options: types },
  });

  return (
    <div className='space-y-3'>
      {bar}
      {hasSearch && (
        <Text size='sm' variant='muted'>
          {filtered.length} of {items.length}
        </Text>
      )}
      {filtered.length === 0 ? (
        <Text size='sm' variant='muted'>
          No activity matches your search.
        </Text>
      ) : (
        <ul className='divide-y overflow-hidden rounded-lg border bg-background'>
          {filtered.map((a) => (
            <li key={a.id}>{a.node}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
