import type { LineItem } from '@/types/database';
import { Text } from '@/components/Text';
import { Separator } from '@/components/ui/separator';
import { money, qtyLabel, rateLabel } from '@/lib/invoicing/shared';

interface Props {
  line_items: LineItem[];
  subtotal: number;
  tax_rate: number;
  tax_amount: number;
  total: number;
  gst_exempt?: boolean;
  // e.g. a split party's "Your share (50% of $X)"
  subtotalLabel?: string;
}

export function LineItemsSummary({
  line_items,
  subtotal,
  tax_rate,
  tax_amount,
  total,
  gst_exempt,
  subtotalLabel = 'Subtotal',
}: Props) {
  return (
    <>
      {/* Line items */}
      <div className='overflow-x-auto rounded-md border'>
        <div className='min-w-[540px]'>
          <div
            className='grid grid-cols-[3fr_1fr_1.5fr_1.5fr] bg-muted/50 px-4 py-2.5
              text-xs font-medium uppercase tracking-wide text-muted-foreground'
          >
            <Text as='span' size='xs'>
              Description
            </Text>
            <Text as='span' size='xs' className='text-right'>
              Qty
            </Text>
            <Text as='span' size='xs' className='text-right'>
              Rate
            </Text>
            <Text as='span' size='xs' className='text-right'>
              Amount
            </Text>
          </div>
          {line_items.map((item, i) => (
            <div
              key={i}
              className='grid grid-cols-[3fr_1fr_1.5fr_1.5fr] border-t px-4 py-3'
            >
              <Text as='span' size='sm'>
                {item.description}
              </Text>
              <Text as='span' size='sm' className='text-right'>
                {qtyLabel(item)}
              </Text>
              <Text as='span' size='sm' className='text-right'>
                {rateLabel(item)}
              </Text>
              <Text as='span' size='sm' className='text-right font-medium'>
                ${item.amount.toFixed(2)}
              </Text>
            </div>
          ))}
        </div>
      </div>

      {/* Totals */}
      <div className='flex justify-end'>
        <div className='w-64 space-y-2 rounded-md border p-4'>
          <div className='flex justify-between'>
            <Text as='span' size='sm' variant='muted'>
              {subtotalLabel}
            </Text>
            <Text as='span' size='sm'>
              ${subtotal.toFixed(2)}
            </Text>
          </div>
          {(gst_exempt || tax_rate > 0) && (
            <div className='flex justify-between'>
              <Text as='span' size='sm' variant='muted'>
                {gst_exempt ? 'GST' : `GST (${(tax_rate * 100).toFixed(0)}%)`}
              </Text>
              <Text as='span' size='sm'>
                {gst_exempt ? 'Exempt' : money(tax_amount)}
              </Text>
            </div>
          )}
          <Separator />
          <div className='flex justify-between font-semibold'>
            <Text as='span' size='sm'>
              Total
            </Text>
            <Text as='span' size='sm'>
              ${total.toFixed(2)}
            </Text>
          </div>
        </div>
      </div>
    </>
  );
}
