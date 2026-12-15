'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { format } from 'date-fns';
import { CalendarIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';
import { useForm, useWatch, type UseFormReturn } from 'react-hook-form';
import { z } from 'zod';

import type {
  Client,
  Invoice,
  JobCostItem,
  LineItem,
  Sketch,
  Supplier,
} from '@/types/database';
import { useFormDraft } from '@/hooks/use-form-draft';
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
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Text } from '@/components/Text';

import { computeTotals, DEFAULT_TAX_PCT, round2 } from '@/lib/invoicing/shared';

import { ClientCombobox } from './ClientCombobox';
import { DraftNotice } from './DraftNotice';
import {
  blankLine,
  LineItemsEditor,
  lineItemSchema,
  type LineItemsFormValues,
} from './LineItemsEditor';
import { usePanelNav } from './PanelNav';
import { PricingHelper } from './PricingHelper';
import { SketchUploader } from './SketchUploader';

const schema = z.object({
  client_id: z.string().min(1, 'Select a client'),
  issue_date: z.string().min(1, 'Required'),
  tax_rate: z.number().min(0).max(100),
  gst_exempt: z.boolean(),
  notes: z.string().optional(),
  line_items: z.array(lineItemSchema).min(1, 'Add at least one line item'),
});

type FormValues = z.infer<typeof schema>;

interface Props {
  clients: Client[];
  invoice?: Pick<
    Invoice,
    'id' | 'client_id' | 'issue_date' | 'tax_rate' | 'notes' | 'line_items' | 'gst_exempt'
  >;
  kind?: 'invoice' | 'quote';
  // Quotes: the job's sketch and private cost sheet
  sketches?: Sketch[];
  sketchPreviews?: Record<string, string>;
  costItems?: JobCostItem[];
  suppliers?: Supplier[];
}

/** Invoice and quote form: client, date, GST, line items (+ sketch and pricing for quotes). */
export function InvoiceForm({
  clients,
  invoice,
  kind = 'invoice',
  sketches: initialSketches = [],
  sketchPreviews,
  costItems: initialCostItems = [],
  suppliers = [],
}: Props) {
  const router = useRouter();
  const { mode, go } = usePanelNav();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [dateOpen, setDateOpen] = useState(false);
  const [sketches, setSketches] = useState(initialSketches);
  const [costItems, setCostItems] = useState(initialCostItems);
  const noun = kind === 'quote' ? 'Quote' : 'Invoice';
  const api = `/api/invoicing/${kind}s`;

  const defaultValues: FormValues = {
    client_id: invoice?.client_id ?? '',
    issue_date: invoice?.issue_date ?? new Date().toISOString().split('T')[0],
    tax_rate: invoice ? round2(invoice.tax_rate * 100) : DEFAULT_TAX_PCT,
    gst_exempt: invoice?.gst_exempt ?? false,
    notes: invoice?.notes ?? '',
    line_items: invoice?.line_items?.length
      ? invoice.line_items.map((li) => ({
          ...li,
          length_in: li.length_in ?? null,
          length_cm: li.length_cm ?? null,
          hide_rate: !!li.hide_rate,
        }))
      : [blankLine],
  };

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues,
  });
  const editorForm = form as unknown as UseFormReturn<LineItemsFormValues>;
  const gstExempt = useWatch({ control: form.control, name: 'gst_exempt' });

  // Autosave unsubmitted work so leaving the page never loses it
  const extra = useMemo(() => ({ costItems, sketches }), [costItems, sketches]);
  const draft = useFormDraft({
    draftKey: `${kind}:${invoice?.id ?? 'new'}`,
    form,
    extra,
    setExtra: (e) => {
      setCostItems(e.costItems ?? []);
      setSketches(e.sketches ?? []);
    },
  });

  function onClientChange(id: string, c: Client) {
    form.setValue('client_id', id, { shouldValidate: true });
    // GST exemption follows the client (status First Nations)
    form.setValue('gst_exempt', !!c.gst_exempt);
  }

  function onSubmit(values: FormValues) {
    startTransition(async () => {
      const taxRate = values.gst_exempt ? 0 : (values.tax_rate ?? 0) / 100;
      const line_items: LineItem[] = values.line_items.map((li) => ({
        description: li.description,
        quantity: Number(li.quantity),
        rate: Number(li.rate),
        amount: li.amount,
        ...(li.length_in ? { length_in: li.length_in } : {}),
        ...(li.length_cm ? { length_cm: li.length_cm } : {}),
        ...(li.hide_rate ? { hide_rate: true } : {}),
      }));
      const payload = {
        client_id: values.client_id,
        issue_date: values.issue_date,
        line_items,
        ...computeTotals(line_items, taxRate),
        tax_rate: taxRate,
        gst_exempt: values.gst_exempt,
        notes: values.notes || null,
        ...(kind === 'quote'
          ? { sketches, cost_items: costItems.filter((c) => c.description.trim()) }
          : {}),
      };

      const res = await fetch(invoice ? `${api}/${invoice.id}` : api, {
        method: invoice ? 'PATCH' : 'POST',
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
      await draft.clear();
      toast.success(invoice ? `${noun} saved.` : `${noun} created.`);
      // In the side panel the saved document replaces the form; on a full page it
      // loads as a full page
      go(`/invoicing/${kind}s/${invoice?.id ?? result.id}`);
    });
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className='space-y-8'>
        <DraftNotice
          restoredAt={draft.restoredAt}
          savedAt={draft.savedAt}
          onDiscard={draft.discard}
        />
        <div className='grid gap-4 sm:grid-cols-4'>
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
                    onChange={onClientChange}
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
                <FormLabel>GST (%)</FormLabel>
                <FormControl>
                  <Input
                    key={draft.version}
                    type='number'
                    step='1'
                    min='0'
                    max='100'
                    disabled={gstExempt}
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
          <FormField
            control={form.control}
            name='gst_exempt'
            render={({ field }) => (
              <FormItem>
                <FormLabel>GST exempt</FormLabel>
                <FormControl>
                  <div className='flex h-9 items-center'>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </div>
                </FormControl>
              </FormItem>
            )}
          />
        </div>

        {/* Quotes: work out prices first, then the lines it adds show below */}
        {kind === 'quote' && (
          <PricingHelper
            costItems={costItems}
            onCostItemsChange={setCostItems}
            suppliers={suppliers}
            onAddLine={(li) => {
              const rows = form.getValues('line_items');
              // Replace the empty starter row instead of leaving it above the new line
              if (rows.length === 1 && !rows[0].description.trim()) {
                form.setValue('line_items', []);
              }
              form.setValue('line_items', [
                ...form.getValues('line_items'),
                {
                  ...blankLine,
                  ...li,
                  length_in: li.length_in ?? null,
                  length_cm: li.length_cm ?? null,
                  hide_rate: !!li.hide_rate,
                },
              ]);
            }}
          />
        )}

        <LineItemsEditor form={editorForm} />

        {kind === 'quote' && (
          <div className='space-y-2'>
            <Text as='p' size='sm' className='font-medium'>
              Fence sketch
            </Text>
            <SketchUploader
              value={sketches}
              onChange={setSketches}
              previews={{ ...sketchPreviews, ...draft.previews }}
            />
          </div>
        )}

        <FormField
          control={form.control}
          name='notes'
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                {kind === 'quote'
                  ? 'Notes / Scope Details'
                  : 'Notes / Payment Instructions'}
              </FormLabel>
              <FormControl>
                <Textarea
                  placeholder={
                    kind === 'quote'
                      ? 'Gate placement, post spacing, cleanup, etc.'
                      : 'Wire transfer details, payment terms, etc.'
                  }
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
            {isPending ? 'Saving…' : invoice ? 'Save Changes' : `Create ${noun}`}
          </Button>
          <Button
            type='button'
            variant='outline'
            onClick={() =>
              // In the side panel: back to the document's view, or a new one's form
              // closes the panel
              mode === 'panel' && invoice
                ? go(`/invoicing/${kind}s/${invoice.id}`)
                : router.back()
            }
            disabled={isPending}
          >
            Cancel
          </Button>
        </div>
      </form>
    </Form>
  );
}
