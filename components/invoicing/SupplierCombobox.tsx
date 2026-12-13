'use client';

import Fuse from 'fuse.js';
import { Check, ChevronsUpDown } from 'lucide-react';
import { useMemo, useState } from 'react';

import type { Supplier } from '@/types/database';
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

interface Props {
  suppliers: Supplier[];
  // The supplier's name, as stored on the cost item
  value: string | null;
  onChange: (name: string | null) => void;
}

/** Picks a supplier from the Suppliers list for a cost sheet row. */
export function SupplierCombobox({ suppliers, value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const fuse = useMemo(
    () => new Fuse(suppliers, { keys: ['name'], threshold: 0.4 }),
    [suppliers]
  );
  const filtered = useMemo(
    () => (query ? fuse.search(query).map((r) => r.item) : suppliers),
    [query, fuse, suppliers]
  );

  const pick = (name: string | null) => {
    onChange(name);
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
          aria-label='Supplier'
          className='h-8 w-full cursor-pointer justify-between font-normal'
        >
          <span className={cn('truncate', !value && 'text-muted-foreground')}>
            {value || 'Select supplier…'}
          </span>
          <ChevronsUpDown className='h-4 w-4 shrink-0 opacity-50' />
        </Button>
      </PopoverTrigger>
      <PopoverContent className='w-64 p-0' align='start'>
        <Command shouldFilter={false}>
          <CommandInput
            placeholder='Search suppliers…'
            value={query}
            onValueChange={setQuery}
          />
          <CommandList>
            <CommandEmpty>No suppliers found. Add them under Suppliers.</CommandEmpty>
            <CommandGroup>
              {value && !query && (
                <CommandItem
                  value='__none'
                  onSelect={() => pick(null)}
                  className='text-muted-foreground'
                >
                  <Check className='mr-2 h-4 w-4 opacity-0' />
                  No supplier
                </CommandItem>
              )}
              {filtered.map((s) => (
                <CommandItem key={s.id} value={s.id} onSelect={() => pick(s.name)}>
                  <Check
                    className={cn(
                      'mr-2 h-4 w-4',
                      value === s.name ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  {s.name}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
