'use client';

import Fuse from 'fuse.js';
import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';

import type { Client } from '@/types/database';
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

import { ClientDialog } from './ClientDialog';

interface Props {
  clients: Client[];
  value: string;
  // The client comes along so callers can read it before the list refreshes
  onChange: (value: string, client: Client) => void;
}

export function ClientCombobox({ clients, value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newName, setNewName] = useState('');
  // Clients added from here show until the page's list refreshes with them
  const [added, setAdded] = useState<Client[]>([]);
  const all = useMemo(
    () => [...clients, ...added.filter((a) => !clients.some((c) => c.id === a.id))],
    [clients, added]
  );

  const fuse = useMemo(() => new Fuse(all, { keys: ['name'], threshold: 0.4 }), [all]);

  const filtered = useMemo(
    () => (query ? fuse.search(query).map((r) => r.item) : all),
    [query, fuse, all]
  );

  const selected = all.find((c) => c.id === value);

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant='outline'
            role='combobox'
            aria-expanded={open}
            className='w-full cursor-pointer justify-between font-normal'
          >
            {selected ? (
              selected.name
            ) : (
              <span className='text-muted-foreground'>Select client…</span>
            )}
            <ChevronsUpDown className='h-4 w-4 shrink-0 opacity-50' />
          </Button>
        </PopoverTrigger>
        <PopoverContent className='w-[--radix-popover-trigger-width] p-0' align='start'>
          <Command shouldFilter={false}>
            <CommandInput
              placeholder='Search clients…'
              value={query}
              onValueChange={setQuery}
            />
            <CommandList>
              <CommandEmpty>No clients found.</CommandEmpty>
              {/* First option: add a client, starting with what was typed */}
              <CommandGroup forceMount>
                <CommandItem
                  value='__new'
                  forceMount
                  onSelect={() => {
                    setNewName(query.trim());
                    setOpen(false);
                    setQuery('');
                    setDialogOpen(true);
                  }}
                >
                  <Plus />
                  {query.trim()
                    ? `Add "${query.trim()}" as a new client`
                    : 'Add a new client'}
                </CommandItem>
              </CommandGroup>
              <CommandGroup>
                {filtered.map((c) => (
                  <CommandItem
                    key={c.id}
                    value={c.id}
                    onSelect={() => {
                      onChange(c.id, c);
                      setOpen(false);
                      setQuery('');
                    }}
                  >
                    <Check
                      className={cn(
                        'mr-2 h-4 w-4',
                        value === c.id ? 'opacity-100' : 'opacity-0'
                      )}
                    />
                    {c.name}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      <ClientDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        defaultName={newName}
        onCreated={(c) => {
          setAdded((prev) => [...prev, c]);
          onChange(c.id, c);
        }}
      />
    </>
  );
}
