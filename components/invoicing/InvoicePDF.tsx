import { Document, Link, Page, StyleSheet, Text, View } from '@react-pdf/renderer';

import type { InvoiceSnapshot } from '@/types/database';
import { owing, qtyLabel, rateLabel } from '@/lib/invoicing/shared';

export const brand = {
  dark: '#3d3126',
  mid: '#8a7f6e',
  light: '#f5ede3',
  cream: '#fdf9f4',
  border: '#d4c9b8',
};

export const styles = StyleSheet.create({
  page: {
    fontFamily: 'Helvetica',
    fontSize: 10,
    color: brand.dark,
    backgroundColor: brand.cream,
    padding: 48,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 32,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: brand.border,
  },
  companyName: {
    fontSize: 18,
    fontFamily: 'Helvetica-Bold',
    color: brand.dark,
    letterSpacing: 0.5,
  },
  companyTagline: {
    fontSize: 9,
    color: brand.mid,
    marginTop: 2,
  },
  invoiceLabel: {
    fontSize: 22,
    fontFamily: 'Helvetica-Bold',
    color: brand.dark,
    letterSpacing: 1,
    textAlign: 'right',
  },
  invoiceNumber: {
    fontSize: 10,
    color: brand.mid,
    textAlign: 'right',
    marginTop: 4,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 28,
  },
  billToLabel: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: brand.mid,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  clientName: {
    fontSize: 11,
    fontFamily: 'Helvetica-Bold',
    color: brand.dark,
    marginBottom: 3,
  },
  clientDetail: {
    fontSize: 9,
    color: brand.mid,
    marginBottom: 2,
  },
  dateBlock: {
    alignItems: 'flex-end',
  },
  dateLabel: {
    fontSize: 8,
    color: brand.mid,
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  dateValue: {
    fontSize: 10,
    fontFamily: 'Helvetica-Bold',
    color: brand.dark,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: brand.dark,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginBottom: 0,
  },
  tableHeaderText: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 8,
    color: brand.light,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: brand.border,
  },
  tableRowAlt: {
    backgroundColor: brand.light,
  },
  colDesc: { flex: 4 },
  colQty: { flex: 1, textAlign: 'right' },
  colRate: { flex: 1.5, textAlign: 'right' },
  colAmount: { flex: 1.5, textAlign: 'right' },
  cellText: {
    fontSize: 9,
    color: brand.dark,
  },
  totalsBlock: {
    alignSelf: 'flex-end',
    width: 220,
    marginTop: 16,
    borderTopWidth: 1,
    borderTopColor: brand.border,
    paddingTop: 12,
  },
  totalsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  totalsLabel: {
    fontSize: 9,
    color: brand.mid,
  },
  totalsValue: {
    fontSize: 9,
    color: brand.dark,
    fontFamily: 'Helvetica-Bold',
  },
  totalFinalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: brand.dark,
  },
  totalFinalLabel: {
    fontSize: 11,
    fontFamily: 'Helvetica-Bold',
    color: brand.dark,
  },
  totalFinalValue: {
    fontSize: 11,
    fontFamily: 'Helvetica-Bold',
    color: brand.dark,
  },
  notesBlock: {
    marginTop: 32,
    padding: 14,
    borderWidth: 1,
    borderColor: brand.border,
    backgroundColor: brand.light,
  },
  notesLabel: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: brand.mid,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  notesText: {
    fontSize: 9,
    color: brand.dark,
    lineHeight: 1.6,
  },
  footer: {
    position: 'absolute',
    bottom: 32,
    left: 48,
    right: 48,
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    borderTopWidth: 1,
    borderTopColor: brand.border,
    paddingTop: 10,
  },
  footerText: {
    fontSize: 8,
    color: brand.mid,
  },
});

export function fmt(n: number) {
  return `$${Number(n).toFixed(2)}`;
}

export function fmtDate(d: string) {
  return new Date(d.length === 10 ? d + 'T00:00:00' : d).toLocaleDateString('en-CA', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function PDFFooter() {
  return (
    <View style={styles.footer} fixed>
      <Text style={styles.footerText}>Don&apos;s Fences & Services · </Text>
      <Link src='https://maps.google.com/?q=67+Enderby+Mabel+Lk+Rd+Enderby+BC+V0E+1V4'>
        <Text style={styles.footerText}>67 Enderby Mabel Lk Rd, Enderby, BC V0E 1V4</Text>
      </Link>
      <Text style={styles.footerText}> · </Text>
      <Link src='https://donsfences.ca'>
        <Text style={styles.footerText}>donsfences.ca</Text>
      </Link>
      <Text style={styles.footerText}> · Thank you for your business</Text>
    </View>
  );
}

/** Fields every document PDF (invoice, quote) needs. */
export type DocumentPDFData = Omit<InvoiceSnapshot, 'invoice_number'>;

interface DocumentPDFProps {
  snapshot: DocumentPDFData;
  title: string;
  number: string;
  partyLabel: string;
  totalLabel: string;
  // e.g. a split party's "Your share (50% of $X)"
  subtotalLabel?: string;
  // Extra rows under the issue date (e.g. "Valid until") and under the total (e.g. deposit)
  metaRows?: { label: string; value: string }[];
  totalsRows?: { label: string; value: string }[];
  // Extra pages or sections after the totals (e.g. quote terms)
  children?: React.ReactNode;
}

export function InvoicePDF({ snapshot }: { snapshot: InvoiceSnapshot }) {
  return (
    <DocumentPDF
      snapshot={snapshot}
      title='INVOICE'
      number={snapshot.invoice_number}
      partyLabel='Bill To'
      totalLabel={snapshot.paid != null ? 'Total' : 'Total Due'}
      metaRows={
        snapshot.due_date
          ? [{ label: 'Due Date', value: fmtDate(snapshot.due_date) }]
          : []
      }
      totalsRows={
        snapshot.paid != null
          ? [
              { label: 'Paid', value: `-${fmt(snapshot.paid)}` },
              { label: 'Balance Due', value: fmt(owing(snapshot.total, snapshot.paid)) },
            ]
          : []
      }
    />
  );
}

/** Shared PDF layout: header, client block, line items, totals, notes, footer. */
export function DocumentPDF({
  snapshot,
  title,
  number,
  partyLabel,
  totalLabel,
  subtotalLabel = 'Subtotal',
  metaRows = [],
  totalsRows = [],
  children,
}: DocumentPDFProps) {
  const business = snapshot.business;
  const { issue_date, line_items, subtotal, tax_rate, tax_amount, total, notes, client } =
    snapshot;

  const taxPct = tax_rate ? (tax_rate * 100).toFixed(0) : '0';

  return (
    <Document>
      <Page size='LETTER' style={styles.page}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.companyName}>Don&apos;s Fences & Services</Text>
            <Link src='https://maps.google.com/?q=67+Enderby+Mabel+Lk+Rd+Enderby+BC+V0E+1V4'>
              <Text style={styles.companyTagline}>
                67 Enderby Mabel Lk Rd, Enderby, BC V0E 1V4
              </Text>
            </Link>
            <Link src='https://donsfences.ca'>
              <Text style={styles.companyTagline}>donsfences.ca</Text>
            </Link>
            {[business?.phone, business?.email].filter(Boolean).map((v) => (
              <Text key={v} style={styles.companyTagline}>
                {v}
              </Text>
            ))}
            {business?.gst_number && tax_rate > 0 && (
              <Text style={styles.companyTagline}>GST #{business.gst_number}</Text>
            )}
          </View>
          <View>
            <Text style={styles.invoiceLabel}>{title}</Text>
            <Text style={styles.invoiceNumber}>{number}</Text>
          </View>
        </View>

        {/* Bill to + Date */}
        <View style={styles.metaRow}>
          <View>
            <Text style={styles.billToLabel}>{partyLabel}</Text>
            <Text style={styles.clientName}>{client.name}</Text>
            {client.address && <Text style={styles.clientDetail}>{client.address}</Text>}
            <Text style={styles.clientDetail}>{client.email}</Text>
            {client.phone && <Text style={styles.clientDetail}>{client.phone}</Text>}
          </View>
          <View style={styles.dateBlock}>
            <Text style={styles.dateLabel}>Issue Date</Text>
            <Text style={styles.dateValue}>{fmtDate(issue_date)}</Text>
            {metaRows.map((r) => (
              <View key={r.label} style={{ alignItems: 'flex-end', marginTop: 8 }}>
                <Text style={styles.dateLabel}>{r.label}</Text>
                <Text style={styles.dateValue}>{r.value}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Line items table */}
        <View style={styles.tableHeader}>
          <Text style={[styles.tableHeaderText, styles.colDesc]}>Description</Text>
          <Text style={[styles.tableHeaderText, styles.colQty]}>Qty</Text>
          <Text style={[styles.tableHeaderText, styles.colRate]}>Rate</Text>
          <Text style={[styles.tableHeaderText, styles.colAmount]}>Amount</Text>
        </View>
        {line_items.map((item, i) => (
          <View
            key={i}
            style={[styles.tableRow, i % 2 === 1 ? styles.tableRowAlt : {}]}
            wrap={false}
          >
            <Text style={[styles.cellText, styles.colDesc]}>{item.description}</Text>
            <Text style={[styles.cellText, styles.colQty]}>{qtyLabel(item)}</Text>
            <Text style={[styles.cellText, styles.colRate]}>{rateLabel(item)}</Text>
            <Text style={[styles.cellText, styles.colAmount]}>{fmt(item.amount)}</Text>
          </View>
        ))}

        {/* Totals */}
        <View style={styles.totalsBlock}>
          <View style={styles.totalsRow}>
            <Text style={styles.totalsLabel}>{subtotalLabel}</Text>
            <Text style={styles.totalsValue}>{fmt(subtotal)}</Text>
          </View>
          {snapshot.gst_exempt ? (
            <View style={styles.totalsRow}>
              <Text style={styles.totalsLabel}>GST</Text>
              <Text style={styles.totalsValue}>Exempt</Text>
            </View>
          ) : (
            tax_rate != null &&
            tax_rate > 0 && (
              <View style={styles.totalsRow}>
                <Text style={styles.totalsLabel}>GST ({taxPct}%)</Text>
                <Text style={styles.totalsValue}>{fmt(tax_amount)}</Text>
              </View>
            )
          )}
          <View style={styles.totalFinalRow}>
            <Text style={styles.totalFinalLabel}>{totalLabel}</Text>
            <Text style={styles.totalFinalValue}>{fmt(total)}</Text>
          </View>
          {totalsRows.map((r) => (
            <View key={r.label} style={[styles.totalsRow, { marginTop: 6 }]}>
              <Text style={styles.totalsLabel}>{r.label}</Text>
              <Text style={styles.totalsValue}>{r.value}</Text>
            </View>
          ))}
        </View>

        {/* Notes */}
        {notes && (
          <View style={styles.notesBlock}>
            <Text style={styles.notesLabel}>Notes</Text>
            <Text style={styles.notesText}>{notes}</Text>
          </View>
        )}

        <PDFFooter />
      </Page>
      {children}
    </Document>
  );
}
