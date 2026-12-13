import { renderToBuffer, type DocumentProps } from '@react-pdf/renderer';
import { createElement, type ReactElement } from 'react';

import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';

import { InvoicePDF } from '@/components/invoicing/InvoicePDF';
import { buildInvoiceEmailHtml } from '@/lib/invoicing/email';
import { sendDocument } from '@/lib/invoicing/send-document';
import {
  businessInfo,
  etransferEmail,
  getSettings,
  logEmail,
  paidToward,
} from '@/lib/invoicing/server';
import { GST_NUMBER_MISSING } from '@/lib/invoicing/shared';
import type { Client, Invoice, InvoiceSnapshot, LineItem } from '@/types/database';
import { createAdminClient } from '@/utils/supabase/server-admin';

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: invoiceId } = await params;
  const supabase = createAdminClient();

  const { data: raw, error: invErr } = await supabase
    .from('invoices')
    .select('*, clients(*)')
    .eq('id', invoiceId)
    .single();

  if (invErr || !raw) {
    return NextResponse.json(
      { error: invErr?.message ?? 'Invoice not found' },
      { status: 404 }
    );
  }

  const invoice = raw as unknown as Invoice & { clients: Client };
  const client = invoice.clients;
  const lineItems = invoice.line_items as unknown as LineItem[];

  const settings = await getSettings(supabase);
  if (invoice.tax_rate > 0 && !settings.gst_number) {
    return NextResponse.json({ error: GST_NUMBER_MISSING }, { status: 400 });
  }

  const snapshot: InvoiceSnapshot = {
    invoice_number: invoice.invoice_number,
    issue_date: invoice.issue_date,
    subtotal: invoice.subtotal,
    tax_rate: invoice.tax_rate,
    tax_amount: invoice.tax_amount,
    total: invoice.total,
    notes: invoice.notes,
    line_items: lineItems,
    gst_exempt: invoice.gst_exempt,
    business: businessInfo(settings),
    // Invoice from an accepted quote: show the deposit paid and ask for the balance
    ...(invoice.quote_id && {
      due_date: invoice.due_date,
      paid: await paidToward(supabase, {
        quote_id: invoice.quote_id,
        invoice_id: invoice.id,
      }),
      etransfer_email: etransferEmail(settings),
    }),
    client: {
      name: client.name,
      email: client.email,
      phone: client.phone,
      address: client.address,
    },
  };

  const now = new Date().toISOString();
  const result = await sendDocument({
    renderPdf: () =>
      renderToBuffer(
        createElement(InvoicePDF, { snapshot }) as ReactElement<DocumentProps>
      ),
    bucket: 'donsfns_invoices',
    filePath: `invoices/${invoice.invoice_number}_${Date.now()}.pdf`,
    to: client.email,
    subject: `Invoice ${invoice.invoice_number} from Don's Fences & Services`,
    html: buildInvoiceEmailHtml(snapshot),
    attachmentName: `${invoice.invoice_number}.pdf`,
    log: { table: 'invoice_email_log', fk: { invoice_id: invoiceId }, snapshot },
    sentAt: now,
  });
  if (result.error) return NextResponse.json({ error: result.error }, { status: 500 });

  await supabase
    .from('invoices')
    .update({ status: 'sent', sent_at: now, updated_at: now })
    .eq('id', invoiceId);
  if (invoice.quote_id) {
    await logEmail(supabase, {
      job_id: invoice.job_id,
      invoice_id: invoiceId,
      kind: 'balance_request',
      recipient_email: client.email,
    });
  }

  revalidatePath(`/invoicing/invoices/${invoiceId}`);
  revalidatePath('/invoicing/invoices');

  return NextResponse.json({});
}
