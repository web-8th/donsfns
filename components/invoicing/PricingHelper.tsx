'use client';

import { useState } from 'react';
import { Plus, X } from 'lucide-react';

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

interface Props {
  costItems: JobCostItem[];
  onCostItemsChange: (v: JobCostItem[]) => void;
  onAddLine: (li: LineItem) => void;
  suppliers: Supplier[];
}

/**
 * Admin-only pricing helper. The cost sheet never leaves the admin: it rolls up into
 * one customer line (e.g. "Materials"). Defaults: multiplier 1, markup 30%.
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
  const [difficultyPct, setDifficultyPct] = useState(0);
  const [lineDesc, setLineDesc] = useState('Supply and install fence');

  const update = (i: number, patch: Partial<JobCostItem>) =>
    onCostItemsChange(costItems.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const totalPrice = round2(costItems.reduce((s, c) => s + (costPrice(c) || 0), 0));
  const lengthIn = Math.max(0, Math.round((ft || 0) * 12 + (inch || 0)));
  const adjRate = round2((ratePerFt || 0) * (1 + (difficultyPct || 0) / 100));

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
        <div className='flex flex-wrap items-end gap-2'>
          <div className='min-w-60 flex-1 space-y-1'>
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
        <div className='flex items-center justify-between gap-2'>
          <Text size='xs' variant='muted' className='font-medium uppercase tracking-wide'>
            Materials cost sheet
          </Text>
          <Button
            type='button'
            size='sm'
            variant='outline'
            onClick={() =>
              onCostItemsChange([
                ...costItems,
                {
                  description: '',
                  supplier: null,
                  cost: 0,
                  multiplier: 1,
                  markup_pct: 30,
                  notes: null,
                },
              ])
            }
          >
            <Plus />
            Add cost item
          </Button>
        </div>
        {costItems.map((c, i) => (
          <div
            key={i}
            className='grid grid-cols-2 items-end gap-2 border-b pb-2
              sm:grid-cols-[2fr_1.5fr_1fr_0.8fr_0.8fr_1fr_auto]'
          >
            <div className='space-y-1'>
              <Label className='text-xs'>Item</Label>
              <Input
                aria-label='Item'
                value={c.description}
                onChange={(e) => update(i, { description: e.target.value })}
                className='h-8'
              />
            </div>
            <div className='space-y-1'>
              <Label className='text-xs'>Supplier</Label>
              <SupplierCombobox
                suppliers={suppliers}
                value={c.supplier}
                onChange={(supplier) => update(i, { supplier })}
              />
            </div>
            <Num
              label='Cost ($)'
              value={c.cost}
              onChange={(n) => update(i, { cost: n })}
            />
            <Num
              label='Multiplier'
              value={c.multiplier}
              onChange={(n) => update(i, { multiplier: n })}
              step='0.1'
            />
            <Num
              label='Markup %'
              value={c.markup_pct}
              onChange={(n) => update(i, { markup_pct: n })}
              step='1'
            />
            <div className='space-y-1'>
              <Label className='text-xs'>Price</Label>
              <Text size='sm' className='flex h-8 items-center'>
                {money(costPrice(c) || 0)}
              </Text>
            </div>
            <Button
              type='button'
              size='icon'
              variant='outline'
              aria-label='Remove cost item'
              className='h-8 w-8 text-destructive hover:bg-destructive/10
                hover:text-destructive'
              onClick={() => onCostItemsChange(costItems.filter((_, j) => j !== i))}
            >
              <X />
            </Button>
          </div>
        ))}
        {costItems.length > 0 && (
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={!totalPrice}
            onClick={() =>
              onAddLine({
                description: 'Materials',
                quantity: 1,
                rate: totalPrice,
                amount: totalPrice,
                hide_rate: true,
              })
            }
          >
            <Plus />
            Add as Materials line
          </Button>
        )}
      </div>
    </div>
  );
}
