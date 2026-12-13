import { NextRequest, NextResponse } from 'next/server';

import {
  buildBalanceReminderHtml,
  buildDepositReminderHtml,
} from '@/lib/invoicing/quote-email';
import {
  businessInfo,
  etransferEmail,
  getSettings,
  logActivity,
  logEmail,
  paidToward,
  sendEmail,
  siteUrl,
} from '@/lib/invoicing/server';
import { owing, reminderDue } from '@/lib/invoicing/shared';
import type { Client, Invoice, Quote } from '@/types/database';
import { createAdminClient } from '@/utils/supabase/server-admin';

export const dynamic = 'force-dynamic';

/**
 * GET /api/cron/reminders, daily (vercel.json). Every 3 days until paid or paused:
 * - deposit: accepted quotes not yet invoiced, deposit not fully received;
 * - balance: sent invoices past their due date with a balance.
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const db = createAdminClient();
  const settings = await getSettings(db);
  const etransfer = etransferEmail(settings);
  const now = new Date();
  const stamp = now.toISOString();
  let sent = 0;

  const { data: quotes } = await db
    .from('quotes')
    .select('*, clients(*), invoices(id)')
    .eq('status', 'accepted')
    .eq('reminders_paused', false);
  for (const q of (quotes ?? []) as unknown as (Quote & {
    clients: Client;
    // Unique FK: one object (or null), older PostgREST versions an array
    invoices: { id: string } | { id: string }[] | null;
  })[]) {
    const s = q.accepted_snapshot;
    if (!s || !q.accepted_at || [q.invoices ?? []].flat().length) continue;
    if (!reminderDue(q.last_reminder_at, q.accepted_at, now)) continue;
    const due = owing(s.deposit_amount, await paidToward(db, { quote_id: q.id }));
    if (due <= 0) continue;

    const { data, error } = await sendEmail(
      q.clients.email,
      `Reminder: deposit for quote ${q.quote_number}`,
      buildDepositReminderHtml(s, `${siteUrl()}/quote/${q.token}`, etransfer, due)
    );
    if (error) {
      console.error(`Deposit reminder ${q.quote_number} failed:`, error.message);
      continue;
    }
    sent++;
    await db
      .from('quotes')
      .update({ last_reminder_at: stamp, reminder_count: q.reminder_count + 1 })
      .eq('id', q.id);
    await logEmail(db, {
      job_id: q.job_id,
      quote_id: q.id,
      kind: 'deposit_reminder',
      recipient_email: q.clients.email,
      resend_message_id: data?.id,
    });
    if (q.reminder_count === 0) {
      await logActivity(db, {
        job_id: q.job_id,
        quote_id: q.id,
        type: 'deposit_overdue',
        message: `Deposit for quote ${q.quote_number} (${q.clients.name}) not received after 3 days. Reminders started.`,
      });
    }
  }

  const today = stamp.slice(0, 10);
  const { data: invoices } = await db
    .from('invoices')
    .select('*, clients(*)')
    .eq('status', 'sent')
    .lt('due_date', today)
    .eq('reminders_paused', false);
  for (const inv of (invoices ?? []) as unknown as (Invoice & { clients: Client })[]) {
    if (!reminderDue(inv.last_reminder_at, inv.due_date + 'T00:00:00Z', now)) continue;
    const balance = owing(
      inv.total,
      await paidToward(db, { quote_id: inv.quote_id, invoice_id: inv.id })
    );
    if (balance <= 0) continue;

    const { data, error } = await sendEmail(
      inv.clients.email,
      `Reminder: invoice ${inv.invoice_number} is past due`,
      buildBalanceReminderHtml({
        clientName: inv.clients.name,
        number: inv.invoice_number,
        balance,
        dueDate: inv.due_date!,
        etransfer,
        business: businessInfo(settings),
      })
    );
    if (error) {
      console.error(`Balance reminder ${inv.invoice_number} failed:`, error.message);
      continue;
    }
    sent++;
    await db
      .from('invoices')
      .update({ last_reminder_at: stamp, reminder_count: inv.reminder_count + 1 })
      .eq('id', inv.id);
    await logEmail(db, {
      job_id: inv.job_id,
      invoice_id: inv.id,
      kind: 'balance_reminder',
      recipient_email: inv.clients.email,
      resend_message_id: data?.id,
    });
    if (inv.reminder_count === 0) {
      await logActivity(db, {
        job_id: inv.job_id,
        invoice_id: inv.id,
        type: 'invoice_overdue',
        message: `Invoice ${inv.invoice_number} (${inv.clients.name}) is past due. Reminders started.`,
      });
    }
  }

  return NextResponse.json({ ok: true, sent });
}
