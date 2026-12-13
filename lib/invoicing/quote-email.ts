// Quote emails (customer and Don). Same look as the contact form emails.
import type { BusinessInfo, QuoteSnapshot } from '@/types/database';
import { money, pct } from '@/lib/invoicing/shared';

export const fmtLongDate = (iso: string) =>
  new Date(iso.length === 10 ? iso + 'T00:00:00' : iso).toLocaleDateString('en-CA', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

export const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!
  );

function contactLine(b?: BusinessInfo) {
  const parts = [b?.phone, b?.email].filter(Boolean).map((v) => esc(v!));
  if (b?.gst_number) parts.push(`GST #${esc(b.gst_number)}`);
  return parts.length
    ? `<p style="font-size:12px;color:#8a7f6e;margin-top:1.5rem;">Questions? Contact Don: ${parts.join(' · ')}</p>`
    : '';
}

export function emailLayout(title: string, body: string, business?: BusinessInfo) {
  return `
    <div style="font-family:Georgia,serif;max-width:560px;margin:0 auto;background:#fdf9f4;border:1px solid #d4c9b8;border-radius:4px;overflow:hidden;">
      <div style="background:#3d3126;padding:2rem;text-align:center;">
        <p style="color:#f5ede3;font-size:22px;margin:0;letter-spacing:0.05em;">${title}</p>
        <p style="color:#c4b49e;font-size:13px;margin:6px 0 0;">Don's Fences &amp; Services</p>
      </div>
      <div style="padding:2rem;font-size:14px;color:#3d3126;line-height:1.7;">${body}${contactLine(business)}</div>
    </div>`;
}

export const emailButton = (href: string, label: string) =>
  `<a href="${href}" style="display:block;text-align:center;background:#3d3126;color:#f5ede3;text-decoration:none;padding:14px;border-radius:4px;font-size:13px;letter-spacing:0.1em;text-transform:uppercase;margin:1.5rem 0;">${label}</a>`;

export function buildQuoteEmailHtml(s: QuoteSnapshot, link: string) {
  return emailLayout(
    `Quote ${s.quote_number}`,
    `<p>Hi ${esc(s.client.name)},</p>
     ${s.share_rate && s.share_rate < 1 ? `<p>This is a shared fence. Your share is ${pct(s.share_rate)} of the job.</p>` : ''}
     <p>Don has sent you a quote for <strong>${money(s.total)}</strong>. A deposit of ${money(s.deposit_amount)} is due once you accept. The quote PDF is attached.</p>
     <p>The quote is valid until ${fmtLongDate(s.expires_at)}.</p>
     ${emailButton(link, 'View and accept your quote')}`,
    s.business
  );
}

/**
 * How to pay. Phase 1: Interac e-Transfer or cheque, recorded by Don.
 * [PLACEHOLDER] payment request wording pending from Don.
 */
export function paymentInstructions(
  amount: number,
  reference: string,
  etransfer: string | null
) {
  const row = (k: string, v: string) =>
    `<tr><td style="padding:4px 0;color:#8a7f6e;">${k}</td><td style="padding:4px 0;text-align:right;font-weight:bold;">${v}</td></tr>`;
  return `
    <div style="border:1px solid #d4c9b8;background:#f5ede3;padding:1rem 1.25rem;margin:1.25rem 0;">
      <p style="margin:0 0 0.5rem;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#8a7f6e;">How to pay</p>
      <table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;">
        ${row('Amount', money(amount))}
        ${etransfer ? row('Interac e-Transfer to', esc(etransfer)) : ''}
        ${row('Message / memo', esc(reference))}
      </table>
      <p style="margin:0.75rem 0 0;font-size:12px;color:#8a7f6e;">Or pay by cheque made out to Don's Fences &amp; Services. Please write ${esc(reference)} on it.</p>
    </div>`;
}

/** Signed copy + deposit request, sent when the customer accepts. */
export function buildQuoteAcceptedHtml(
  s: QuoteSnapshot,
  link: string,
  etransfer: string | null
) {
  return emailLayout(
    'Quote accepted',
    `<p>Hi ${esc(s.client.name)},</p>
     <p>Thanks for accepting quote ${s.quote_number} (${money(s.total)}). Your signed copy, including the approved fence sketch, is attached.</p>
     <p><strong>Next step: the deposit.</strong> Materials are ordered once it is received.</p>
     ${paymentInstructions(s.deposit_amount, s.quote_number, etransfer)}
     ${emailButton(link, 'View your quote')}`,
    s.business
  );
}

export function buildDepositReminderHtml(
  s: QuoteSnapshot,
  link: string,
  etransfer: string | null,
  amount: number
) {
  return emailLayout(
    'Deposit reminder',
    `<p>Hi ${esc(s.client.name)},</p>
     <p>A friendly reminder that the deposit for quote ${s.quote_number} hasn't arrived yet. Materials are ordered once it is received. If you've already sent it, thank you, and please ignore this email.</p>
     ${paymentInstructions(amount, s.quote_number, etransfer)}
     ${emailButton(link, 'View your quote')}`,
    s.business
  );
}

export function buildBalanceReminderHtml(p: {
  clientName: string;
  number: string;
  balance: number;
  dueDate: string;
  etransfer: string | null;
  business?: BusinessInfo;
}) {
  return emailLayout(
    'Payment reminder',
    `<p>Hi ${esc(p.clientName)},</p>
     <p>A friendly reminder that invoice ${p.number} was due on ${fmtLongDate(p.dueDate)} and has a balance of <strong>${money(p.balance)}</strong>. If you've already sent it, thank you, and please ignore this email.</p>
     ${paymentInstructions(p.balance, p.number, p.etransfer)}`,
    p.business
  );
}

export function buildCancellationHtml(p: {
  s: QuoteSnapshot;
  paid: number;
  fee: number;
  refund: number;
}) {
  const money_ = p.paid
    ? `<p>You paid ${money(p.paid)}.${p.fee ? ` A restocking fee of ${money(p.fee)} covers materials already brought in.` : ''} ${p.refund ? `Don will refund <strong>${money(p.refund)}</strong> by e-Transfer.` : ''}</p>`
    : '';
  return emailLayout(
    'Quote cancelled',
    `<p>Hi ${esc(p.s.client.name)},</p>
     <p>Quote ${p.s.quote_number} has been cancelled.</p>${money_}`,
    p.s.business
  );
}

export function buildDonNoticeHtml(message: string, adminLink: string) {
  return emailLayout(
    'Quote activity',
    `<p>${esc(message)}</p>${emailButton(adminLink, 'Open in admin')}`
  );
}
