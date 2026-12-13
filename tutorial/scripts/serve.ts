// Builds the app against the demo stack (into .next-demo, so the normal .next and any
// running dev server are untouched) and serves it on port 3100.
//   pnpm serve           build if needed, then start
//   pnpm serve --build   always rebuild
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { appEnv, PORT, ROOT } from './env.ts';

const env = appEnv();
const next = resolve(ROOT, 'node_modules/next/dist/bin/next');

if (
  process.argv.includes('--build') ||
  !existsSync(resolve(ROOT, '.next-demo/BUILD_ID'))
) {
  const b = spawnSync(process.execPath, [next, 'build'], {
    cwd: ROOT,
    env,
    stdio: 'inherit',
  });
  if (b.status !== 0) process.exit(b.status ?? 1);
}

spawn(process.execPath, [next, 'start', '-p', String(PORT), '-H', '127.0.0.1'], {
  cwd: ROOT,
  env,
  stdio: 'inherit',
}).on('exit', (code) => process.exit(code ?? 0));
