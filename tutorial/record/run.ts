// Records the videos against the demo server (pnpm serve must be running).
//   pnpm record            all three, in order, from a freshly seeded database
//   pnpm record quotes     just one (needs the parts before it already done)
import { spawnSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { SITE } from '../scripts/env.ts';
import { openBrowser } from './browser.ts';
import { Recorder } from './recorder.ts';
import { scriptOf, videos } from './videos/index.ts';

const only = process.argv.slice(2).find((a) => !a.startsWith('--'));
// --until=<step>: stop after that step (for trying out a script)
const until = process.argv.find((a) => a.startsWith('--until='))?.slice(8);
const list = only ? videos.filter((v) => v.id === only) : videos;
if (!list.length) {
  console.error(`Unknown video "${only}". One of: ${videos.map((v) => v.id).join(', ')}`);
  process.exit(1);
}

const up = await fetch(SITE).then(
  (r) => r.ok,
  () => false
);
if (!up) {
  console.error(`The demo server isn't running at ${SITE}. Start it with: pnpm serve`);
  process.exit(1);
}

if (!only) {
  const seed = spawnSync('pnpm', ['seed'], { stdio: 'inherit', shell: true });
  if (seed.status !== 0) process.exit(1);
}

for (const video of list) {
  console.log(`Recording ${video.id}`);
  const context = await openBrowser(video.who);
  let r: Recorder | undefined;
  try {
    const page = await video.prepare({ context });
    r = new Recorder(video.id);
    await r.start(page);
    const done: string[] = [];
    for (const step of video.steps) {
      r.step(step.id);
      done.push(step.id);
      await step.run({ r, context });
      if (step.id === until) break;
    }
    await r.finish();
    const script = scriptOf(video);
    script.steps = script.steps.filter((s) => done.includes(s.id));
    writeFileSync(resolve(r.dir, 'script.json'), JSON.stringify(script, null, 2));
  } catch (e) {
    // Never keep frames from a run that stopped partway (it may have stopped on a
    // privacy check)
    if (r) rmSync(r.dir, { recursive: true, force: true });
    throw e;
  } finally {
    await context.close();
  }
}
