-- Payment requests and reminders (issue #9, phase 1: e-Transfer and cheque only,
-- recorded by Don). Review only: not applied.

-- Accepted quote -> invoice when Don marks the job complete. One invoice per quote.
alter table public.invoices
  add column quote_id uuid unique references public.quotes (id) on delete set null,
  add column due_date date,
  add column reminders_paused boolean not null default false,
  add column last_reminder_at timestamptz,
  add column reminder_count integer not null default 0;

alter table public.quotes
  add column reminders_paused boolean not null default false,
  add column last_reminder_at timestamptz,
  add column reminder_count integer not null default 0,
  add column cancelled_at timestamptz,
  -- Restocking fee kept from the deposit when a job is cancelled after materials came in
  add column cancel_fee numeric not null default 0 check (cancel_fee >= 0);

-- Payment requests, reminders and cancellation notices (the document sends keep
-- their own logs with snapshots).
create table public.email_log (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  quote_id uuid references public.quotes (id) on delete cascade,
  invoice_id uuid references public.invoices (id) on delete cascade,
  kind text not null check (kind in (
    'deposit_request', 'deposit_reminder', 'balance_request', 'balance_reminder', 'cancellation'
  )),
  recipient_email text not null,
  resend_message_id text,
  sent_at timestamptz not null default now()
);
create index email_log_job_id_idx on public.email_log (job_id, sent_at desc);
create index payments_quote_id_idx on public.payments (quote_id);

alter table public.email_log enable row level security;
