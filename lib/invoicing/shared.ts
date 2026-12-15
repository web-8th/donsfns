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

// Send routes return this as the error; the send buttons match it to open a dialog
export const GST_NUMBER_MISSING =
  'Add your GST number in Settings before sending a document that charges GST.';

// shortcut: placeholder terms until Don sends the final wording
export const TERMS = {
  version: '2026-12-12',
  items: [
    'A deposit is due when you accept this quote. Materials are ordered once the deposit is received.',
    'This quote is valid for 30 days from the date it was sent.',
    'Don arranges the BC 1 Call utility locate. Please point out any known private lines (water, power, irrigation, septic) before work starts.',
    'The fence is built where the attached sketch shows. The owner is responsible for confirming property lines.',
    'There is no extra charge for hitting rock or hard digging.',
    'Any extra work you ask for is added as additional line items.',
    'If you cancel after materials have been brought in, a restocking fee covering return delivery and handling may be deducted from the deposit refund.',
    'The balance is due within 7 days of job completion, by Interac e-Transfer or cheque.',
    'Workmanship is guaranteed for 2 years.',
  ],
};

// 1446 -> "120 ft 6 in"
export function fmtLength(inches: number) {
  const ft = Math.floor(inches / 12);
  const inch = inches % 12;
  return inch ? `${ft} ft ${inch} in` : `${ft} ft`;
}

// 1250 -> "12.5 m"
export const fmtMetres = (cm: number) => `${+(cm / 100).toFixed(2)} m`;

export const qtyLabel = (li: LineItem) =>
  li.hide_rate
    ? ''
    : li.length_in
      ? fmtLength(li.length_in)
      : li.length_cm
        ? fmtMetres(li.length_cm)
        : String(li.quantity);

export const rateLabel = (li: LineItem) =>
  li.hide_rate
    ? ''
    : li.length_in
      ? `${money(li.rate)}/ft`
      : li.length_cm
        ? `${money(li.rate)}/m`
        : money(li.rate);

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

export const REMINDER_EVERY_DAYS = 3;
export const BALANCE_DUE_DAYS = 7;

/** What's still owed: never negative, rounded to the cent. */
export const owing = (amount: number, paid: number) =>
  Math.max(0, round2(Number(amount) - Number(paid)));

/** Due date (YYYY-MM-DD) a number of days after a date. */
export function addDays(isoDate: string, days: number) {
  const d = new Date(isoDate.slice(0, 10) + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Reminder due: never sent and `start` is 3+ days ago, or last one 3+ days ago. */
export function reminderDue(last: string | null, start: string, now = new Date()) {
  // 2 h slack so a cron that runs a little early still counts
  const cutoff = now.getTime() - (REMINDER_EVERY_DAYS * 24 - 2) * 36e5;
  return new Date(last ?? start).getTime() <= cutoff;
}

/**
 * Text Don can paste into a text message.
 * [PLACEHOLDER] wording pending from Don.
 */
export function paymentRequestText(p: {
  name: string;
  kind: 'deposit' | 'balance';
  number: string;
  amount: number;
  etransferEmail: string | null;
}) {
  const first = p.name.trim().split(/\s+/)[0];
  const what =
    p.kind === 'deposit'
      ? `deposit for quote ${p.number}`
      : `balance for invoice ${p.number}`;
  const how = p.etransferEmail
    ? `Please send it by Interac e-Transfer to ${p.etransferEmail} with "${p.number}" in the message, or by cheque.`
    : 'You can pay by Interac e-Transfer or cheque.';
  return `Hi ${first}, this is Don from Don's Fences. The ${what} is ${money(p.amount)}. ${how} Thanks!`;
}

/**
 * Each party's share of a job subtotal, rounded to the cent. When the rates add up to
 * 100%, the last party takes the leftover cent so the shares sum to the job exactly.
 */
export function splitAmounts(jobSubtotal: number, rates: number[]) {
  const amounts = rates.map((r) => round2(jobSubtotal * r));
  const total = rates.reduce((t, r) => t + r, 0);
  if (amounts.length && Math.abs(total - 1) < 1e-9) {
    const rest = round2(jobSubtotal - amounts.slice(0, -1).reduce((t, a) => t + a, 0));
    amounts[amounts.length - 1] = rest;
  }
  return amounts;
}

export const pct = (rate: number) => `${Math.round(rate * 10000) / 100}%`;

/** Subtotal label for a split party, e.g. "Your share (50% of $5420.50)". */
export const shareLabel = (s: { share_rate?: number; job_subtotal?: number }) =>
  s.share_rate && s.share_rate < 1 && s.job_subtotal != null
    ? `Your share (${pct(s.share_rate)} of ${money(s.job_subtotal)})`
    : undefined;
