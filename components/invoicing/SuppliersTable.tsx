'use client';

import {
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState, useTransition } from 'react';

import { useRouter } from 'next/navigation';

import type { ListDrafts, Supplier } from '@/types/database';
import { useToast } from '@/hooks/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Text } from '@/components/Text';

import { ContactClientDialog } from './ContactClientDialog';
import { SupplierDialog } from './SupplierDialog';
import { DraftBadge, DraftRow } from './DraftRow';

type SearchBy = 'name' | 'email' | 'phone';

export function SuppliersTable({
  suppliers,
  drafts = { newDraft: null, editedIds: [] },
}: {
  suppliers: Supplier[];
  // Autosaved, unsubmitted dialog state: a new supplier and edits to existing ones
  drafts?: ListDrafts<Supplier>;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Supplier | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<Supplier | undefined>();
  const [contactTarget, setContactTarget] = useState<Supplier | undefined>();
  const [isPending, startTransition] = useTransition();
  const [searchBy, setSearchBy] = useState<SearchBy>('name');
  const [searchValue, setSearchValue] = useState('');

  const hasSearch = searchValue.trim() !== '';
  const newDraft = hasSearch ? null : drafts.newDraft;

  const filtered = useMemo(() => {
    if (!hasSearch) return suppliers;
    const q = searchValue.trim().toLowerCase();
    return suppliers.filter((s) => (s[searchBy] ?? '').toLowerCase().includes(q));
  }, [suppliers, searchBy, searchValue, hasSearch]);

  function openCreate() {
    setEditTarget(undefined);
    setDialogOpen(true);
  }

  function openEdit(supplier: Supplier) {
    setEditTarget(supplier);
    setDialogOpen(true);
  }

  function confirmDelete() {
    if (!deleteTarget) return;
    startTransition(async () => {
      const res = await fetch(`/api/invoicing/suppliers/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const result = await res.json();
      if (result.error) {
        toast.error('Something went wrong. Please try again or refresh.');
        return;
      }
      setDeleteTarget(undefined);
      router.refresh();
      toast.success('Supplier deleted.');
    });
  }

  const noun = (n: number) => `supplier${n !== 1 ? 's' : ''}`;

  return (
    <>
      <div className='space-y-4'>
        {/* Search bar */}
        <div
          className='flex items-center gap-2 rounded-lg border bg-background px-3 py-2
            shadow-sm'
        >
          <Search className='h-4 w-4 shrink-0 text-muted-foreground' />

          <Select
            value={searchBy}
            onValueChange={(v) => {
              setSearchBy(v as SearchBy);
              setSearchValue('');
            }}
          >
            <SelectTrigger
              className='h-auto w-auto min-w-20 border-0 p-0 text-sm font-medium
                shadow-none focus:ring-0 focus-visible:ring-0'
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='name'>Name</SelectItem>
              <SelectItem value='email'>Email</SelectItem>
              <SelectItem value='phone'>Phone</SelectItem>
            </SelectContent>
          </Select>

          <div className='h-4 w-px shrink-0 bg-border' />

          <input
            className='flex-1 bg-transparent text-sm outline-none
              placeholder:text-muted-foreground/50'
            placeholder={`Search by ${searchBy}…`}
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
          />

          {hasSearch && (
            <Button
              variant='ghost'
              size='icon'
              className='ml-auto h-7 w-7 shrink-0 text-muted-foreground
                hover:text-foreground'
              onClick={() => setSearchValue('')}
            >
              <X className='h-3.5 w-3.5' />
            </Button>
          )}
        </div>

        <div className='flex items-center justify-between'>
          <Text size='sm' variant='muted'>
            {hasSearch
              ? `${filtered.length} of ${suppliers.length} ${noun(suppliers.length)}`
              : `${suppliers.length} ${noun(suppliers.length)}`}
          </Text>
          <Button size='sm' onClick={openCreate}>
            <Plus className='h-4 w-4' />
            New Supplier
          </Button>
        </div>
      </div>

      <div className='mt-4 rounded-md border'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Notes</TableHead>
              <TableHead className='w-20' />
            </TableRow>
          </TableHeader>
          <TableBody>
            {newDraft && (
              <DraftRow
                draftKey='supplier:new'
                updatedAt={newDraft.updated_at}
                onResume={openCreate}
              >
                <TableCell className='font-medium'>
                  <div className='flex flex-wrap items-center gap-1.5'>
                    {newDraft.values.name || 'Untitled'}
                    <DraftBadge />
                  </div>
                </TableCell>
                <TableCell className='text-muted-foreground'>
                  {newDraft.values.email || '—'}
                </TableCell>
                <TableCell className='text-muted-foreground'>
                  {newDraft.values.phone || '—'}
                </TableCell>
                <TableCell className='max-w-[200px] truncate text-muted-foreground'>
                  {newDraft.values.notes || '—'}
                </TableCell>
              </DraftRow>
            )}
            {suppliers.length === 0 && !newDraft && (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className='py-10 text-center text-muted-foreground'
                >
                  No suppliers yet. Add one to pick it in a quote&apos;s cost sheet.
                </TableCell>
              </TableRow>
            )}
            {filtered.length === 0 && suppliers.length > 0 && (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className='py-10 text-center text-muted-foreground'
                >
                  No suppliers match your search.
                </TableCell>
              </TableRow>
            )}
            {filtered.map((s) => (
              <TableRow
                key={s.id}
                className='cursor-pointer'
                onClick={() => setContactTarget(s)}
              >
                <TableCell className='font-medium'>
                  <div className='flex flex-wrap items-center gap-1.5'>
                    {s.name}
                    {drafts.editedIds.includes(s.id) && (
                      <Button
                        type='button'
                        variant='ghost'
                        size='sm'
                        className='h-auto p-0 hover:bg-transparent'
                        aria-label={`Resume unsaved changes to ${s.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEdit(s);
                        }}
                      >
                        <DraftBadge changes className='cursor-pointer' />
                      </Button>
                    )}
                  </div>
                </TableCell>
                <TableCell className='text-muted-foreground'>{s.email ?? '—'}</TableCell>
                <TableCell className='text-muted-foreground'>{s.phone ?? '—'}</TableCell>
                <TableCell className='max-w-[240px] truncate text-muted-foreground'>
                  {s.notes ?? '—'}
                </TableCell>
                <TableCell className='text-right'>
                  <SupplierRowActions
                    supplier={s}
                    onContact={() => setContactTarget(s)}
                    onEdit={() => openEdit(s)}
                    onDelete={() => setDeleteTarget(s)}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <SupplierDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditTarget(undefined);
        }}
        supplier={editTarget}
      />

      <ContactClientDialog
        client={contactTarget}
        onOpenChange={(o) => !o && setContactTarget(undefined)}
      />

      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(undefined)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete supplier?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes <strong>{deleteTarget?.name}</strong> from your list. Quotes
              that already use it keep the name on their cost sheets.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              disabled={isPending}
              className='bg-destructive text-destructive-foreground
                hover:bg-destructive/90'
            >
              {isPending && <Spinner />}
              {isPending ? 'Deleting…' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function SupplierRowActions({
  supplier,
  onContact,
  onEdit,
  onDelete,
}: {
  supplier: Supplier;
  onContact: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);

  // Stop clicks here (React bubbles portal events too) from reaching the row,
  // which opens the contact dialog
  return (
    <div className='inline-flex' onClick={(e) => e.stopPropagation()}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant='outline'
            size='icon'
            className='h-8 w-8'
            aria-label={`Actions for ${supplier.name}`}
          >
            <MoreHorizontal className='h-4 w-4' />
          </Button>
        </PopoverTrigger>
        <PopoverContent align='end' className='w-44 p-1'>
          <div className='flex flex-col'>
            <Button
              variant='ghost'
              size='sm'
              className='justify-start font-normal'
              onClick={() => {
                setOpen(false);
                onContact();
              }}
            >
              <MessageSquare className='h-3.5 w-3.5' />
              Contact
            </Button>
            <Button
              variant='ghost'
              size='sm'
              className='justify-start font-normal'
              onClick={() => {
                setOpen(false);
                onEdit();
              }}
            >
              <Pencil className='h-3.5 w-3.5' />
              Edit
            </Button>
            <Separator className='my-1' />
            <Button
              variant='ghost'
              size='sm'
              className='justify-start font-normal text-destructive hover:text-white'
              onClick={() => {
                setOpen(false);
                onDelete();
              }}
            >
              <Trash2 className='h-3.5 w-3.5' />
              Delete
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
