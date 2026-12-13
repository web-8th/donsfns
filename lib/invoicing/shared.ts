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
