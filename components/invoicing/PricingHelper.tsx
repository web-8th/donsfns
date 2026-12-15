'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';

import type { JobCostItem, LineItem, Supplier } from '@/types/database';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { costPrice, fmtLength, money, round2 } from '@/lib/invoicing/shared';

import { SupplierCombobox } from './SupplierCombobox';

function Num({
  label,
  value,
  onChange,
  step = '0.01',
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  step?: string;
}) {
  return (
    <div className='space-y-1'>
      <Label className='text-xs'>{label}</Label>
      <Input
        type='number'
        step={step}
        min='0'
        aria-label={label}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => onChange(e.target.valueAsNumber)}
        className='h-8'
      />
    </div>
  );
}

const BLANK_COST: JobCostItem = {
  description: '',
  supplier: null,
  cost: 0,
  multiplier: 1,
  markup_pct: 10,
  notes: null,
};

interface Props {
  costItems: JobCostItem[];
  onCostItemsChange: (v: JobCostItem[]) => void;
  onAddLine: (li: LineItem) => void;
  suppliers: Supplier[];
}

/**
 * Admin-only pricing helper. Both sections work the same way: fill in, press add, and a
 * customer line goes on the quote. Each cost item becomes one lump-sum line showing only
 * its price; its cost, supplier and markup stay private on the job's cost sheet.
 * Defaults: multiplier 1, markup 10%, site difficulty 30%.
 */
export function PricingHelper({
  costItems,
  onCostItemsChange,
  onAddLine,
  suppliers,
}: Props) {
  const [ft, setFt] = useState(0);
  const [inch, setInch] = useState(0);
  const [ratePerFt, setRatePerFt] = useState(40);
  // Extra labour for a hard site: slope, rocky ground, tight access, roots…
  const [difficultyPct, setDifficultyPct] = useState(30);
  const [lineDesc, setLineDesc] = useState('Supply and install fence');
  // The cost item being filled in; cleared after each add
  const [entry, setEntry] = useState<JobCostItem>(BLANK_COST);
  const set = (patch: Partial<JobCostItem>) =>
    setEntry((prev) => ({ ...prev, ...patch }));
  const entryPrice = round2(costPrice(entry) || 0);
  const lengthIn = Math.max(0, Math.round((ft || 0) * 12 + (inch || 0)));
  const adjRate = round2((ratePerFt || 0) * (1 + (difficultyPct || 0) / 100));

  function addEntry() {
    const description = entry.description.trim();
    if (!description || !entryPrice) return;
    onAddLine({
      description,
      quantity: 1,
      rate: entryPrice,
      amount: entryPrice,
      hide_rate: true,
    });
    onCostItemsChange([...costItems, { ...entry, description }]);
    setEntry(BLANK_COST);
  }

  return (
    <div className='space-y-6 rounded-md border border-dashed p-4'>
      <div>
        <Text size='sm' className='font-medium'>
          Pricing helper
        </Text>
        <Text size='xs' variant='muted'>
          Private to you. Customers only see the line items you add from here.
        </Text>
      </div>

      {/* Per-foot */}
      <div className='space-y-2'>
        <Text size='xs' variant='muted' className='font-medium uppercase tracking-wide'>
          Price by length
        </Text>
        <div className='grid grid-cols-2 gap-2 sm:grid-cols-5'>
          <Num label='Feet' value={ft} onChange={setFt} step='1' />
          <Num label='Inches' value={inch} onChange={setInch} step='1' />
          <Num label='Rate per ft ($)' value={ratePerFt} onChange={setRatePerFt} />
          <Num
            label='Site difficulty (+%)'
            value={difficultyPct}
            onChange={setDifficultyPct}
            step='1'
          />
          <div className='space-y-1'>
            <Label className='text-xs'>Adjusted rate</Label>
            <Text size='sm' className='flex h-8 items-center'>
              {money(adjRate)}/ft
            </Text>
          </div>
        </div>
        <div className='space-y-1'>
          <Label htmlFor='len-desc' className='text-xs'>
            Line description
          </Label>
          <Input
            id='len-desc'
            value={lineDesc}
            onChange={(e) => setLineDesc(e.target.value)}
            className='h-8'
          />
        </div>
        <div className='flex justify-end border-t pt-2'>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={!lengthIn || !lineDesc.trim()}
            onClick={() =>
              onAddLine({
                description: lineDesc.trim(),
                quantity: lengthIn / 12,
                rate: adjRate,
                amount: round2((lengthIn / 12) * adjRate),
                length_in: lengthIn,
              })
            }
          >
            <Plus />
            Add {lengthIn ? fmtLength(lengthIn) : 'length'} line
          </Button>
        </div>
      </div>

      {/* Cost sheet */}
      <div className='space-y-2'>
        <Text size='xs' variant='muted' className='font-medium uppercase tracking-wide'>
          Materials cost sheet
        </Text>
        {/* Enter adds the item instead of submitting the whole quote form */}
        <div
          className='grid grid-cols-2 items-end gap-2
            sm:grid-cols-[2fr_1.5fr_1fr_0.8fr_0.8fr_1fr]'
          onKeyDown={(e) => {
            if (
              e.key === 'Enter' &&
              e.target instanceof HTMLInputElement &&
              // Not from the add-supplier dialog, which React bubbles through here
              e.currentTarget.contains(e.target)
            ) {
              e.preventDefault();
              addEntry();
            }
          }}
        >
          <div className='space-y-1'>
            <Label htmlFor='cost-item' className='text-xs'>
              Item
            </Label>
            <Input
              id='cost-item'
              value={entry.description}
              onChange={(e) => set({ description: e.target.value })}
              className='h-8'
            />
          </div>
          <div className='space-y-1'>
            <Label className='text-xs'>Supplier</Label>
            <SupplierCombobox
              suppliers={suppliers}
              value={entry.supplier}
              onChange={(supplier) => set({ supplier })}
            />
          </div>
          <Num label='Cost ($)' value={entry.cost} onChange={(n) => set({ cost: n })} />
          <Num
            label='Multiplier'
            value={entry.multiplier}
            onChange={(n) => set({ multiplier: n })}
            step='0.1'
          />
          <Num
            label='Markup %'
            value={entry.markup_pct}
            onChange={(n) => set({ markup_pct: n })}
            step='1'
          />
          <div className='space-y-1'>
            <Label className='text-xs'>Price</Label>
            <Text size='sm' className='flex h-8 items-center'>
              {money(entryPrice)}
            </Text>
          </div>
        </div>
        <div className='flex justify-end border-t pt-2'>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={!entry.description.trim() || !entryPrice}
            onClick={addEntry}
          >
            <Plus />
            Add {entry.description.trim() || 'item'} line
          </Button>
        </div>
      </div>
    </div>
  );
}
