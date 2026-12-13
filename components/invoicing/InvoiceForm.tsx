'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { format } from 'date-fns';
import { CalendarIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { z } from 'zod';

import type { Client, Invoice } from '@/types/database';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { Text } from '@/components/Text';

import { computeTotals } from '@/lib/invoicing/shared';

import { ClientCombobox } from './ClientCombobox';
import {
  LineItemsEditor,
  lineItemSchema,
  type LineItemsFormValues,
} from './LineItemsEditor';

const schema = z.object({
  client_id: z.string().min(1, 'Select a client'),
  issue_date: z.string().min(1, 'Required'),
  tax_rate: z.number().min(0).max(100),
  notes: z.string().optional(),
  line_items: z.array(lineItemSchema).min(1, 'Add at least one line item'),
});

type FormValues = z.infer<typeof schema>;

interface Props {
  clients: Client[];
  invoice?: Invoice;
}

export function InvoiceForm({ clients, invoice }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [dateOpen, setDateOpen] = useState(false);

  const defaultValues: FormValues = {
    client_id: invoice?.client_id ?? '',
    issue_date: invoice?.issue_date ?? new Date().toISOString().split('T')[0],
    tax_rate: invoice ? invoice.tax_rate * 100 : 0,
    notes: invoice?.notes ?? '',
    line_items: invoice?.line_items?.length
      ? invoice.line_items
      : [{ description: '', quantity: 1, rate: 0, amount: 0 }],
  };

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues,
  });

  function onSubmit(values: FormValues) {
    startTransition(async () => {
      const taxRate = (values.tax_rate ?? 0) / 100;
      const payload = {
        client_id: values.client_id,
        issue_date: values.issue_date,
        line_items: values.line_items.map((li) => ({
          description: li.description,
          quantity: Number(li.quantity),
          rate: Number(li.rate),
          amount: li.amount,
        })),
        ...computeTotals(values.line_items, taxRate),
        tax_rate: taxRate,
        notes: values.notes || null,
      };

      if (invoice) {
        const res = await fetch(`/api/invoicing/invoices/${invoice.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const result = await res.json();
        if (result.error) {
          form.setError('root', {
            message: 'Something went wrong. Please try again or refresh.',
          });
          toast.error('Something went wrong. Please try again or refresh.');
          return;
        }
        toast.success('Invoice saved.');
        router.push(`/invoicing/invoices/${invoice.id}`);
      } else {
        const res = await fetch('/api/invoicing/invoices', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const result = await res.json();
        if (result.error) {
          form.setError('root', {
            message: 'Something went wrong. Please try again or refresh.',
          });
          toast.error('Something went wrong. Please try again or refresh.');
          return;
        }
        toast.success('Invoice created.');
        router.push(`/invoicing/invoices/${result.id}`);
      }
    });
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className='space-y-8'>
        <div className='grid gap-4 sm:grid-cols-3'>
          <FormField
            control={form.control}
            name='client_id'
            render={({ field }) => (
              <FormItem>
                <FormLabel>Client</FormLabel>
                <FormControl>
                  <ClientCombobox
                    clients={clients}
                    value={field.value}
                    onChange={field.onChange}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name='issue_date'
            render={({ field }) => {
              const selected = field.value
                ? new Date(field.value + 'T00:00:00')
                : undefined;
              return (
                <FormItem>
                  <FormLabel>Issue Date</FormLabel>
                  <Popover open={dateOpen} onOpenChange={setDateOpen}>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant='outline'
                          className='w-full justify-start font-normal'
                        >
                          <CalendarIcon className='h-4 w-4 text-muted-foreground' />
                          {selected ? (
                            format(selected, 'MMM d, yyyy')
                          ) : (
                            <span className='text-muted-foreground'>Pick a date</span>
                          )}
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className='w-auto p-0' align='start'>
                      <Calendar
                        mode='single'
                        selected={selected}
                        onSelect={(d) => {
                          field.onChange(d ? format(d, 'yyyy-MM-dd') : '');
                          setDateOpen(false);
                        }}
                        captionLayout='dropdown'
                      />
                    </PopoverContent>
                  </Popover>
                  <FormMessage />
                </FormItem>
              );
            }}
          />
          <FormField
            control={form.control}
            name='tax_rate'
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tax Rate (%)</FormLabel>
                <FormControl>
                  <Input
                    type='number'
                    step='1'
                    min='0'
                    max='100'
                    defaultValue={field.value ?? 0}
                    onChange={(e) => {
                      const n = parseFloat(e.target.value);
                      if (!isNaN(n)) field.onChange(n);
                    }}
                    onBlur={(e) => {
                      const n = parseFloat(e.target.value) || 0;
                      field.onChange(n);
                      e.target.value = String(n);
                      field.onBlur();
                    }}
                    name={field.name}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <LineItemsEditor form={form as unknown as UseFormReturn<LineItemsFormValues>} />

        <FormField
          control={form.control}
          name='notes'
          render={({ field }) => (
            <FormItem>
              <FormLabel>Notes / Payment Instructions</FormLabel>
              <FormControl>
                <Textarea
                  placeholder='Wire transfer details, payment terms, etc.'
                  rows={4}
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

        <div className='flex gap-3'>
          <Button type='submit' disabled={isPending}>
            {isPending && <Spinner />}
            {isPending ? 'Saving…' : invoice ? 'Save Changes' : 'Create Invoice'}
          </Button>
          <Button
            type='button'
            variant='outline'
            onClick={() => router.back()}
            disabled={isPending}
          >
            Cancel
          </Button>
        </div>
      </form>
    </Form>
  );
}
