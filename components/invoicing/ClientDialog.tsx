'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useTransition } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { useRouter } from 'next/navigation';

import type { Client } from '@/types/database';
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
import { Textarea } from '@/components/ui/textarea';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { Text } from '@/components/Text';

import { DraftNotice } from './DraftNotice';

const schema = z.object({
  name: z.string().min(1, 'Name is required'),
  email: z.string().email('Valid email required'),
  phone: z
    .string()
    .optional()
    .refine((v) => !v || /^\d{3}-\d{3}-\d{4}$/.test(v), {
      message: 'Please enter a complete 10-digit phone number',
    }),
  address: z.string().optional(),
  gst_exempt: z.boolean(),
  status_card_number: z.string().optional(),
  band_name: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  client?: Client;
  // New clients only: name to start with (what was typed in a picker's search)
  defaultName?: string;
  // New clients only: called with the saved client, e.g. to select it in a picker
  onCreated?: (client: Client) => void;
}

export function ClientDialog({
  open,
  onOpenChange,
  client,
  defaultName,
  onCreated,
}: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      address: '',
      gst_exempt: false,
      status_card_number: '',
      band_name: '',
    },
  });

  const gstExempt = useWatch({ control: form.control, name: 'gst_exempt' });

  useEffect(() => {
    if (open) {
      form.reset({
        name: client?.name ?? defaultName ?? '',
        email: client?.email ?? '',
        phone: client?.phone ? formatPhone(client.phone) : '',
        address: client?.address ?? '',
        gst_exempt: client?.gst_exempt ?? false,
        status_card_number: client?.status_card_number ?? '',
        band_name: client?.band_name ?? '',
      });
    }
  }, [open, client, defaultName, form]);

  // Autosave unsubmitted work (declared after the reset above so a draft wins)
  const draft = useFormDraft({
    draftKey: open ? `client:${client?.id ?? 'new'}` : null,
    form,
  });

  function onSubmit(values: FormValues) {
    startTransition(async () => {
      const data = {
        name: values.name,
        email: values.email,
        phone: values.phone || null,
        address: values.address || null,
        gst_exempt: values.gst_exempt,
        status_card_number: values.gst_exempt ? values.status_card_number || null : null,
        band_name: values.gst_exempt ? values.band_name || null : null,
      };

      const res = client
        ? await fetch(`/api/invoicing/clients/${client.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
          })
        : await fetch('/api/invoicing/clients', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
          });

      const result = await res.json();
      if (result.error) {
        form.setError('root', { message: result.error });
        toast.error(result.error);
        return;
      }
      await draft.clear();
      form.reset();
      onOpenChange(false);
      if (!client) onCreated?.(result as Client);
      router.refresh();
      toast.success(client ? 'Client updated.' : 'Client created.');
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>{client ? 'Edit Client' : 'New Client'}</DialogTitle>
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
                    <Input placeholder='Client name' {...field} />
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
                    <Input type='email' placeholder='client@example.com' {...field} />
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
              name='gst_exempt'
              render={({ field }) => (
                <FormItem
                  className='flex items-center justify-between rounded-md border p-3'
                >
                  <div>
                    <FormLabel>GST exempt</FormLabel>
                    <Text size='xs' variant='muted'>
                      Status First Nations. New quotes and invoices for this client charge
                      no GST.
                    </Text>
                  </div>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                </FormItem>
              )}
            />
            {gstExempt && (
              <div className='grid gap-4 sm:grid-cols-2'>
                <FormField
                  control={form.control}
                  name='status_card_number'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status card #</FormLabel>
                      <FormControl>
                        <Input {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name='band_name'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Band</FormLabel>
                      <FormControl>
                        <Input {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <Text size='xs' variant='muted' className='sm:col-span-2'>
                  Kept for your records only. Never shown to customers.
                </Text>
              </div>
            )}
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
                {isPending ? 'Saving…' : client ? 'Save Changes' : 'Create Client'}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
