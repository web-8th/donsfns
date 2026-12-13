-- Split quotes for shared fences (issue #9). Review only: not applied.
-- A split is one job with one quote per party. Each quote carries the full scope
-- (line items) and the party's share of the job subtotal.

alter table public.quotes
  add column share_rate numeric not null default 1
    check (share_rate > 0 and share_rate <= 1);

create index quotes_job_id_idx on public.quotes (job_id);
