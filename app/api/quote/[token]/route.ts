import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { getPublicQuote } from '@/lib/invoicing/public-quote';
import { buildQuoteAcceptedHtml, esc } from '@/lib/invoicing/quote-email';
import {
  etransferEmail,
  getSettings,
  logActivity,
  logEmail,
  QUOTES_BUCKET,
  renderQuotePdf,
  sendEmail,
} from '@/lib/invoicing/server';
import { DECLINE_REASONS, money } from '@/lib/invoicing/shared';
import { serverError } from '@/lib/api-error';
import { createAdminClient } from '@/utils/supabase/server-admin';

const schema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('accept'),
    name: z.string().trim().min(2).max(200),
    agree: z.literal(true),
  }),
  z.object({
    action: z.literal('decline'),
    reason: z.enum(DECLINE_REASONS),
    note: z.string().trim().max(1000).optional(),
  }),
  // Scope changes only. There is no price field on purpose (no haggling).
  z.object({
    action: z.literal('request_changes'),
    note: z.string().trim().min(3).max(2000),
  }),
]);

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  const quote = await getPublicQuote(token);
  if (!quote) return NextResponse.json({ error: 'Quote not found' }, { status: 404 });
  if (!quote.canRespond) {
    return NextResponse.json(
      { error: 'This quote can no longer be changed' },
      { status: 409 }
    );
  }

  const db = createAdminClient();
  const body = parsed.data;
  const s = quote.snapshot;
  const now = new Date().toISOString();

  // Signed copy: the quote with the typed signature stamped on every sketch
  let signed: { pdf: Buffer; path: string } | null = null;
  if (body.action === 'accept') {
    const pdf = await renderQuotePdf(db, s, { name: body.name, at: now });
    const path = `signed/${s.quote_number}_${Date.now()}.pdf`;
    const { error } = await db.storage
      .from(QUOTES_BUCKET)
      .upload(path, pdf, { contentType: 'application/pdf' });
    if (error) {
      return NextResponse.json(
        { error: 'Could not save the signed copy' },
        { status: 500 }
      );
    }
    signed = { pdf, path };
  }

  const update =
    body.action === 'accept'
      ? {
          status: 'accepted',
          accepted_at: now,
          signature_name: body.name,
          accepted_ip:
            request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
          accepted_user_agent: request.headers.get('user-agent'),
          // Exactly what was accepted: the sent snapshot, sketches and terms included
          accepted_snapshot: s,
          signed_pdf_path: signed!.path,
        }
      : body.action === 'decline'
        ? {
            status: 'declined',
            declined_at: now,
            decline_reason: body.reason,
            decline_note: body.note || null,
          }
        : {
            status: 'changes_requested',
            change_requested_at: now,
            change_request_note: body.note,
          };

  // The status guard stops a double submit from accepting twice
  const { data, error } = await db
    .from('quotes')
    .update({ ...update, updated_at: now })
    .eq('id', quote.id)
    .eq('status', 'sent')
    .select('id');
  if (error || !data?.length) {
    if (signed) await db.storage.from(QUOTES_BUCKET).remove([signed.path]);
    return error
      ? serverError(error)
      : NextResponse.json(
          { error: 'This quote can no longer be changed' },
          { status: 409 }
        );
  }

  const who = s.client.name;
  const ref = { job_id: quote.job_id, quote_id: quote.id };
  if (body.action === 'accept') {
    await db
      .from('jobs')
      .update({ status: 'accepted', updated_at: now })
      .eq('id', quote.job_id)
      .eq('status', 'quoted');
    const attachment = [
      { filename: `${s.quote_number}-signed.pdf`, content: signed!.pdf },
    ];
    // Signed copy and the deposit request in one email
    const { data: sent, error: custErr } = await sendEmail(
      s.client.email,
      `Quote ${s.quote_number} accepted: signed copy and deposit details`,
      buildQuoteAcceptedHtml(
        s,
        `${request.nextUrl.origin}/quote/${token}`,
        etransferEmail(await getSettings(db))
      ),
      attachment
    );
    if (custErr) console.error('Signed copy to customer failed:', custErr.message);
    else {
      await logEmail(db, {
        ...ref,
        kind: 'deposit_request',
        recipient_email: s.client.email,
        resend_message_id: sent?.id,
      });
    }
    // Don always gets the signed copy, whatever his notification setting
    const don = process.env.TO_EMAIL;
    if (don) {
      const { error: donErr } = await sendEmail(
        don,
        `Signed quote ${s.quote_number} from ${who}`,
        `<p>${esc(who)} accepted quote ${s.quote_number} (${money(s.total)}). The signed copy is attached.</p>`,
        attachment
      );
      if (donErr) console.error('Signed copy to Don failed:', donErr.message);
    }
    await logActivity(
      db,
      {
        ...ref,
        type: 'accepted',
        message: `${who} accepted quote ${s.quote_number} (${money(s.total)}), signed "${body.name}"`,
      },
      { email: false }
    );
  } else if (body.action === 'decline') {
    // Split job: stays open while another party is still in
    const { count: others } = await db
      .from('quotes')
      .select('id', { count: 'exact', head: true })
      .eq('job_id', quote.job_id)
      .not('status', 'in', '(declined,cancelled)');
    if (!others) {
      await db
        .from('jobs')
        .update({ status: 'declined', updated_at: now })
        .eq('id', quote.job_id)
        .eq('status', 'quoted');
    }
    await logActivity(db, {
      ...ref,
      type: 'declined',
      message: `${who} declined quote ${s.quote_number}: ${body.reason}${body.note ? ` ("${body.note}")` : ''}`,
    });
  } else {
    await logActivity(db, {
      ...ref,
      type: 'changes_requested',
      message: `${who} asked for changes to quote ${s.quote_number}: "${body.note}"`,
    });
  }

  return NextResponse.json({});
}
