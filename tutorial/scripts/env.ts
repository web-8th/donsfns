// Environment for the demo stack: the demo Supabase (tutorial/supabase, ports 544xx),
// the app's own secrets from ../.env.local, and tutorial/.env (demo inboxes).
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

export const TUTORIAL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const ROOT = resolve(TUTORIAL, '..');
export const PORT = 3100;
export const SITE = `http://127.0.0.1:${PORT}`;

const readEnv = (file: string) =>
  existsSync(file)
    ? (parseEnv(readFileSync(file, 'utf8')) as Record<string, string>)
    : {};

let cached: ReturnType<typeof load> | undefined;

function load() {
  const app = readEnv(resolve(ROOT, '.env.local'));
  // process.env wins, so a test run can use throwaway values
  const local = { ...readEnv(resolve(TUTORIAL, '.env')), ...process.env } as Record<
    string,
    string
  >;
  const status = parseEnv(
    execSync('supabase status -o env', { cwd: TUTORIAL, encoding: 'utf8' })
  ) as Record<string, string>;

  const need = (k: string, v: string | undefined) => {
    if (!v) throw new Error(`${k} is not set (see tutorial/.env.example)`);
    return v;
  };

  return {
    supabaseUrl: need('API_URL', status.API_URL),
    publishableKey: need('PUBLISHABLE_KEY', status.PUBLISHABLE_KEY ?? status.ANON_KEY),
    secretKey: need('SECRET_KEY', status.SECRET_KEY ?? status.SERVICE_ROLE_KEY),
    dbContainer: 'supabase_db_donsfns-demo',
    // Don's demo login (local demo stack only)
    loginEmail: local.DEMO_LOGIN_EMAIL || 'don@demo.local',
    loginPassword: local.DEMO_LOGIN_PASSWORD || 'demo-don-2026',
    // Real inboxes made for the video; the only addresses that get real email
    clientEmail: need('DEMO_CLIENT_EMAIL', local.DEMO_CLIENT_EMAIL),
    // Shown as Don's business and e-Transfer email; displayed only, never emailed
    businessEmail: local.DEMO_BUSINESS_EMAIL || 'don@example.com',
    donEmail: need('DEMO_DON_EMAIL', local.DEMO_DON_EMAIL),
    elevenLabsKey: app.ELEVENLABS_API_KEY,
    voiceId: local.ELEVENLABS_VOICE_ID,
    app,
  };
}

export function demo() {
  return (cached ??= load());
}

/** Env for building and running the app against the demo stack. */
export function appEnv(): NodeJS.ProcessEnv {
  const d = demo();
  return {
    ...process.env,
    NEXT_DIST_DIR: '.next-demo',
    NEXT_TELEMETRY_DISABLED: '1',
    NEXT_PUBLIC_SUPABASE_URL: d.supabaseUrl,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: d.publishableKey,
    SUPABASE_SECRET_KEY: d.secretKey,
    SUPABASE_SERVICE_ROLE_KEY: d.secretKey,
    // TUTORIAL_NO_EMAIL=1: a test run that can't send any email
    RESEND_API_KEY: process.env.TUTORIAL_NO_EMAIL ? 're_disabled' : d.app.RESEND_API_KEY,
    FROM_EMAIL: d.app.FROM_EMAIL,
    // Don's notices go to the demo inbox, and their links back to the demo server
    TO_EMAIL: d.donEmail,
    CONTACT_EMAIL: d.donEmail,
    SMS_EMAIL: '',
    SPAM_NOTIFY_EMAIL: '',
    SITE_URL: SITE,
    ETRANSFER_EMAIL: '',
    CRON_SECRET: 'demo-only',
    // Cloudflare's always-pass test keys; the video starts signed in anyway
    CLOUDFLARE_SITE_KEY: '1x00000000000000000000AA',
    CLOUDFLARE_SECRET_KEY: '1x0000000000000000000000000000000AA',
  };
}
