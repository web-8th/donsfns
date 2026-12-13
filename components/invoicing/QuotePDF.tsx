import { Image, Page, Text, View } from '@react-pdf/renderer';

import type { QuoteSnapshot } from '@/types/database';

import { shareLabel } from '@/lib/invoicing/shared';

import { brand, DocumentPDF, fmt, fmtDate, PDFFooter, styles } from './InvoicePDF';

export type Signature = { name: string; at: string };
export type SketchImage = { url: string; name: string; width: number; height: number };

// Letter page content box (612 x 792 pt minus 48 pt padding), less room for title and footer
const MAX_W = 516;
const MAX_H = 600;

/** Bottom-right sign-off box. Unsigned: a blank line for the customer. */
export function SignatureStamp({
  signature,
  number,
}: {
  signature?: Signature;
  number: string;
}) {
  return (
    <View
      style={{
        position: 'absolute',
        right: 8,
        bottom: 8,
        width: 190,
        padding: 8,
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: brand.dark,
      }}
    >
      <Text style={{ fontSize: 7, color: brand.mid, letterSpacing: 0.5 }}>
        FENCE LINE APPROVED · {number}
      </Text>
      <Text style={{ fontSize: 11, fontFamily: 'Helvetica-Bold', marginTop: 4 }}>
        {signature?.name ?? ' '}
      </Text>
      <Text style={{ fontSize: 8, color: brand.mid, marginTop: 2 }}>
        {signature
          ? `Signed electronically ${fmtDate(signature.at)}`
          : 'Signature / date'}
      </Text>
    </View>
  );
}

/**
 * Quote PDF: the shared document layout, then one page per image sketch with the
 * sign-off stamped on its bottom-right corner, then the terms and signature.
 * PDF sketches are merged in afterwards (lib/invoicing/quote-pdf.ts).
 */
export function QuotePDF({
  snapshot,
  sketches = [],
  signature,
}: {
  snapshot: QuoteSnapshot;
  sketches?: SketchImage[];
  signature?: Signature;
}) {
  return (
    <DocumentPDF
      snapshot={snapshot}
      title='QUOTE'
      number={snapshot.quote_number}
      subtotalLabel={shareLabel(snapshot)}
      partyLabel='Quote For'
      totalLabel='Total'
      metaRows={[{ label: 'Valid Until', value: fmtDate(snapshot.expires_at) }]}
      totalsRows={[
        { label: 'Deposit due on acceptance', value: fmt(snapshot.deposit_amount) },
      ]}
    >
      {sketches.map((sk) => {
        const scale = Math.min(MAX_W / sk.width, MAX_H / sk.height);
        const w = sk.width * scale;
        const h = sk.height * scale;
        return (
          <Page key={sk.url} size='LETTER' style={styles.page}>
            <Text style={[styles.clientName, { marginBottom: 8 }]}>
              Fence sketch: {sk.name}
            </Text>
            <View style={{ width: w, height: h, position: 'relative' }}>
              {/* eslint-disable-next-line jsx-a11y/alt-text */}
              <Image src={sk.url} style={{ width: w, height: h }} />
              <SignatureStamp signature={signature} number={snapshot.quote_number} />
            </View>
            <PDFFooter />
          </Page>
        );
      })}

      <Page size='LETTER' style={styles.page}>
        <Text style={[styles.clientName, { marginBottom: 8 }]}>Terms</Text>
        {snapshot.terms.items.map((t, i) => (
          <Text key={i} style={[styles.notesText, { marginBottom: 3 }]}>
            {i + 1}. {t}
          </Text>
        ))}
        <Text style={[styles.clientDetail, { marginTop: 6 }]}>
          Terms version {snapshot.terms.version}
        </Text>
        <View style={[styles.notesBlock, { borderColor: brand.dark }]} wrap={false}>
          {signature ? (
            <>
              <Text style={styles.notesLabel}>Accepted and signed electronically</Text>
              <Text style={styles.clientName}>{signature.name}</Text>
              <Text style={styles.clientDetail}>{fmtDate(signature.at)}</Text>
              <Text style={styles.clientDetail}>
                By signing, the customer accepted this quote, the fence sketch and the
                terms above.
              </Text>
            </>
          ) : (
            <Text style={styles.notesText}>
              Accept this quote online using the link in your email.
            </Text>
          )}
        </View>
        <PDFFooter />
      </Page>
    </DocumentPDF>
  );
}
