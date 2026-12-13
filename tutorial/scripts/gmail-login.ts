// One-time sign-in for a demo Gmail inbox. Opens plain Chrome (not automated, so Google
// allows the sign-in) with the profile the recorder reuses. Sign in, then close Chrome.
//   pnpm gmail-login client   the pretend customer
//   pnpm gmail-login don      the inbox standing in for Don
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

import { CHROME, profileDir } from '../record/browser.ts';

const who = process.argv[2];
if (who !== 'client' && who !== 'don') {
  console.error('Usage: pnpm gmail-login client|don');
  process.exit(1);
}
const dir = profileDir(who);
mkdirSync(dir, { recursive: true });
console.log(`Sign in to the ${who} demo Gmail in the window that opens, then close it.`);
spawn(CHROME, [`--user-data-dir=${dir}`, '--no-first-run', 'https://mail.google.com/'], {
  stdio: 'ignore',
}).on('exit', () => console.log('Saved.'));
