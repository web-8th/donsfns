'use client';

import Fuse from 'fuse.js';
import { Check, ChevronsUpDown, PenLine } from 'lucide-react';
import { useMemo, useState } from 'react';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export const FENCE_TYPES = [
  'Chain link',
  'Barbed wire',
  'Corrugated roofing panels',
  'Page wire',
  'Deer fence',
  'Horse fence',
  'Picket fence',
  'Cedar panels',
  'Rail fencing',
];

/** Priced by the foot; every other listed type is priced by the metre */
export const PER_FOOT = ['Chain link', 'Rail fencing'];

/** Picked instead of a listed type: Don describes it in a text box */
export const OTHER = 'Other';

interface Props {
  value: string | null;
  /** typed: what was in the search box when Other was picked, to prefill the text box */
  onChange: (type: string, typed?: string) => void;
}

/** Searchable fence type list for the pricing helper, like the client/supplier pickers. */
export function FenceTypeCombobox({ value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const fuse = useMemo(() => new Fuse(FENCE_TYPES, { threshold: 0.4 }), []);
  const filtered = query ? fuse.search(query).map((r) => r.item) : FENCE_TYPES;

  const pick = (type: string, typed?: string) => {
    onChange(type, typed);
    setOpen(false);
    setQuery('');
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type='button'
          variant='outline'
          role='combobox'
          aria-expanded={open}
          aria-label='Fence type'
          className='h-8 w-full cursor-pointer justify-between font-normal'
        >
          <span className={cn('truncate', !value && 'text-muted-foreground')}>
            {value || 'Select fence type…'}
          </span>
          <ChevronsUpDown className='h-4 w-4 shrink-0 opacity-50' />
        </Button>
      </PopoverTrigger>
      <PopoverContent className='w-64 p-0' align='start'>
        <Command shouldFilter={false}>
          <CommandInput
            placeholder='Search fence types…'
            value={query}
            onValueChange={setQuery}
          />
          <CommandList>
            <CommandEmpty>No match. Pick Other to describe it.</CommandEmpty>
            <CommandGroup>
              {filtered.map((t) => (
                <CommandItem key={t} value={t} onSelect={() => pick(t)}>
                  <Check
                    className={cn(
                      'mr-2 h-4 w-4',
                      value === t ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  {t}
                </CommandItem>
              ))}
            </CommandGroup>
            {/* Always last, whatever the search: a type not on the list */}
            <CommandGroup forceMount>
              <CommandItem
                value='__other'
                forceMount
                onSelect={() => pick(OTHER, query.trim())}
              >
                <PenLine className='mr-2 h-4 w-4' />
                {query.trim() ? `Other: "${query.trim()}"` : 'Other (describe it)'}
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
