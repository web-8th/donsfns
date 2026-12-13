// Shared send/resend for documents (invoices now, quotes next): render the PDF,
// store it, email it, and write the email log row with the snapshot.
import { renderToBuffer, type DocumentProps } from '@react-pdf/renderer';
import type { ReactElement } from 'react';
import { Resend } from 'resend';

import { createAdminClient } from '@/utils/supabase/server-admin';

type LogTable = 'invoice_email_log' | 'quote_email_log';

export async function sendDocument(opts: {
  pdf: ReactElement<DocumentProps>;
  bucket: string;
  filePath: string;
  to: string;
  subject: string;
  html: string;
  attachmentName: string;
  log: { table: LogTable; fk: Record<string, string>; snapshot: unknown };
  sentAt: string;
}): Promise<{ error: string } | { error: null; messageId: string | null }> {
  let pdf: Buffer;
  try {
    pdf = await renderToBuffer(opts.pdf);
  } catch (e) {
    return { error: `PDF generation failed: ${(e as Error).message}` };
  }

  const supabase = createAdminClient();
  const { error: uploadErr } = await supabase.storage
    .from(opts.bucket)
    .upload(opts.filePath, pdf, { contentType: 'application/pdf', upsert: false });
  if (uploadErr) return { error: `Storage upload failed: ${uploadErr.message}` };

  const resend = new Resend(process.env.RESEND_API_KEY);
  const FROM_EMAIL = process.env.FROM_EMAIL ?? 'donsfences@web8th.com';
  const { data, error: emailErr } = await resend.emails.send({
    from: `Don's Fences & Services <${FROM_EMAIL}>`,
    to: opts.to,
    subject: opts.subject,
    html: opts.html,
    attachments: [{ filename: opts.attachmentName, content: pdf }],
  });
  if (emailErr) return { error: `Email send failed: ${emailErr.message}` };

  await supabase.from(opts.log.table).insert({
    ...opts.log.fk,
    sent_at: opts.sentAt,
    resend_message_id: data?.id ?? null,
    recipient_email: opts.to,
    snapshot: opts.log.snapshot,
    pdf_path: opts.filePath,
    status: 'sent',
  });

  return { error: null, messageId: data?.id ?? null };
}
