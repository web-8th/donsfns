'use client';

import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { CalendarIcon, Search, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

type Mode = 'number' | 'client' | 'date' | 'status';

interface Option {
  value: string;
  label: string;
}

/** What each row exposes to the search bar. Leave a field out to hide that mode. */
export interface ListSearchConfig<T> {
  number?: {
    label: string;
    get: (row: T) => string | null | undefined;
    /** e.g. 'INV-': shows year and number boxes. Without it, one free-text box. */
    prefix?: string;
    placeholder?: string;
  };
  client?: (row: T) => { id: string; name: string } | null | undefined;
  /** The row's date as yyyy-MM-dd */
  date?: (row: T) => string | null | undefined;
  status?: {
    label: string;
    get: (row: T) => string;
    options: Option[];
  };
}

/**
 * The search bar shared by the invoices, quotes and activity lists: pick what to search
 * by (number, client, date, status), then filter the rows on the client.
 */
export function useListSearch<T>(rows: T[], config: ListSearchConfig<T>) {
  const modes = (['number', 'client', 'date', 'status'] as const).filter(
    (m) => config[m]
  );
  const [mode, setMode] = useState<Mode>(modes[0]);
  const [year, setYear] = useState('');
  const [num, setNum] = useState('');
  const [text, setText] = useState('');
  const [clientId, setClientId] = useState('');
  const [date, setDate] = useState<Date | undefined>();
  const [status, setStatus] = useState('');
  const [dateOpen, setDateOpen] = useState(false);

  function clear() {
    setYear('');
    setNum('');
    setText('');
    setClientId('');
    setDate(undefined);
    setStatus('');
  }

  const clients = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of rows) {
      const c = config.client?.(r);
      if (c && !seen.has(c.id)) seen.set(c.id, c.name);
    }
    return [...seen]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  const hasSearch = !!(year || num || text.trim() || clientId || date || status);

  const filtered = useMemo(() => {
    switch (mode) {
      case 'number': {
        const n = config.number!;
        const q = n.prefix
          ? [year, num].filter(Boolean).join('-')
          : text.trim().toLowerCase();
        if (!q) return rows;
        return rows.filter((r) => (n.get(r) ?? '').toLowerCase().includes(q));
      }
      case 'client':
        return clientId ? rows.filter((r) => config.client!(r)?.id === clientId) : rows;
      case 'date': {
        if (!date) return rows;
        const d = format(date, 'yyyy-MM-dd');
        return rows.filter((r) => config.date!(r) === d);
      }
      case 'status':
        return status ? rows.filter((r) => config.status!.get(r) === status) : rows;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, mode, year, num, text, clientId, date, status]);

  const labels: Record<Mode, string> = {
    number: config.number?.label ?? '',
    client: 'Client',
    date: 'Date',
    status: config.status?.label ?? 'Status',
  };

  const bar = (
    <div
      className='flex items-center gap-2 rounded-lg border bg-background px-3 py-2
        shadow-sm'
    >
      <Search className='h-4 w-4 shrink-0 text-muted-foreground' />

      <Select
        value={mode}
        onValueChange={(v) => {
          setMode(v as Mode);
          clear();
        }}
      >
        <SelectTrigger
          className='h-auto w-auto min-w-24 border-0 p-0 text-sm font-medium shadow-none
            focus:ring-0 focus-visible:ring-0'
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {modes.map((m) => (
            <SelectItem key={m} value={m}>
              {labels[m]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <div className='h-4 w-px shrink-0 bg-border' />

      {mode === 'number' && config.number?.prefix && (
        <div className='flex flex-1 items-center'>
          <span className='select-none font-mono text-sm text-muted-foreground'>
            {config.number.prefix}
          </span>
          <input
            className='w-14 bg-transparent font-mono text-sm outline-none
              placeholder:text-muted-foreground/50'
            placeholder={String(new Date().getFullYear())}
            inputMode='numeric'
            maxLength={4}
            value={year}
            onChange={(e) => setYear(e.target.value.replace(/\D/g, ''))}
          />
          <span className='select-none font-mono text-sm text-muted-foreground'>-</span>
          <input
            className='w-12 bg-transparent font-mono text-sm outline-none
              placeholder:text-muted-foreground/50'
            placeholder='001'
            inputMode='numeric'
            maxLength={4}
            value={num}
            onChange={(e) => setNum(e.target.value.replace(/\D/g, ''))}
          />
        </div>
      )}

      {mode === 'number' && config.number && !config.number.prefix && (
        <input
          className='min-w-0 flex-1 bg-transparent font-mono text-sm outline-none
            placeholder:text-muted-foreground/50'
          placeholder={config.number.placeholder}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      )}

      {mode === 'client' && (
        <Select value={clientId} onValueChange={setClientId}>
          <SelectTrigger
            className='h-auto flex-1 border-0 p-0 text-sm shadow-none focus:ring-0
              focus-visible:ring-0'
          >
            <SelectValue placeholder='Select a client…' />
          </SelectTrigger>
          <SelectContent>
            {clients.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {mode === 'date' && (
        <Popover open={dateOpen} onOpenChange={setDateOpen}>
          <PopoverTrigger asChild>
            <button
              className='flex flex-1 items-center gap-2 text-left text-sm outline-none'
            >
              <CalendarIcon className='h-4 w-4 shrink-0 text-muted-foreground' />
              {date ? (
                <span>{format(date, 'MMM d, yyyy')}</span>
              ) : (
                <span className='text-muted-foreground'>Pick a date…</span>
              )}
            </button>
          </PopoverTrigger>
          <PopoverContent className='w-auto p-0' align='start'>
            <Calendar
              mode='single'
              selected={date}
              onSelect={(d) => {
                setDate(d);
                setDateOpen(false);
              }}
              captionLayout='dropdown'
            />
          </PopoverContent>
        </Popover>
      )}

      {mode === 'status' && config.status && (
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger
            className='h-auto flex-1 border-0 p-0 text-sm shadow-none focus:ring-0
              focus-visible:ring-0'
          >
            <SelectValue placeholder={`Select a ${labels.status.toLowerCase()}…`} />
          </SelectTrigger>
          <SelectContent>
            {config.status.options.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {hasSearch && (
        <Button
          variant='ghost'
          size='icon'
          className='ml-auto h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground'
          aria-label='Clear search'
          onClick={clear}
        >
          <X className='h-3.5 w-3.5' />
        </Button>
      )}
    </div>
  );

  return { bar, filtered, hasSearch };
}
