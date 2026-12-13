-- Quotes on jobs (issue #9): quote admin, sketches, private cost sheet, GST,
-- business settings. Review only: not applied to production yet.
-- Note: 20261212000000_quotes.sql is already applied in production; the quotes
-- table is empty there, so job_id can be added as NOT NULL without a backfill.

-- Quotes belong to a job. Split quotes (several parties) share one job.
alter table public.quotes
  add column job_id uuid not null references public.jobs (id) on delete cascade,
  add column gst_exempt boolean not null default false;
create index quotes_job_id_idx on public.quotes (job_id);

-- Deposits are payments now (payments.quote_id), not a flag on the quote.
alter table public.quotes drop column deposit_received_at;

alter table public.quotes drop constraint quotes_status_check;
alter table public.quotes add constraint quotes_status_check check (
  status in ('draft', 'sent', 'changes_requested', 'accepted', 'declined', 'cancelled')
);

alter table public.quote_email_log add column pdf_path text;

-- Which quote a payment was asked for (the deposit). Credited on the job's invoice.
alter table public.payments
  add column quote_id uuid references public.quotes (id) on delete set null;
create index payments_quote_id_idx on public.payments (quote_id);

-- Fence sketch lives on the job: [{ path, name, type, sha256, width?, height? }]
-- in the donsfns_quotes bucket. Split quotes share it.
alter table public.jobs add column sketches jsonb not null default '[]'::jsonb;

-- Internal cost sheet: admin only. Never selected by public routes, never in
-- snapshots, PDFs, emails or client props on public pages.
create table public.job_cost_items (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  position int not null default 0,
  description text not null,
  supplier text,
  cost numeric not null default 0,
  multiplier numeric not null default 2,
  markup_pct numeric not null default 30,
  notes text
);
create index job_cost_items_job_id_idx on public.job_cost_items (job_id);

-- GST exemption (status First Nations). Card number and band are admin-only records.
alter table public.clients
  add column gst_exempt boolean not null default false,
  add column status_card_number text,
  add column band_name text;

alter table public.invoices add column gst_exempt boolean not null default false;

-- Business settings: one row. gst_number is pending from Don (validated on save).
create table public.business_settings (
  id int primary key default 1 check (id = 1),
  gst_number text,
  etransfer_email text,
  phone text,
  email text,
  -- Email Don a heads-up for each activity item (he mainly checks the admin)
  notify_email boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.business_settings (id, phone) values (1, '(250) 306-5064');

alter table public.job_cost_items enable row level security;
alter table public.business_settings enable row level security;

-- Private bucket for fence sketches and quote PDFs
insert into storage.buckets (id, name, public)
values ('donsfns_quotes', 'donsfns_quotes', false)
on conflict (id) do nothing;
