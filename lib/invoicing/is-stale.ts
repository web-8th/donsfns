import type { Client, Invoice, InvoiceSnapshot, LineItem } from '@/types/database';

const cents = (n: number) => Math.round(n * 100);

const serializeItems = (items: LineItem[]) =>
  JSON.stringify(
    items.map((li) => ({
      description: li.description.trim(),
      quantity: li.quantity,
      rate: cents(li.rate),
      amount: cents(li.amount),
      length_in: li.length_in ?? null,
      // Only when set, so lines sent before metres existed don't read as changed
      ...(li.length_cm ? { length_cm: li.length_cm } : {}),
      hide_rate: !!li.hide_rate,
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
// gst_exempt and sketches are optional: older snapshots and invoices don't have them
type Extra = { gst_exempt?: boolean; sketches?: { path: string }[] };
type Doc = Pick<Invoice, Fields> &
  Extra & { status: string; clients: Pick<Client, 'email'> };
type Snap = Pick<InvoiceSnapshot, Fields> &
  Extra & { client: Pick<InvoiceSnapshot['client'], 'email'> };

const paths = (s?: { path: string }[]) => JSON.stringify((s ?? []).map((x) => x.path));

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
    serializeItems(invoice.line_items) !== serializeItems(snapshot.line_items) ||
    !!invoice.gst_exempt !== !!snapshot.gst_exempt ||
    paths(invoice.sketches) !== paths(snapshot.sketches)
  );
}
