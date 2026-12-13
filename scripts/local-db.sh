#!/usr/bin/env bash
# Rebuild the local Supabase stack (containers supabase_*_donsfns) from a read-only copy
# of production: schema + data, then the repo migrations prod doesn't have yet.
#
#   scripts/local-db.sh                 # migrations newer than PROD_AT are applied
#   PROD_AT=20261212050000 scripts/local-db.sh
#
# Reads prod only (pg_dump). The CLI is unlinked again on exit so nothing else can
# reach prod by accident. Customer emails are masked to Resend's test sink, so a local
# "Send" never emails a real customer.
set -euo pipefail
cd "$(dirname "$0")/.."

REF=wrxfsnvcwkvfldqhnbup
DB=supabase_db_donsfns
# Last migration already applied in prod. Bump after each prod push.
PROD_AT=${PROD_AT:-20261212000000}
TMP=$(mktemp -d)

cleanup() {
  rm -r "$TMP"
  supabase unlink >/dev/null 2>&1 || true
  git checkout -- supabase/.temp 2>/dev/null || true
}
trap cleanup EXIT

echo '== Dumping prod (read-only)'
supabase link --project-ref "$REF" </dev/null
supabase db dump --linked -f "$TMP/schema.sql" </dev/null
supabase db dump --linked --data-only --use-copy -f "$TMP/data.sql" </dev/null
supabase unlink </dev/null

# Only the tables the app uses; auth/storage internals differ between versions
python3 - "$TMP" <<'EOF'
import sys
d = sys.argv[1]
keep = {'"auth"."users"', '"auth"."identities"', '"storage"."buckets"'}
lines = open(f'{d}/data.sql').read().split('\n')
pre, out, i = [], [], 0
while i < len(lines):
    l = lines[i]
    if l.startswith('COPY '):
        j = lines.index('\\.', i)
        t = l.split()[1]
        if t in keep or t.startswith('"public".'):
            out.append('\n'.join(lines[i:j + 1]))
        i = j + 1
        continue
    if l.startswith(('SET ', 'SELECT pg_catalog.set_config')):
        pre.append(l)
    i += 1
open(f'{d}/data-app.sql', 'w').write('\n'.join(pre) + '\n\n' + '\n\n'.join(out) + '\n')
EOF

echo '== Resetting local database'
supabase status >/dev/null 2>&1 || supabase start
# Migrations are disabled in config.toml, so this leaves an empty database
supabase db reset --local

psql_local() {
  docker exec -i "$DB" psql -v ON_ERROR_STOP=1 -q -U postgres -d postgres "$@" >/dev/null
}
psql_local <"$TMP/schema.sql"
psql_local <"$TMP/data-app.sql"

echo "== Applying migrations newer than $PROD_AT"
for f in supabase/migrations/*.sql; do
  v=$(basename "$f" | cut -d_ -f1)
  if [[ "$v" > "$PROD_AT" ]]; then
    echo "   $f"
    psql_local --single-transaction <"$f"
  fi
done

psql_local -c "update public.clients set email = 'delivered+' || left(id::text, 8) || '@resend.dev'"
# Same address in the sent snapshots, or every sent invoice shows "needs resend"
# (the stale check compares the client's email with the one it was sent to)
psql_local <<'SQL'
update public.invoice_email_log l
set snapshot = jsonb_set(l.snapshot, '{client,email}', to_jsonb(c.email)),
    recipient_email = c.email
from public.invoices i join public.clients c on c.id = i.client_id
where i.id = l.invoice_id;
update public.quote_email_log l
set snapshot = jsonb_set(l.snapshot, '{client,email}', to_jsonb(c.email)),
    recipient_email = c.email
from public.quotes q join public.clients c on c.id = q.client_id
where q.id = l.quote_id;
SQL
echo '== Done. Studio: http://127.0.0.1:54323'
