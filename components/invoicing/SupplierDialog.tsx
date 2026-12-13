'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { useRouter } from 'next/navigation';

import type { Supplier } from '@/types/database';
import { useFormDraft } from '@/hooks/use-form-draft';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { PhoneInput, formatPhone } from '@/components/ui/phone-input';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { Text } from '@/components/Text';

import { DraftNotice } from './DraftNotice';

const schema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  email: z.union([z.literal(''), z.string().email('Valid email required')]),
  phone: z
    .string()
    .optional()
    .refine((v) => !v || /^\d{3}-\d{3}-\d{4}$/.test(v), {
      message: 'Please enter a complete 10-digit phone number',
    }),
  address: z.string().optional(),
  notes: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  supplier?: Supplier;
  // New suppliers only: name to start with (what was typed in a picker's search)
  defaultName?: string;
  // New suppliers only: called with the saved supplier, e.g. to select it in a picker
  onCreated?: (supplier: Supplier) => void;
}

export function SupplierDialog({
  open,
  onOpenChange,
  supplier,
  defaultName,
  onCreated,
}: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '', phone: '', address: '', notes: '' },
  });

  useEffect(() => {
    if (open) {
      form.reset({
        name: supplier?.name ?? defaultName ?? '',
        email: supplier?.email ?? '',
        phone: supplier?.phone ? formatPhone(supplier.phone) : '',
        address: supplier?.address ?? '',
        notes: supplier?.notes ?? '',
      });
    }
  }, [open, supplier, defaultName, form]);

  // Autosave unsubmitted work (declared after the reset above so a draft wins)
  const draft = useFormDraft({
    draftKey: open ? `supplier:${supplier?.id ?? 'new'}` : null,
    form,
  });

  function onSubmit(values: FormValues) {
    startTransition(async () => {
      const data = {
        name: values.name.trim(),
        email: values.email || null,
        phone: values.phone || null,
        address: values.address || null,
        notes: values.notes || null,
      };

      const res = await fetch(
        supplier ? `/api/invoicing/suppliers/${supplier.id}` : '/api/invoicing/suppliers',
        {
          method: supplier ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      );

      const result = await res.json();
      if (result.error) {
        form.setError('root', { message: result.error });
        toast.error(result.error);
        return;
      }
      await draft.clear();
      form.reset();
      onOpenChange(false);
      if (!supplier) onCreated?.(result as Supplier);
      router.refresh();
      toast.success(supplier ? 'Supplier updated.' : 'Supplier created.');
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>{supplier ? 'Edit Supplier' : 'New Supplier'}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          {/* Stop the submit here: React bubbles it through the portal, and when this
              dialog opens from inside the quote form it would submit that too */}
          <form
            onSubmit={(e) => {
              e.stopPropagation();
              form.handleSubmit(onSubmit)(e);
            }}
            className='space-y-4'
          >
            <DraftNotice
              restoredAt={draft.restoredAt}
              savedAt={draft.savedAt}
              onDiscard={draft.discard}
            />
            <FormField
              control={form.control}
              name='name'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input placeholder='Supplier name' {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='email'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <Input type='email' placeholder='orders@example.com' {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='phone'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Phone</FormLabel>
                  <FormControl>
                    <PhoneInput
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      name={field.name}
                      ref={field.ref}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='address'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Address</FormLabel>
                  <FormControl>
                    <Textarea placeholder='123 Main St, Vernon, BC' rows={2} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='notes'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notes</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder='Account number, contact person, what you buy here…'
                      rows={2}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {form.formState.errors.root && (
              <Text as='p' size='sm' className='text-destructive'>
                {form.formState.errors.root.message}
              </Text>
            )}
            <div className='flex justify-end gap-2 pt-2'>
              <Button
                type='button'
                variant='outline'
                onClick={() => onOpenChange(false)}
                disabled={isPending}
              >
                Cancel
              </Button>
              <Button type='submit' disabled={isPending}>
                {isPending && <Spinner />}
                {isPending ? 'Saving…' : supplier ? 'Save Changes' : 'Create Supplier'}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
