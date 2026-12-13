// Renders the three parts to out/ as mp4 files for Don.
//   pnpm render            all three
//   pnpm render quotes     one
import { spawnSync } from 'node:child_process';

const parts = ['1-quotes', '2-client', '3-activity'];
const only = process.argv[2];
for (const id of parts.filter((p) => !only || p.endsWith(only))) {
  const r = spawnSync(
    'pnpm',
    ['exec', 'remotion', 'render', id, `out/Part-${id}.mp4`, '--codec=h264', '--crf=18'],
    { stdio: 'inherit', shell: true }
  );
  if (r.status !== 0) process.exit(r.status ?? 1);
}
