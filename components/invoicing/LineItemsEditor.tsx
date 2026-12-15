'use client';

import { useEffect } from 'react';
import { Plus, X } from 'lucide-react';
import { useFieldArray, useWatch, type UseFormReturn } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { FormControl, FormField, FormItem, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/Text';
import { computeTotals, money, round2 } from '@/lib/invoicing/shared';
import { cn } from '@/lib/utils';

// The header and every row are separate grids, so they must split the width the same
// way. minmax(0, …) stops a column growing to fit its content (a plain fr track does),
// which made each row's columns a slightly different width.
const COLUMNS = `grid grid-cols-[minmax(0,2.4fr)_minmax(0,1.6fr)_minmax(0,1.6fr)_minmax(0,1.4fr)_minmax(0,1.2fr)_40px]
  gap-px`;

export const lineItemSchema = z.object({
  description: z.string().min(1, 'Required'),
  quantity: z.number().min(0, 'Must be ≥ 0'),
  // Negative allowed for discounts and credits
  rate: z.number(),
  amount: z.number(),
  length_in: z.number().int().positive().nullable(),
  length_cm: z.number().int().positive().nullable(),
  hide_rate: z.boolean(),
});

export type LineItemValues = z.infer<typeof lineItemSchema>;

/** The fields this editor reads; the host form may have more. */
export interface LineItemsFormValues {
  line_items: LineItemValues[];
  tax_rate: number;
  gst_exempt: boolean;
}

export const blankLine: LineItemValues = {
  description: '',
  quantity: 1,
  rate: 0,
  amount: 0,
  length_in: null,
  length_cm: null,
  hide_rate: false,
};

type Mode = 'qty' | 'feet' | 'metres' | 'lump';
const modeOf = (
  li: Pick<LineItemValues, 'length_in' | 'length_cm' | 'hide_rate'>
): Mode =>
  li.length_in ? 'feet' : li.length_cm ? 'metres' : li.hide_rate ? 'lump' : 'qty';

/** Uncontrolled number input: lets Don clear and retype without a forced 0. */
function NumberCell({
  value,
  onValue,
  label,
  step = '1',
  min,
  fallback = 0,
}: {
  value: number;
  onValue: (n: number) => void;
  label: string;
  step?: string;
  min?: string;
  fallback?: number;
}) {
  return (
    <Input
      type='number'
      step={step}
      min={min}
      aria-label={label}
      defaultValue={Number.isFinite(value) ? value : fallback}
      onChange={(e) => {
        const n = parseFloat(e.target.value);
        if (!isNaN(n)) onValue(n);
      }}
      onBlur={(e) => {
        const n = parseFloat(e.target.value);
        const v = isNaN(n) ? fallback : n;
        onValue(v);
        e.target.value = String(v);
      }}
      className='h-8 border-0 px-1 text-right shadow-none focus-visible:ring-0'
    />
  );
}

/**
 * Line item table + totals, shared by the invoice and quote forms.
 * Lines are by quantity, per foot (feet + inches, stored as whole inches), per metre
 * (stored as whole centimetres), or lump sum.
 */
export function LineItemsEditor({ form }: { form: UseFormReturn<LineItemsFormValues> }) {
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'line_items',
  });

  const lineItems = useWatch({ control: form.control, name: 'line_items' });
  const taxRatePct = useWatch({ control: form.control, name: 'tax_rate' });
  const gstExempt = useWatch({ control: form.control, name: 'gst_exempt' });
  const { subtotal, tax_amount, total } = computeTotals(
    lineItems ?? [],
    gstExempt ? 0 : (taxRatePct ?? 0) / 100
  );

  useEffect(() => {
    lineItems?.forEach((item, i) => {
      const mode = modeOf(item);
      const qty =
        mode === 'feet'
          ? item.length_in! / 12
          : mode === 'metres'
            ? item.length_cm! / 100
            : mode === 'lump'
              ? 1
              : Number(item.quantity);
      const amount = round2((qty || 0) * (Number(item.rate) || 0));
      if (qty !== item.quantity) form.setValue(`line_items.${i}.quantity`, qty);
      if (amount !== item.amount) {
        form.setValue(`line_items.${i}.amount`, amount, { shouldValidate: false });
      }
    });
  }, [lineItems, form]);

  function setMode(i: number, mode: Mode) {
    form.setValue(`line_items.${i}.length_in`, mode === 'feet' ? 12 : null);
    form.setValue(`line_items.${i}.length_cm`, mode === 'metres' ? 100 : null);
    form.setValue(`line_items.${i}.hide_rate`, mode === 'lump');
    if (mode === 'qty') form.setValue(`line_items.${i}.quantity`, 1);
  }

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
            onClick={() => append(blankLine)}
          >
            <Plus className='h-3.5 w-3.5' />
            Add Row
          </Button>
        </div>

        <div className='overflow-x-auto border'>
          <div className='min-w-[760px]'>
            <div
              className={cn(
                COLUMNS,
                `bg-border text-xs font-medium uppercase tracking-wide
                text-muted-foreground`
              )}
            >
              {['Description', 'Type', 'Qty / Length', 'Rate', 'Amount', ''].map((h) => (
                <div key={h} className='bg-muted/50 px-3 py-2'>
                  {h}
                </div>
              ))}
            </div>

            {fields.map((field, i) => {
              const item = lineItems?.[i] ?? blankLine;
              const mode = modeOf(item);
              const len = item.length_in ?? 0;
              return (
                <div key={field.id} className={cn(COLUMNS, 'bg-border')}>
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
                              className='h-8 border-0 px-1 shadow-none
                                focus-visible:ring-0'
                            />
                          </FormControl>
                          <FormMessage className='px-1 text-xs' />
                        </FormItem>
                      )}
                    />
                  </div>
                  <div className='bg-background px-2 py-1.5'>
                    <Select value={mode} onValueChange={(v) => setMode(i, v as Mode)}>
                      <SelectTrigger
                        aria-label='Line type'
                        className='h-8 w-full border-0 shadow-none'
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value='qty'>Quantity</SelectItem>
                        <SelectItem value='feet'>Per foot</SelectItem>
                        <SelectItem value='metres'>Per metre</SelectItem>
                        <SelectItem value='lump'>Lump sum</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {/* keyed by mode so the uncontrolled inputs reset when the type changes */}
                  <div
                    key={`${field.id}-${mode}`}
                    className='flex items-center gap-1 bg-background px-2 py-1.5'
                  >
                    {mode === 'qty' && (
                      <NumberCell
                        label='Quantity'
                        value={item.quantity}
                        min='0'
                        fallback={1}
                        onValue={(n) => form.setValue(`line_items.${i}.quantity`, n)}
                      />
                    )}
                    {mode === 'feet' && (
                      <>
                        <NumberCell
                          label='Feet'
                          value={Math.floor(len / 12)}
                          min='0'
                          onValue={(n) =>
                            form.setValue(
                              `line_items.${i}.length_in`,
                              Math.max(1, Math.round(n) * 12 + (len % 12))
                            )
                          }
                        />
                        <Text as='span' size='xs' variant='muted'>
                          ft
                        </Text>
                        <NumberCell
                          label='Inches'
                          value={len % 12}
                          min='0'
                          onValue={(n) =>
                            form.setValue(
                              `line_items.${i}.length_in`,
                              Math.max(
                                1,
                                Math.floor(len / 12) * 12 +
                                  Math.min(11, Math.max(0, Math.round(n)))
                              )
                            )
                          }
                        />
                        <Text as='span' size='xs' variant='muted'>
                          in
                        </Text>
                      </>
                    )}
                    {mode === 'metres' && (
                      <>
                        <NumberCell
                          label='Metres'
                          value={(item.length_cm ?? 0) / 100}
                          step='0.01'
                          min='0'
                          onValue={(n) =>
                            form.setValue(
                              `line_items.${i}.length_cm`,
                              Math.max(1, Math.round(n * 100))
                            )
                          }
                        />
                        <Text as='span' size='xs' variant='muted'>
                          m
                        </Text>
                      </>
                    )}
                    {mode === 'lump' && (
                      <Text as='span' size='xs' variant='muted' className='px-1'>
                        Amount only
                      </Text>
                    )}
                  </div>
                  <div
                    key={`${field.id}-${mode}-rate`}
                    className='flex items-center gap-1 bg-background px-2 py-1.5'
                  >
                    <NumberCell
                      label={mode === 'lump' ? 'Amount' : 'Rate'}
                      value={item.rate}
                      step='0.01'
                      onValue={(n) => form.setValue(`line_items.${i}.rate`, n)}
                    />
                    {(mode === 'feet' || mode === 'metres') && (
                      <Text as='span' size='xs' variant='muted'>
                        {mode === 'feet' ? '/ft' : '/m'}
                      </Text>
                    )}
                  </div>
                  <div className='bg-background px-2 py-1.5'>
                    <Text
                      as='p'
                      size='sm'
                      variant='muted'
                      className='flex h-8 items-center justify-end pr-1'
                    >
                      {money(item.amount ?? 0)}
                    </Text>
                  </div>
                  <div className='flex items-center justify-center bg-background'>
                    <Button
                      disabled={fields.length === 1}
                      type='button'
                      variant='outline'
                      size='icon'
                      aria-label='Remove line'
                      className='h-7 w-7 text-destructive hover:bg-destructive/10
                        hover:text-destructive'
                      onClick={() => remove(i)}
                    >
                      <X className='h-3.5 w-3.5' />
                    </Button>
                  </div>
                </div>
              );
            })}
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
          <div className='flex justify-between'>
            <Text as='span' size='sm' variant='muted'>
              Subtotal
            </Text>
            <Text as='span' size='sm'>
              {money(subtotal)}
            </Text>
          </div>
          <div className='flex justify-between'>
            <Text as='span' size='sm' variant='muted'>
              {gstExempt ? 'GST (exempt)' : `GST (${taxRatePct ?? 0}%)`}
            </Text>
            <Text as='span' size='sm'>
              {money(tax_amount)}
            </Text>
          </div>
          <Separator />
          <div className='flex justify-between font-semibold'>
            <Text as='span' size='sm'>
              Total
            </Text>
            <Text as='span' size='sm'>
              {money(total)}
            </Text>
          </div>
        </div>
      </div>
    </>
  );
}
