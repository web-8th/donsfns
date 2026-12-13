-- Job-centric model (issue #9, "Architecture" comment).
-- A job is the parent record; quotes, invoices and payments hang off it.
--   jobs ─┬─ quotes   (added in a later migration)
--         ├─ invoices (job_id, backfilled here: one job per existing invoice)
--         └─ payments (deposit + balance, credited across documents)
-- Review only: not applied to production yet.

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  -- Matches invoices: deleting a client deletes their jobs and documents
  client_id uuid not null references public.clients (id) on delete cascade,
  site_address text,
  status text not null default 'quoted'
    check (status in (
      'quoted', 'accepted', 'in_progress', 'completed', 'paid',
      'declined', 'cancelled', 'expired'
    )),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index jobs_client_id_idx on public.jobs (client_id);

-- Backfill: one job per existing invoice. Invoices have no payment state yet
-- (only draft/sent), so every backfilled job is 'completed'.
alter table public.invoices add column job_id uuid;
update public.invoices set job_id = gen_random_uuid() where job_id is null;

insert into public.jobs (id, client_id, site_address, status, completed_at, created_at, updated_at)
select
  i.job_id,
  i.client_id,
  c.address,
  'completed',
  coalesce(i.sent_at, i.issue_date::timestamptz),
  i.created_at,
  i.updated_at
from public.invoices i
join public.clients c on c.id = i.client_id;

alter table public.invoices
  alter column job_id set not null,
  add constraint invoices_job_id_fkey
    foreign key (job_id) references public.jobs (id) on delete cascade;
create index invoices_job_id_idx on public.invoices (job_id);

-- Payments belong to the job, so a deposit paid on the quote is credited on the invoice.
-- invoice_id is optional: which document the money was asked for.
-- Phase 1: Don records e-Transfers and cheques. Phase 2: a Stripe webhook writes the same rows.
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  invoice_id uuid references public.invoices (id) on delete set null,
  amount numeric not null check (amount > 0),
  method text not null check (method in ('etransfer', 'cheque', 'stripe')),
  status text not null default 'received'
    check (status in ('pending', 'received', 'refunded')),
  received_at timestamptz not null default now(),
  -- e-Transfer ref / cheque # / Stripe payment intent id
  reference text,
  recorded_by text not null default 'don' check (recorded_by in ('don', 'webhook')),
  created_at timestamptz not null default now()
);
create index payments_job_id_idx on public.payments (job_id);

-- Server-only tables (secret key); no policies on purpose.
alter table public.jobs enable row level security;
alter table public.payments enable row level security;
