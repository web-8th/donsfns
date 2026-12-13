// Records the browser through Chrome's screencast (sharper than Playwright's own video)
// and logs every pointer move, click and keystroke with its time and position. Remotion
// reads that log to draw the cursor, the click ripples and the zoom.
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { CDPSession, Locator, Page } from 'playwright';

import { TUTORIAL } from '../scripts/env.ts';
import { SCALE, VIEW } from './browser.ts';

export type Box = { x: number; y: number; width: number; height: number };
export type Point = { x: number; y: number };

export type RecEvent =
  | { type: 'step'; id: string; t: number }
  | { type: 'move'; from: Point; to: Point; t0: number; t1: number }
  | { type: 'click'; at: Point; box: Box; t: number }
  | { type: 'type'; box: Box | null; t0: number; t1: number }
  | { type: 'scroll'; t0: number; t1: number };

export interface Recording {
  name: string;
  width: number;
  height: number;
  scale: number;
  duration: number; // ms
  events: RecEvent[];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Ease in and out, like a hand moving a mouse
const ease = (p: number) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);

export class Recorder {
  readonly dir: string;
  private framesDir: string;
  private frames: { file: string; t: number }[] = [];
  private events: RecEvent[] = [];
  private t0 = 0;
  private cdp?: CDPSession;
  private pending = new Set<Promise<unknown>>();
  page!: Page;
  pos: Point = { x: VIEW.width / 2, y: VIEW.height / 2 };

  constructor(readonly name: string) {
    this.dir = resolve(TUTORIAL, 'public/rec', name);
    this.framesDir = resolve(this.dir, 'frames');
    rmSync(this.dir, { recursive: true, force: true });
    mkdirSync(this.framesDir, { recursive: true });
  }

  now() {
    return Date.now() - this.t0;
  }

  async start(page: Page) {
    this.t0 = Date.now();
    await this.attach(page);
  }

  /** Records this page from now on (another tab, or back to an earlier one). */
  async attach(page: Page) {
    if (this.cdp) {
      await this.cdp.send('Page.stopScreencast').catch(() => {});
      await this.cdp.detach().catch(() => {});
    }
    this.page = page;
    await page.bringToFront();
    const cdp = await page.context().newCDPSession(page);
    this.cdp = cdp;
    cdp.on('Page.screencastFrame', (f) => {
      const t = f.metadata.timestamp ? f.metadata.timestamp * 1000 - this.t0 : this.now();
      const file = `${String(this.frames.length).padStart(6, '0')}.jpg`;
      this.frames.push({ file, t });
      writeFileSync(resolve(this.framesDir, file), Buffer.from(f.data, 'base64'));
      const ack = cdp
        .send('Page.screencastFrameAck', { sessionId: f.sessionId })
        .catch(() => {});
      this.pending.add(ack);
      ack.finally(() => this.pending.delete(ack));
    });
    await cdp.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 92,
      maxWidth: VIEW.width * SCALE,
      maxHeight: VIEW.height * SCALE,
      everyNthFrame: 1,
    });
    // Mouse position carries over: Playwright's mouse is per page
    await page.mouse.move(this.pos.x, this.pos.y);
  }

  step(id: string) {
    this.events.push({ type: 'step', id, t: this.now() });
    console.log(`  step ${id}`);
  }

  pause(ms: number) {
    return sleep(ms);
  }

  async box(target: Locator): Promise<Box> {
    await target.waitFor({ state: 'visible' });
    await target.scrollIntoViewIfNeeded();
    let b = await target.boundingBox();
    if (!b) throw new Error(`No box for ${target}`);
    // The caption covers the bottom of the video: bring anything low on the page up
    // toward the middle first, smoothly, so the viewer sees it scroll
    if (b.y + b.height > VIEW.height * 0.68) {
      await target.evaluate((el) =>
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      );
      await sleep(900);
      b = (await target.boundingBox()) ?? b;
    }
    return b;
  }

  /** Glides the real mouse to the target, so hover styles show as they would. */
  async moveTo(target: Locator | Point, ms = 700) {
    const to =
      typeof (target as Point).x === 'number'
        ? (target as Point)
        : await this.box(target as Locator).then((b) => ({
            x: b.x + b.width / 2,
            y: b.y + b.height / 2,
          }));
    const from = this.pos;
    const t0 = this.now();
    const n = Math.max(8, Math.round(ms / 16));
    for (let i = 1; i <= n; i++) {
      const p = ease(i / n);
      await this.page.mouse.move(
        from.x + (to.x - from.x) * p,
        from.y + (to.y - from.y) * p
      );
      await sleep(ms / n);
    }
    this.pos = to;
    this.events.push({ type: 'move', from, to, t0, t1: this.now() });
    return to;
  }

  async click(target: Locator, opts: { before?: number; after?: number } = {}) {
    const box = await this.box(target);
    const at = await this.moveTo(target);
    await sleep(opts.before ?? 250);
    this.events.push({ type: 'click', at, box, t: this.now() });
    await this.page.mouse.down();
    await sleep(70);
    await this.page.mouse.up();
    await sleep(opts.after ?? 700);
  }

  /** Clicks a field and types into it at a readable pace. */
  async type(
    target: Locator,
    text: string,
    opts: { clear?: boolean; delay?: number } = {}
  ) {
    const box = await this.box(target);
    await this.click(target, { after: 250 });
    if (opts.clear) {
      await this.page.keyboard.press('Control+A');
      await this.page.keyboard.press('Backspace');
    }
    const t0 = this.now();
    await this.page.keyboard.type(text, { delay: opts.delay ?? 85 });
    this.events.push({ type: 'type', box, t0, t1: this.now() });
    await sleep(500);
  }

  async press(key: string, after = 600) {
    await this.page.keyboard.press(key);
    await sleep(after);
  }

  /**
   * Scrolls whatever is under the mouse by dy pixels in small wheel steps (so a side
   * panel scrolls, not the page behind it), or brings an element to the middle.
   */
  async scroll(target: number | Locator, ms = 1200) {
    const t0 = this.now();
    if (typeof target === 'number') {
      const n = Math.max(10, Math.round(ms / 16));
      let done = 0;
      for (let i = 1; i <= n; i++) {
        const want = Math.round(target * ease(i / n));
        await this.page.mouse.wheel(0, want - done);
        done = want;
        await sleep(ms / n);
      }
    } else {
      await target.evaluate((el) =>
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      );
      await sleep(ms);
    }
    this.events.push({ type: 'scroll', t0, t1: this.now() });
    await sleep(300);
  }

  async finish() {
    await sleep(800);
    const duration = this.now();
    await this.cdp?.send('Page.stopScreencast').catch(() => {});
    await Promise.all(this.pending);

    // Screencast only sends a frame when the page changes: turn that into a steady
    // 30 fps video by holding each frame until the next one.
    const frames = this.frames.filter((f) => f.t >= -1000).sort((a, b) => a.t - b.t);
    if (!frames.length) throw new Error('No frames captured');
    const lines: string[] = [];
    frames.forEach((f, i) => {
      // Frame i shows from its own time (the first from 0) until the next frame
      const start = i === 0 ? 0 : Math.max(0, f.t);
      const end = i + 1 < frames.length ? Math.max(0, frames[i + 1].t) : duration;
      const d = Math.max(0, end - start) / 1000;
      lines.push(`file 'frames/${f.file}'`, `duration ${d.toFixed(4)}`);
    });
    lines.push(`file 'frames/${frames.at(-1)!.file}'`);
    writeFileSync(resolve(this.dir, 'frames.txt'), lines.join('\n'));

    const ff = spawnSync(
      'ffmpeg',
      [
        '-y',
        '-loglevel',
        'error',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        'frames.txt',
        '-vf',
        `fps=30,scale=${VIEW.width * SCALE}:${VIEW.height * SCALE}:flags=lanczos,format=yuv420p`,
        '-c:v',
        'libx264',
        '-preset',
        'slow',
        '-crf',
        '14',
        '-movflags',
        '+faststart',
        'screen.mp4',
      ],
      { cwd: this.dir, stdio: 'inherit' }
    );
    if (ff.status !== 0) throw new Error('ffmpeg failed');
    rmSync(this.framesDir, { recursive: true, force: true });
    rmSync(resolve(this.dir, 'frames.txt'));

    const rec: Recording = {
      name: this.name,
      width: VIEW.width,
      height: VIEW.height,
      scale: SCALE,
      duration,
      events: this.events,
    };
    writeFileSync(resolve(this.dir, 'events.json'), JSON.stringify(rec, null, 2));
    console.log(`  saved public/rec/${this.name} (${(duration / 1000).toFixed(1)}s)`);
  }
}
