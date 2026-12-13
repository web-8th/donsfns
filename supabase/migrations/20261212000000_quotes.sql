-- Quotes: Don sends a quote link, the customer accepts (typed signature) or declines,
-- and the deposit is paid by e-Transfer and marked received by hand. See issue #9.

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  quote_number text not null unique,
  client_id uuid not null references public.clients (id),
  status text not null default 'draft'
    check (status in ('draft', 'sent', 'accepted', 'declined')),
  issue_date date not null,
  line_items jsonb not null default '[]'::jsonb,
  subtotal numeric not null default 0,
  tax_rate numeric not null default 0,
  tax_amount numeric not null default 0,
  total numeric not null default 0,
  notes text,
  deposit_rate numeric not null default 0.5,
  -- Unguessable id for the public /quote/[token] link
  token uuid not null unique default gen_random_uuid(),
  sent_at timestamptz,
  expires_at timestamptz,
  viewed_at timestamptz,
  accepted_at timestamptz,
  signature_name text,
  accepted_ip text,
  accepted_user_agent text,
  -- Exactly what the customer accepted (the sent snapshot)
  accepted_snapshot jsonb,
  declined_at timestamptz,
  decline_reason text,
  decline_note text,
  deposit_received_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.quote_email_log (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes (id) on delete cascade,
  sent_at timestamptz not null default now(),
  resend_message_id text,
  recipient_email text not null,
  snapshot jsonb not null,
  status text not null default 'sent'
);

create index quote_email_log_quote_id_sent_at_idx
  on public.quote_email_log (quote_id, sent_at desc);

-- No policies: only the server (secret key) reads or writes these tables.
alter table public.quotes enable row level security;
alter table public.quote_email_log enable row level security;
