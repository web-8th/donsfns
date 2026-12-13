import type { Client, Invoice, InvoiceSnapshot, LineItem } from '@/types/database';

const cents = (n: number) => Math.round(n * 100);

const serializeItems = (items: LineItem[]) =>
  JSON.stringify(
    items.map((li) => ({
      description: li.description.trim(),
      quantity: li.quantity,
      rate: cents(li.rate),
      amount: cents(li.amount),
    }))
  );

// Shared by invoices and quotes: has the live document changed since its last send?
type Fields =
  | 'subtotal'
  | 'tax_amount'
  | 'total'
  | 'tax_rate'
  | 'issue_date'
  | 'notes'
  | 'line_items';
type Doc = Pick<Invoice, Fields> & { status: string; clients: Pick<Client, 'email'> };
type Snap = Pick<InvoiceSnapshot, Fields> & {
  client: Pick<InvoiceSnapshot['client'], 'email'>;
};

export function computeIsStale(invoice: Doc, snapshot: Snap | null): boolean {
  if (invoice.status === 'draft' || !snapshot) return false;
  return (
    cents(invoice.subtotal) !== cents(snapshot.subtotal) ||
    cents(invoice.tax_amount) !== cents(snapshot.tax_amount) ||
    cents(invoice.total) !== cents(snapshot.total) ||
    invoice.tax_rate !== snapshot.tax_rate ||
    invoice.issue_date !== snapshot.issue_date ||
    (invoice.notes ?? '') !== (snapshot.notes ?? '') ||
    invoice.clients.email !== snapshot.client.email ||
    serializeItems(invoice.line_items) !== serializeItems(snapshot.line_items)
  );
}
