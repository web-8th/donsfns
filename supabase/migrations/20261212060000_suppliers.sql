-- Suppliers list (admin only), like clients. The cost sheet picks a supplier from
-- here and keeps its name in job_cost_items.supplier, so old quotes keep the name
-- even if a supplier is later deleted. Review only: not applied.

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  email text,
  phone text,
  address text,
  notes text,
  created_at timestamptz not null default now()
);

alter table public.suppliers enable row level security;

-- Seed from suppliers already typed into cost sheets
insert into public.suppliers (name)
select distinct trim(supplier)
from public.job_cost_items
where supplier is not null and trim(supplier) <> ''
on conflict (name) do nothing;
