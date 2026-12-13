// Quote emails (customer and Don). Same look as the contact form emails.
import type { BusinessInfo, QuoteSnapshot } from '@/types/database';
import { money } from '@/lib/invoicing/shared';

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
     <p>Don has sent you a quote for <strong>${money(s.total)}</strong>. A deposit of ${money(s.deposit_amount)} is due once you accept. The quote PDF is attached.</p>
     <p>The quote is valid until ${fmtLongDate(s.expires_at)}.</p>
     ${emailButton(link, 'View and accept your quote')}`,
    s.business
  );
}

export function buildQuoteAcceptedHtml(s: QuoteSnapshot, link: string) {
  return emailLayout(
    'Quote accepted',
    `<p>Hi ${esc(s.client.name)},</p>
     <p>Thanks for accepting quote ${s.quote_number} (${money(s.total)}). Your signed copy, including the approved fence sketch, is attached.</p>
     ${emailButton(link, 'View your quote')}`,
    s.business
  );
}

export function buildDonNoticeHtml(message: string, adminLink: string) {
  return emailLayout(
    'Quote activity',
    `<p>${esc(message)}</p>${emailButton(adminLink, 'Open in admin')}`
  );
}
