// Lines the screen recording up with the voiceover. Each step's footage plays at normal
// speed; if the narration runs longer, the last frame holds until it finishes. Source
// times are the recording's (ms); output times are the finished video's (ms).
import type { RecEvent, Recording, Box, Point } from '../record/recorder';
import type { VoiceClip } from '../scripts/voice';

export type { Box, Point, RecEvent, Recording, VoiceClip };

export interface Script {
  id: string;
  title: string;
  subtitle: string;
  steps: { id: string; say: string; zoom: number }[];
}

export const FPS = 30;
export const W = 1920;
export const H = 1080;
export const TITLE_MS = 3500;
export const END_MS = 4000;
// The narrator starts a moment before the footage moves
const PRE_MS = 500;
const AFTER_VOICE_MS = 700;

export interface Segment {
  id: string;
  say: string;
  zoom: number;
  focus: Box | null;
  voice: VoiceClip | null;
  out0: number; // output start
  out1: number; // output end
  src0: number; // source start
  src1: number; // source end
  pre: number;
}

export interface Timeline {
  script: Script;
  rec: Recording;
  segments: Segment[];
  contentMs: number;
  totalMs: number;
}

const union = (boxes: Box[]): Box | null => {
  if (!boxes.length) return null;
  const x0 = Math.min(...boxes.map((b) => b.x));
  const y0 = Math.min(...boxes.map((b) => b.y));
  const x1 = Math.max(...boxes.map((b) => b.x + b.width));
  const y1 = Math.max(...boxes.map((b) => b.y + b.height));
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
};

export function buildTimeline(
  script: Script,
  rec: Recording,
  voice: VoiceClip[]
): Timeline {
  const marks = rec.events.filter(
    (e): e is Extract<RecEvent, { type: 'step' }> => e.type === 'step'
  );
  let out = TITLE_MS;
  const segments = script.steps.map((s): Segment => {
    const src0 = marks.find((m) => m.id === s.id)?.t ?? 0;
    const src1 = marks[marks.findIndex((m) => m.id === s.id) + 1]?.t ?? rec.duration;
    const clip = voice.find((v) => v.id === s.id) ?? null;
    const need = clip ? clip.duration * 1000 + AFTER_VOICE_MS : 0;
    const len = PRE_MS + Math.max(src1 - src0, need - PRE_MS);
    const inStep = rec.events.filter(
      (e) =>
        (e.type === 'click' && e.t >= src0 && e.t < src1) ||
        (e.type === 'type' && e.t0 >= src0 && e.t0 < src1) ||
        (e.type === 'move' && e.t0 >= src0 && e.t0 < src1)
    );
    const focus = union(
      inStep.flatMap((e) =>
        e.type === 'click'
          ? [e.box]
          : e.type === 'type' && e.box
            ? [e.box]
            : // Where the mouse points: what the narrator is talking about
              e.type === 'move'
              ? [{ x: e.to.x - 40, y: e.to.y - 20, width: 80, height: 40 }]
              : []
      )
    );
    const seg = {
      id: s.id,
      say: s.say,
      zoom: s.zoom,
      focus,
      voice: clip,
      out0: out,
      out1: out + len,
      src0,
      src1,
      pre: PRE_MS,
    };
    out += len;
    return seg;
  });
  return {
    script,
    rec,
    segments,
    contentMs: out - TITLE_MS,
    totalMs: out + END_MS,
  };
}

export const segmentAt = (tl: Timeline, outMs: number) =>
  tl.segments.find((s) => outMs < s.out1) ?? tl.segments[tl.segments.length - 1];

/** Recording time shown at this output time. */
export function sourceAt(tl: Timeline, outMs: number) {
  const s = segmentAt(tl, outMs);
  const local = outMs - s.out0 - s.pre;
  return Math.min(s.src1, s.src0 + Math.max(0, local));
}

/** First output time at which the recording reaches this source time. */
export function outputAt(tl: Timeline, srcMs: number) {
  const s =
    tl.segments.find((x) => srcMs >= x.src0 && srcMs < x.src1) ??
    tl.segments[tl.segments.length - 1];
  return s.out0 + s.pre + (srcMs - s.src0);
}

const ease = (p: number) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Where the mouse is (page px) at a recording time. */
export function cursorAt(rec: Recording, srcMs: number): Point {
  let pos: Point = { x: rec.width / 2, y: rec.height / 2 };
  for (const e of rec.events) {
    if (e.type !== 'move') continue;
    if (srcMs < e.t0) break;
    if (srcMs >= e.t1) {
      pos = e.to;
      continue;
    }
    const p = ease((srcMs - e.t0) / Math.max(1, e.t1 - e.t0));
    return {
      x: e.from.x + (e.to.x - e.from.x) * p,
      y: e.from.y + (e.to.y - e.from.y) * p,
    };
  }
  return pos;
}

export interface Camera {
  zoom: number;
  cx: number; // page px at the middle of the view
  cy: number;
}

function cameraFor(rec: Recording, s: Segment | undefined): Camera {
  const full = { zoom: 1, cx: rec.width / 2, cy: rec.height / 2 };
  if (!s || s.zoom <= 1 || !s.focus) return full;
  // Don't zoom so far that the things being clicked don't all fit
  const zoom = Math.min(
    s.zoom,
    (rec.width * 0.85) / Math.max(1, s.focus.width),
    (rec.height * 0.8) / Math.max(1, s.focus.height)
  );
  if (zoom <= 1.05) return full;
  const hw = rec.width / 2 / zoom;
  const hh = rec.height / 2 / zoom;
  return {
    zoom,
    cx: clamp(s.focus.x + s.focus.width / 2, hw, rec.width - hw),
    // Sit the subject a little above the middle, clear of the caption at the bottom
    cy: clamp(s.focus.y + s.focus.height / 2 + hh * 0.25, hh, rec.height - hh),
  };
}

const CAMERA_MOVE_MS = 900;

/** The camera eases from the last step's framing to this one's as the step begins. */
export function cameraAt(tl: Timeline, outMs: number): Camera {
  const i = tl.segments.indexOf(segmentAt(tl, outMs));
  const s = tl.segments[i];
  const from = cameraFor(tl.rec, tl.segments[i - 1]);
  const to = cameraFor(tl.rec, s);
  const p = ease(clamp((outMs - s.out0) / CAMERA_MOVE_MS, 0, 1));
  return {
    zoom: from.zoom + (to.zoom - from.zoom) * p,
    cx: from.cx + (to.cx - from.cx) * p,
    cy: from.cy + (to.cy - from.cy) * p,
  };
}
