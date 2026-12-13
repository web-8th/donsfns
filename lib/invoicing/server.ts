// Server-only helpers for quotes: settings, numbering, snapshots, PDFs.
import { renderToBuffer, type DocumentProps } from '@react-pdf/renderer';
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import { createElement, type ReactElement } from 'react';
import { Resend } from 'resend';

import { QuotePDF, type Signature } from '@/components/invoicing/QuotePDF';
import { buildDonNoticeHtml } from '@/lib/invoicing/quote-email';
import { round2, TERMS } from '@/lib/invoicing/shared';
import type {
  BusinessSettings,
  Client,
  EmailKind,
  Quote,
  QuoteSnapshot,
  Sketch,
} from '@/types/database';
import { createAdminClient } from '@/utils/supabase/server-admin';

type DB = ReturnType<typeof createAdminClient>;

export const QUOTES_BUCKET = 'donsfns_quotes';

export async function getSettings(db: DB): Promise<BusinessSettings> {
  const { data } = await db
    .from('business_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();
  return {
    gst_number: data?.gst_number ?? null,
    etransfer_email: data?.etransfer_email ?? null,
    phone: data?.phone ?? null,
    email: data?.email ?? null,
    notify_email: data?.notify_email ?? true,
  };
}

export const businessInfo = (s: BusinessSettings) => ({
  gst_number: s.gst_number,
  phone: s.phone,
  email: s.email,
});

export const GST_NUMBER_MISSING =
  'Add your GST number in Settings before sending a document that charges GST.';

/** Next document number for the year, e.g. INV-2026-004 or Q-2026-012. */
export async function nextNumber(db: DB, table: 'invoices' | 'quotes') {
  const col = table === 'invoices' ? 'invoice_number' : 'quote_number';
  const prefix = `${table === 'invoices' ? 'INV' : 'Q'}-${new Date().getFullYear()}-`;
  const { data } = await db
    .from(table)
    .select(col)
    .like(col, `${prefix}%`)
    .order(col, { ascending: false })
    .limit(1);
  const last = (data as Record<string, string>[] | null)?.[0]?.[col];
  const seq = last ? parseInt(last.split('-')[2] ?? '0') + 1 : 1;
  return `${prefix}${String(seq).padStart(3, '0')}`;
}

export async function signSketches(db: DB, sketches: Sketch[]) {
  if (!sketches.length) return [];
  const { data } = await db.storage.from(QUOTES_BUCKET).createSignedUrls(
    sketches.map((s) => s.path),
    3600
  );
  return sketches.map((s, i) => ({ ...s, url: data?.[i]?.signedUrl ?? '' }));
}

/** What the customer sees and signs. Customer fields only: never the cost sheet. */
export function buildQuoteSnapshot(
  quote: Quote & { clients: Client },
  sketches: Sketch[],
  settings: BusinessSettings,
  expires_at: string
): QuoteSnapshot {
  const c = quote.clients;
  return {
    quote_number: quote.quote_number,
    issue_date: quote.issue_date,
    subtotal: quote.subtotal,
    tax_rate: quote.tax_rate,
    tax_amount: quote.tax_amount,
    total: quote.total,
    deposit_amount: round2(quote.total * quote.deposit_rate),
    expires_at,
    notes: quote.notes,
    line_items: quote.line_items,
    gst_exempt: quote.gst_exempt,
    ...(Number(quote.share_rate) < 1 && {
      share_rate: Number(quote.share_rate),
      job_subtotal: round2(quote.line_items.reduce((t, li) => t + Number(li.amount), 0)),
    }),
    sketches,
    terms: TERMS,
    business: businessInfo(settings),
    client: { name: c.name, email: c.email, phone: c.phone, address: c.address },
  };
}

const DARK = rgb(0x3d / 255, 0x31 / 255, 0x26 / 255);
const MID = rgb(0x8a / 255, 0x7f / 255, 0x6e / 255);

/** Same sign-off box as SignatureStamp, drawn on a page of an uploaded PDF sketch. */
function stampPage(
  page: PDFPage,
  fonts: { regular: PDFFont; bold: PDFFont },
  number: string,
  signature?: Signature
) {
  const { width } = page.getSize();
  const [w, h] = [190, 50];
  const [x, y] = [width - w - 12, 12];
  page.drawRectangle({
    x,
    y,
    width: w,
    height: h,
    color: rgb(1, 1, 1),
    borderColor: DARK,
    borderWidth: 1,
  });
  const text = (t: string, dy: number, size: number, font: PDFFont, color = MID) =>
    page.drawText(t, { x: x + 8, y: y + dy, size, font, color });
  text(`FENCE LINE APPROVED · ${number}`, h - 14, 7, fonts.regular);
  text(signature?.name ?? '', h - 29, 11, fonts.bold, DARK);
  text(
    signature
      ? `Signed electronically ${new Date(signature.at).toLocaleDateString('en-CA', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        })}`
      : 'Signature / date',
    8,
    8,
    fonts.regular
  );
}

/**
 * Quote PDF with every sketch stamped bottom-right: image sketches are laid out by
 * QuotePDF; uploaded PDF sketches are merged in here, before the terms page.
 */
export async function renderQuotePdf(
  db: DB,
  snapshot: QuoteSnapshot,
  signature?: Signature
): Promise<Buffer> {
  const images = (await signSketches(db, snapshot.sketches))
    .filter((s) => s.type.startsWith('image/') && s.width && s.height)
    .map((s) => ({ url: s.url, name: s.name, width: s.width!, height: s.height! }));
  const base = await renderToBuffer(
    createElement(QuotePDF, {
      snapshot,
      sketches: images,
      signature,
    }) as ReactElement<DocumentProps>
  );
  const pdfSketches = snapshot.sketches.filter((s) => s.type === 'application/pdf');
  if (!pdfSketches.length) return base;
  const files: ArrayBuffer[] = [];
  for (const sk of pdfSketches) {
    const { data } = await db.storage.from(QUOTES_BUCKET).download(sk.path);
    if (!data) throw new Error(`Sketch ${sk.name} is missing`);
    files.push(await data.arrayBuffer());
  }
  return mergeStampedSketches(base, files, snapshot.quote_number, signature);
}

/** Inserts every page of each PDF sketch before the last (terms) page, stamped. */
export async function mergeStampedSketches(
  base: Uint8Array,
  sketchPdfs: ArrayBuffer[],
  number: string,
  signature?: Signature
): Promise<Buffer> {
  const out = await PDFDocument.load(base);
  const fonts = {
    regular: await out.embedFont(StandardFonts.Helvetica),
    bold: await out.embedFont(StandardFonts.HelveticaBold),
  };
  for (const bytes of sketchPdfs) {
    const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
    for (const page of await out.copyPages(src, src.getPageIndices())) {
      stampPage(page, fonts, number, signature);
      out.insertPage(out.getPageCount() - 1, page);
    }
  }
  return Buffer.from(await out.save());
}

export const siteUrl = () => process.env.SITE_URL ?? 'https://donsfences.ca';

export async function sendEmail(
  to: string,
  subject: string,
  html: string,
  attachments?: { filename: string; content: Buffer }[]
) {
  const resend = new Resend(process.env.RESEND_API_KEY);
  const from = `Don's Fences & Services <${process.env.FROM_EMAIL ?? 'donsfences@web8th.com'}>`;
  return resend.emails.send({ from, to, subject, html, attachments });
}

/**
 * Adds an item to Don's activity feed and, if enabled in Settings, emails him a
 * heads-up with a link to the admin. Pass email: false when he's emailed separately.
 */
export async function logActivity(
  db: DB,
  a: {
    job_id: string;
    quote_id?: string;
    invoice_id?: string;
    type: string;
    message: string;
  },
  opts: { email?: boolean } = {}
) {
  await db.from('activity').insert(a);
  const to = process.env.TO_EMAIL;
  if (opts.email === false || !to || !(await getSettings(db)).notify_email) return;
  const path = a.quote_id ? `quotes/${a.quote_id}` : `invoices/${a.invoice_id}`;
  const { error } = await sendEmail(
    to,
    a.message,
    buildDonNoticeHtml(a.message, `${siteUrl()}/invoicing/${path}`)
  );
  if (error) console.error('Activity email failed:', error.message);
}

/** Where customers send e-Transfers: Settings, else the ETRANSFER_EMAIL env var. */
export const etransferEmail = (s: BusinessSettings) =>
  s.etransfer_email || process.env.ETRANSFER_EMAIL || null;

export const ETRANSFER_MISSING =
  'Add your e-Transfer email in Settings before sending a quote, so customers know where to send the deposit.';

/**
 * Money received toward one customer's share of a job: payments on their quote, plus
 * payments on the invoice made from it (or on a standalone invoice).
 */
export async function paidToward(
  db: DB,
  ref: { quote_id?: string | null; invoice_id?: string | null }
) {
  const or = [
    ref.quote_id && `quote_id.eq.${ref.quote_id}`,
    ref.invoice_id && `invoice_id.eq.${ref.invoice_id}`,
  ].filter(Boolean);
  if (!or.length) return 0;
  const { data } = await db
    .from('payments')
    .select('amount')
    .eq('status', 'received')
    .or(or.join(','));
  return round2((data ?? []).reduce((t, p) => t + Number(p.amount), 0));
}

export async function logEmail(
  db: DB,
  e: {
    job_id: string;
    quote_id?: string;
    invoice_id?: string;
    kind: EmailKind;
    recipient_email: string;
    resend_message_id?: string;
  }
) {
  const { error } = await db.from('email_log').insert(e);
  if (error) console.error('email_log insert failed:', error.message);
}
