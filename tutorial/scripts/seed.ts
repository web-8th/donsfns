// Resets the demo database to a known state for recording: the app's schema (copied
// from the local dev DB, no data), Don's demo login, made-up clients and a few older
// quotes so the lists and Activity don't look empty. Run: pnpm seed
import { execSync } from 'node:child_process';

import { createClient } from '@supabase/supabase-js';

import { demo } from './env.ts';

const d = demo();
const db = createClient(d.supabaseUrl, d.secretKey, { auth: { persistSession: false } });

const psql = (sql: string, container = d.dbContainer) =>
  execSync(
    `docker exec -i ${container} psql -v ON_ERROR_STOP=1 -q -At -U postgres -d postgres`,
    {
      input: sql,
      encoding: 'utf8',
    }
  ).trim();

function ensureSchema() {
  if (psql(`select to_regclass('public.quotes') is not null;`) === 't') return;
  console.log('Copying the schema from the local dev DB (no data)');
  const schema = execSync(
    'docker exec supabase_db_donsfns pg_dump -U postgres -d postgres --schema-only --schema=public --no-owner',
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
  )
    .split('\n')
    .filter(
      (l) => l !== 'CREATE SCHEMA public;' && !l.startsWith('ALTER DEFAULT PRIVILEGES')
    )
    .join('\n');
  psql(schema);
  psql(`insert into storage.buckets (id, name, public) values
    ('donsfns_invoices', 'donsfns_invoices', false),
    ('donsfns_quotes', 'donsfns_quotes', false) on conflict do nothing;`);
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const daysAgo = (n: number, hour = 10) => {
  const t = new Date();
  t.setDate(t.getDate() - n);
  t.setHours(hour, 15, 0, 0);
  return t.toISOString();
};
const dateOnly = (iso: string) => iso.slice(0, 10);

type Line = {
  description: string;
  rate: number;
  feet?: number;
  qty?: number;
  lump?: boolean;
};
function lines(items: Line[]) {
  const line_items = items.map((l) => {
    const quantity = l.feet ?? (l.lump ? 1 : (l.qty ?? 1));
    return {
      description: l.description,
      quantity,
      rate: l.rate,
      amount: round2(quantity * l.rate),
      ...(l.feet ? { length_in: l.feet * 12 } : {}),
      ...(l.lump ? { hide_rate: true } : {}),
    };
  });
  const subtotal = round2(line_items.reduce((s, l) => s + l.amount, 0));
  const tax_amount = round2(subtotal * 0.05);
  return {
    line_items,
    subtotal,
    tax_rate: 0.05,
    tax_amount,
    total: round2(subtotal + tax_amount),
  };
}

async function must<T>(
  p: PromiseLike<{ data: T | null; error: { message: string } | null }>
): Promise<T> {
  const { data, error } = await p;
  if (error || data === null) throw new Error(error?.message ?? 'No data');
  return data;
}

async function ok(p: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await p;
  if (error) throw new Error(error.message);
}

async function main() {
  ensureSchema();

  console.log('Clearing demo data');
  const tables = psql(
    `select string_agg(format('public.%I', tablename), ', ') from pg_tables where schemaname = 'public';`
  );
  psql(`truncate ${tables} cascade;`);
  // Stored PDFs and sketches go through the Storage API (direct deletes are blocked)
  for (const bucket of ['donsfns_invoices', 'donsfns_quotes']) {
    const names = psql(`select name from storage.objects where bucket_id = '${bucket}';`)
      .split('\n')
      .filter(Boolean);
    if (names.length) await ok(db.storage.from(bucket).remove(names));
  }

  // Don's demo login
  const { data: users } = await db.auth.admin.listUsers();
  for (const u of users.users) await db.auth.admin.deleteUser(u.id);
  const { error: userErr } = await db.auth.admin.createUser({
    email: d.loginEmail,
    password: d.loginPassword,
    email_confirm: true,
  });
  if (userErr) throw new Error(userErr.message);

  await ok(
    db.from('business_settings').insert({
      id: 1,
      gst_number: '123456789 RT0001',
      etransfer_email: d.businessEmail,
      phone: '(250) 555-0142',
      email: d.businessEmail,
      notify_email: true,
    })
  );

  // Made-up clients. Only Sarah has a real (demo) inbox; nothing is ever sent to the
  // example.com ones.
  const clients = await must(
    db
      .from('clients')
      .insert([
        {
          name: 'Sarah Thompson',
          email: d.clientEmail,
          phone: '(250) 555-0187',
          address: '1482 Cedar Ridge Rd',
        },
        {
          name: 'Robert Wilson',
          email: 'robert.wilson@example.com',
          phone: '(250) 555-0119',
          address: '27 Orchard Lane',
        },
        {
          name: 'Linda Park',
          email: 'linda.park@example.com',
          phone: '(250) 555-0163',
          address: '905 Hillcrest Dr',
        },
        {
          name: 'Mike Chen',
          email: 'mike.chen@example.com',
          phone: '(250) 555-0134',
          address: '310 Birch Ave',
        },
      ])
      .select('id, name, address')
  );
  const client = (name: string) => clients.find((c) => c.name === name)!;

  async function quote(
    number: string,
    name: string,
    created: string,
    items: Line[],
    extra: Record<string, unknown>
  ) {
    const c = client(name);
    const job = await must<{ id: string }>(
      db
        .from('jobs')
        .insert({
          client_id: c.id,
          site_address: c.address,
          status: 'quoted',
          created_at: created,
        })
        .select('id')
        .single()
    );
    const q = await must<{ id: string }>(
      db
        .from('quotes')
        .insert({
          quote_number: number,
          client_id: c.id,
          job_id: job.id,
          issue_date: dateOnly(created),
          ...lines(items),
          created_at: created,
          updated_at: created,
          ...extra,
        })
        .select('id')
        .single()
    );
    return { job_id: job.id, quote_id: q.id };
  }

  console.log('Adding older quotes and activity');
  // Older and declined; also makes the quote made in the video Q-2026-005, a number
  // the demo inboxes have never had (earlier runs used Q-2026-004)
  await quote(
    'Q-2026-001',
    'Mike Chen',
    daysAgo(12),
    [{ description: 'Chain link fence, side yard', feet: 40, rate: 28 }],
    {
      status: 'declined',
      sent_at: daysAgo(12, 9),
      expires_at: daysAgo(-18, 9),
      viewed_at: daysAgo(11, 17),
      declined_at: daysAgo(10, 12),
      decline_reason: 'Went with someone else',
    }
  );
  const robert = await quote(
    'Q-2026-002',
    'Robert Wilson',
    daysAgo(6),
    [
      { description: '6 ft cedar privacy fence', feet: 96, rate: 62 },
      { description: 'Single walk gate', qty: 1, rate: 450 },
      { description: 'Remove and haul away old fence', lump: true, rate: 600 },
    ],
    {
      notes: 'Gate on the driveway side. Posts set in concrete, 8 ft spacing.',
      status: 'sent',
      sent_at: daysAgo(6, 11),
      expires_at: daysAgo(-24, 11),
      viewed_at: daysAgo(5, 19),
    }
  );
  const linda = await quote(
    'Q-2026-003',
    'Linda Park',
    daysAgo(4),
    [
      { description: '4 ft picket fence, front yard', feet: 54, rate: 48 },
      { description: 'Double drive gate', qty: 1, rate: 1250 },
    ],
    {
      status: 'changes_requested',
      sent_at: daysAgo(4, 9),
      expires_at: daysAgo(-26, 9),
      viewed_at: daysAgo(3, 18),
      change_request_note: 'Could the gate be moved to the left side of the driveway?',
      change_requested_at: daysAgo(2, 20),
    }
  );
  await quote(
    'Q-2026-004',
    'Mike Chen',
    daysAgo(1),
    [
      {
        description: 'Repair leaning section and replace two posts',
        lump: true,
        rate: 780,
      },
    ],
    { status: 'draft' }
  );

  await ok(
    db.from('activity').insert([
      {
        ...robert,
        type: 'viewed',
        message: 'Robert Wilson opened quote Q-2026-002',
        created_at: daysAgo(5, 19),
      },
      {
        ...linda,
        type: 'viewed',
        message: 'Linda Park opened quote Q-2026-003',
        created_at: daysAgo(3, 18),
        read_at: daysAgo(3, 19),
      },
      {
        ...linda,
        type: 'changes_requested',
        message:
          'Linda Park asked for changes to quote Q-2026-003: "Could the gate be moved to the left side of the driveway?"',
        created_at: daysAgo(2, 20),
      },
    ])
  );

  console.log(`Done. Demo login: ${d.loginEmail}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
