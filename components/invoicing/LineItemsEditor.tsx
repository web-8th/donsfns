'use client';

import { useEffect } from 'react';
import { Plus, X } from 'lucide-react';
import { useFieldArray, useWatch, type UseFormReturn } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { FormControl, FormField, FormItem, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/Text';
import { computeTotals } from '@/lib/invoicing/shared';

export const lineItemSchema = z.object({
  description: z.string().min(1, 'Required'),
  quantity: z.number().positive('Must be > 0'),
  rate: z.number().min(0, 'Must be ≥ 0'),
  amount: z.number(),
});

/** The fields this editor reads; the host form may have more. */
export interface LineItemsFormValues {
  line_items: z.infer<typeof lineItemSchema>[];
  tax_rate: number;
}

/** Line item table + totals, shared by the invoice and quote forms. */
export function LineItemsEditor({ form }: { form: UseFormReturn<LineItemsFormValues> }) {
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'line_items',
  });

  const lineItems = useWatch({ control: form.control, name: 'line_items' });
  const taxRatePct = useWatch({ control: form.control, name: 'tax_rate' });
  const {
    subtotal,
    tax_amount: taxAmount,
    total,
  } = computeTotals(lineItems ?? [], (taxRatePct ?? 0) / 100);

  useEffect(() => {
    lineItems?.forEach((item, i) => {
      const qty = Number(item.quantity) || 0;
      const rate = Number(item.rate) || 0;
      const computed = Math.round(qty * rate * 100) / 100;
      if (computed !== item.amount) {
        form.setValue(`line_items.${i}.amount`, computed, { shouldValidate: false });
      }
    });
  }, [lineItems, form]);

  const lineItemErrors = form.formState.errors.line_items;
  const lineItemArrayError =
    lineItemErrors?.root?.message ??
    (lineItemErrors && !Array.isArray(lineItemErrors)
      ? (lineItemErrors as { message?: string }).message
      : undefined);
  const hasFieldErrors = Array.isArray(lineItemErrors) && lineItemErrors.some(Boolean);

  return (
    <>
      <div>
        <div className='mb-3 flex items-center justify-between'>
          <Text as='p' size='sm' className='font-medium'>
            Line Items
          </Text>
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={() => append({ description: '', quantity: 1, rate: 0, amount: 0 })}
          >
            <Plus className='h-3.5 w-3.5' />
            Add Row
          </Button>
        </div>

        <div className='overflow-x-auto border'>
          <div className='min-w-[540px]'>
            <div
              className='grid grid-cols-[3fr_1fr_1.5fr_1.5fr_40px] gap-px bg-border
                text-xs font-medium uppercase tracking-wide text-muted-foreground'
            >
              {['Description', 'Qty', 'Rate', 'Amount', ''].map((h) => (
                <div key={h} className='bg-muted/50 px-3 py-2'>
                  {h}
                </div>
              ))}
            </div>

            {fields.map((field, i) => (
              <div
                key={field.id}
                className='grid grid-cols-[3fr_1fr_1.5fr_1.5fr_40px] gap-px bg-border'
              >
                <div className='bg-background px-2 py-1.5'>
                  <FormField
                    control={form.control}
                    name={`line_items.${i}.description`}
                    render={({ field }) => (
                      <FormItem className='space-y-1'>
                        <FormControl>
                          <Input
                            {...field}
                            placeholder='Description'
                            className='h-8 border-0 px-1 shadow-none focus-visible:ring-0'
                          />
                        </FormControl>
                        <FormMessage className='px-1 text-xs' />
                      </FormItem>
                    )}
                  />
                </div>
                <div className='bg-background px-2 py-1.5'>
                  <FormField
                    control={form.control}
                    name={`line_items.${i}.quantity`}
                    render={({ field }) => (
                      <FormItem className='space-y-1'>
                        <FormControl>
                          <Input
                            type='number'
                            step='1'
                            min='1'
                            defaultValue={field.value || 1}
                            onChange={(e) => {
                              const n = parseFloat(e.target.value);
                              if (!isNaN(n)) field.onChange(n);
                            }}
                            onBlur={(e) => {
                              const n = parseFloat(e.target.value) || 1;
                              field.onChange(n);
                              e.target.value = String(n);
                              field.onBlur();
                            }}
                            name={field.name}
                            className='h-8 border-0 px-1 text-right shadow-none
                              focus-visible:ring-0'
                          />
                        </FormControl>
                        <FormMessage className='px-1 text-xs' />
                      </FormItem>
                    )}
                  />
                </div>
                <div className='bg-background px-2 py-1.5'>
                  <FormField
                    control={form.control}
                    name={`line_items.${i}.rate`}
                    render={({ field }) => (
                      <FormItem className='space-y-1'>
                        <FormControl>
                          <Input
                            type='number'
                            step='1'
                            min='0'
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
                            className='h-8 border-0 px-1 text-right shadow-none
                              focus-visible:ring-0'
                          />
                        </FormControl>
                        <FormMessage className='px-1 text-xs' />
                      </FormItem>
                    )}
                  />
                </div>
                <div className='bg-background px-2 py-1.5'>
                  <Text
                    as='p'
                    size='sm'
                    variant='muted'
                    className='flex h-8 items-center justify-end pr-1'
                  >
                    ${(lineItems?.[i]?.amount ?? 0).toFixed(2)}
                  </Text>
                </div>
                <div className='flex items-center justify-center bg-background'>
                  <Button
                    disabled={fields.length === 1}
                    type='button'
                    variant='outline'
                    size='icon'
                    className='h-7 w-7 text-muted-foreground hover:text-destructive'
                    onClick={() => remove(i)}
                  >
                    <X className='h-3.5 w-3.5' />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {(lineItemArrayError || hasFieldErrors) && (
          <Text as='p' size='sm' className='mt-1 text-destructive'>
            {lineItemArrayError ?? 'Please fill in all required line item fields.'}
          </Text>
        )}
      </div>

      <div className='flex justify-end'>
        <div className='w-64 space-y-2 rounded-md border p-4'>
          <div className='flex justify-between text-sm'>
            <span className='text-muted-foreground'>Subtotal</span>
            <span>${subtotal.toFixed(2)}</span>
          </div>
          <div className='flex justify-between text-sm'>
            <span className='text-muted-foreground'>Tax ({taxRatePct ?? 0}%)</span>
            <span>${taxAmount.toFixed(2)}</span>
          </div>
          <Separator />
          <div className='flex justify-between font-semibold'>
            <span>Total</span>
            <span>${total.toFixed(2)}</span>
          </div>
        </div>
      </div>
    </>
  );
}
