'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';

import type { JobCostItem, LineItem, Supplier } from '@/types/database';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { costPrice, fmtLength, fmtMetres, money, round2 } from '@/lib/invoicing/shared';
import { cn } from '@/lib/utils';

import { FenceTypeCombobox, OTHER, PER_FOOT } from './FenceTypeCombobox';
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
  // Chain link and rail fencing are priced per foot, other fence types per metre
  const [unit, setUnit] = useState<'ft' | 'm'>('ft');
  const [ft, setFt] = useState(0);
  const [inch, setInch] = useState(0);
  const [metres, setMetres] = useState(0);
  const [ratePerFt, setRatePerFt] = useState(40);
  const [ratePerM, setRatePerM] = useState(130);
  // Extra labour for a hard site: slope, rocky ground, tight access, roots…
  const [difficultyPct, setDifficultyPct] = useState(30);
  // Fence type from the list, or Other with Don's own description
  const [fenceType, setFenceType] = useState<string | null>(null);
  const [otherDesc, setOtherDesc] = useState('');
  const fenceName = fenceType === OTHER ? otherDesc.trim() : (fenceType ?? '');
  // Customer line, e.g. "Labour - Cedar panels"
  const lineDesc = fenceName && `Labour - ${fenceName}`;
  // Cost sheet item type, same list; its line reads "Materials - Cedar panels"
  const [costType, setCostType] = useState<string | null>(null);
  const [costOther, setCostOther] = useState('');
  const costName = costType === OTHER ? costOther.trim() : (costType ?? '');
  const itemDesc = costName && `Materials - ${costName}`;
  // The cost item being filled in; cleared after each add
  const [entry, setEntry] = useState<JobCostItem>(BLANK_COST);
  const set = (patch: Partial<JobCostItem>) =>
    setEntry((prev) => ({ ...prev, ...patch }));
  const entryPrice = round2(costPrice(entry) || 0);
  const lengthIn = Math.max(0, Math.round((ft || 0) * 12 + (inch || 0)));
  const lengthCm = Math.max(0, Math.round((metres || 0) * 100));
  const hasLength = unit === 'ft' ? !!lengthIn : !!lengthCm;
  const adjRate = round2(
    ((unit === 'ft' ? ratePerFt : ratePerM) || 0) * (1 + (difficultyPct || 0) / 100)
  );

  function addLengthLine() {
    const description = lineDesc.trim();
    if (unit === 'ft') {
      onAddLine({
        description,
        quantity: lengthIn / 12,
        rate: adjRate,
        amount: round2((lengthIn / 12) * adjRate),
        length_in: lengthIn,
      });
    } else {
      onAddLine({
        description,
        quantity: lengthCm / 100,
        rate: adjRate,
        amount: round2((lengthCm / 100) * adjRate),
        length_cm: lengthCm,
      });
    }
  }

  function addEntry() {
    const description = itemDesc;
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
    setCostType(null);
    setCostOther('');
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
        <div className='flex items-center justify-between gap-2'>
          <Text size='xs' variant='muted' className='font-medium uppercase tracking-wide'>
            Price by length
          </Text>
          <ToggleGroup
            type='single'
            variant='outline'
            size='sm'
            value={unit}
            onValueChange={(v) => v && setUnit(v as 'ft' | 'm')}
            aria-label='Length unit'
          >
            <ToggleGroupItem value='ft' className='px-3 text-xs'>
              Per ft
            </ToggleGroupItem>
            <ToggleGroupItem value='m' className='px-3 text-xs'>
              Per metre
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
        <div
          key={unit}
          className={cn(
            'grid grid-cols-2 gap-2',
            unit === 'ft' ? 'sm:grid-cols-5' : 'sm:grid-cols-4'
          )}
        >
          {unit === 'ft' ? (
            <>
              <Num label='Feet' value={ft} onChange={setFt} step='1' />
              <Num label='Inches' value={inch} onChange={setInch} step='1' />
              <Num label='Rate per ft ($)' value={ratePerFt} onChange={setRatePerFt} />
            </>
          ) : (
            <>
              <Num label='Metres' value={metres} onChange={setMetres} step='0.01' />
              <Num label='Rate per m ($)' value={ratePerM} onChange={setRatePerM} />
            </>
          )}
          <Num
            label='Site difficulty (+%)'
            value={difficultyPct}
            onChange={setDifficultyPct}
            step='1'
          />
          <div className='space-y-1'>
            <Label className='text-xs'>Adjusted rate</Label>
            <Text size='sm' className='flex h-8 items-center'>
              {money(adjRate)}/{unit}
            </Text>
          </div>
        </div>
        <div className='grid gap-2 sm:grid-cols-2'>
          <div className='space-y-1'>
            <Label className='text-xs'>Line description</Label>
            <FenceTypeCombobox
              value={fenceType}
              onChange={(type, typed) => {
                setFenceType(type);
                if (type === OTHER) setOtherDesc(typed || otherDesc);
                // Chain link and rail fencing are priced per foot, the rest per metre
                else setUnit(PER_FOOT.includes(type) ? 'ft' : 'm');
              }}
            />
          </div>
          {fenceType === OTHER && (
            <div className='space-y-1'>
              <Label htmlFor='len-desc' className='text-xs'>
                Describe the fencing
              </Label>
              <Input
                id='len-desc'
                value={otherDesc}
                onChange={(e) => setOtherDesc(e.target.value)}
                placeholder='e.g. Vinyl privacy fence'
                autoFocus
                className='h-8'
              />
            </div>
          )}
        </div>
        <div className='flex justify-end border-t pt-2'>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={!hasLength || !lineDesc}
            onClick={addLengthLine}
          >
            <Plus />
            Add{' '}
            {!hasLength
              ? 'length'
              : unit === 'ft'
                ? fmtLength(lengthIn)
                : fmtMetres(lengthCm)}{' '}
            line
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
            <Label className='text-xs'>Item</Label>
            <FenceTypeCombobox
              value={costType}
              onChange={(type, typed) => {
                setCostType(type);
                if (type === OTHER) setCostOther(typed || costOther);
              }}
            />
            {costType === OTHER && (
              <Input
                aria-label='Describe the materials'
                value={costOther}
                onChange={(e) => setCostOther(e.target.value)}
                placeholder='e.g. Vinyl privacy fence'
                autoFocus
                className='h-8'
              />
            )}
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
            disabled={!itemDesc || !entryPrice}
            onClick={addEntry}
          >
            <Plus />
            Add {itemDesc || 'item'} line
          </Button>
        </div>
      </div>
    </div>
  );
}
