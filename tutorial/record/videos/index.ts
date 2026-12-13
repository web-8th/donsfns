import type { Video } from '../types.ts';
import { quotesVideo } from './1-quotes.ts';
import { clientVideo } from './2-client.ts';
import { activityVideo } from './3-activity.ts';

// In recording order: each part uses what the one before it did
export const videos: Video[] = [quotesVideo, clientVideo, activityVideo];

/** The narration and camera plan, without the browser code (for voice and Remotion). */
export const scriptOf = (v: Video) => ({
  id: v.id,
  title: v.title,
  subtitle: v.subtitle,
  steps: v.steps.map(({ id, say, zoom }) => ({ id, say, zoom: zoom ?? 1 })),
});
