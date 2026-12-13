-- Autosaved, unsubmitted admin form state (quotes, invoices, clients, suppliers),
-- so switching tabs or pages never loses work. One row per user per form, e.g.
-- key 'quote:new' or 'client:<id>'. Deleted when the form is saved or discarded.
-- Review only: not applied.

create table public.form_drafts (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.form_drafts enable row level security;
