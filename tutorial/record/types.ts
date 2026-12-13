import type { BrowserContext } from 'playwright';

import type { Who } from './browser.ts';
import type { Recorder } from './recorder.ts';

export interface Ctx {
  r: Recorder;
  context: BrowserContext;
}

export interface Step {
  id: string;
  /** What the narrator says. Also the on-screen caption. */
  say: string;
  /** How far the camera zooms in on this step's clicks and typing (1 = whole page). */
  zoom?: number;
  run: (ctx: Ctx) => Promise<void>;
}

export interface Video {
  id: string;
  /** Title card at the start. */
  title: string;
  subtitle: string;
  who: Who;
  /** Gets the browser ready before recording starts (not in the video). */
  prepare: (ctx: Omit<Ctx, 'r'>) => Promise<import('playwright').Page>;
  steps: Step[];
}
