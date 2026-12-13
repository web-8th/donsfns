// Client-safe helpers shared by invoices and quotes (admin pages, public pages, API routes).
import type { LineItem } from '@/types/database';

export const round2 = (n: number) => Math.round(n * 100) / 100;

export const money = (n: number) => `$${Number(n).toFixed(2)}`;

/** Subtotal, tax and total for a document, rounded to the cent. */
export function computeTotals(items: Pick<LineItem, 'amount'>[], taxRate: number) {
  const subtotal = round2(items.reduce((s, li) => s + (Number(li.amount) || 0), 0));
  const tax_amount = round2(subtotal * taxRate);
  return { subtotal, tax_amount, total: round2(subtotal + tax_amount) };
}

export const QUOTE_EXPIRY_DAYS = 30;
export const DEFAULT_TAX_PCT = 5;

// shortcut: placeholder terms until Don sends the final wording and warranty length
export const TERMS = {
  version: 'PLACEHOLDER-2026-12-12',
  items: [
    '[PLACEHOLDER: final terms pending from Don]',
    'A deposit is due when you accept this quote. Materials are ordered once the deposit is received.',
    'This quote is valid for 30 days from the date it was sent.',
    'Don arranges the BC 1 Call utility locate. Please point out any known private lines (water, power, irrigation, septic) before work starts.',
    'The fence is built where the attached sketch shows. The owner is responsible for confirming property lines.',
    'There is no extra charge for hitting rock or hard digging.',
    'Any extra work you ask for is added as additional line items.',
    'If you cancel after materials have been brought in, a restocking fee covering return delivery and handling may be deducted from the deposit refund.',
    'The balance is due within 7 days of job completion, by Interac e-Transfer or cheque.',
    'Workmanship is guaranteed for [WARRANTY_YEARS] years.',
  ],
};

// 1446 -> "120 ft 6 in"
export function fmtLength(inches: number) {
  const ft = Math.floor(inches / 12);
  const inch = inches % 12;
  return inch ? `${ft} ft ${inch} in` : `${ft} ft`;
}

export const qtyLabel = (li: LineItem) =>
  li.hide_rate ? '' : li.length_in ? fmtLength(li.length_in) : String(li.quantity);

export const rateLabel = (li: LineItem) =>
  li.hide_rate ? '' : li.length_in ? `${money(li.rate)}/ft` : money(li.rate);

// GST/HST number: 9-digit Business Number + RT + 4-digit account, e.g. 123456789 RT0001
export function normalizeGstNumber(v: string): string | null {
  const m = v.trim().match(/^(\d{9})\s?RT(\d{4})$/i);
  return m ? `${m[1]} RT${m[2]}` : null;
}

export const costPrice = (c: { cost: number; multiplier: number; markup_pct: number }) =>
  round2(c.cost * c.multiplier * (1 + c.markup_pct / 100));

export const DECLINE_REASONS = [
  'Too expensive',
  'Went with someone else',
  'Project cancelled / postponed',
  'Other',
] as const;
