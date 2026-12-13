import React from 'react';
import { Composition, staticFile, type CalculateMetadataFunction } from 'remotion';

import {
  buildTimeline,
  FPS,
  H,
  W,
  type Recording,
  type Script,
  type VoiceClip,
} from './timeline';
import { Tutorial, type TutorialProps } from './Tutorial';

const PARTS = [
  { id: 'quotes', next: 'What your customer sees' },
  { id: 'client', next: 'Activity and Settings' },
  { id: 'activity', next: undefined },
];

const getJson = async <T,>(path: string): Promise<T | null> => {
  const res = await fetch(staticFile(path));
  return res.ok ? ((await res.json()) as T) : null;
};

const metadata =
  (id: string): CalculateMetadataFunction<TutorialProps> =>
  async ({ props }) => {
    const [rec, script, voice] = await Promise.all([
      getJson<Recording>(`rec/${id}/events.json`),
      getJson<Script>(`rec/${id}/script.json`),
      getJson<VoiceClip[]>(`voice/${id}/voice.json`),
    ]);
    if (!rec || !script) return { durationInFrames: FPS * 5, props };
    const timeline = buildTimeline(script, rec, voice ?? []);
    return {
      durationInFrames: Math.ceil((timeline.totalMs / 1000) * FPS),
      props: { ...props, timeline },
    };
  };

export const Root: React.FC = () => (
  <>
    {PARTS.map((p, i) => (
      <Composition
        key={p.id}
        id={`${i + 1}-${p.id}`}
        component={Tutorial}
        fps={FPS}
        width={W}
        height={H}
        durationInFrames={FPS * 5}
        defaultProps={{ timeline: null, next: p.next }}
        calculateMetadata={metadata(p.id)}
      />
    ))}
  </>
);
