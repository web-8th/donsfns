-- Customer responses on the public quote page (issue #9). Review only: not applied.

alter table public.quotes
  -- Signed copy: the quote PDF with the signature stamped on each sketch
  add column signed_pdf_path text,
  -- Request changes: scope + note only, no price field
  add column change_request_note text,
  add column change_requested_at timestamptz;

-- Admin activity feed: viewed / accepted / declined / changes requested / overdue
create table public.activity (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  quote_id uuid references public.quotes (id) on delete cascade,
  invoice_id uuid references public.invoices (id) on delete cascade,
  type text not null,
  message text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index activity_created_at_idx on public.activity (created_at desc);
create index activity_unread_idx on public.activity (created_at) where read_at is null;

alter table public.activity enable row level security;
