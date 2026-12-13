// Generates the voiceover with ElevenLabs: one clip per step, with word timings for the
// captions. Clips are cached by text and voice, so only changed lines cost characters.
//   pnpm voice            all videos
//   pnpm voice quotes     one video
//   pnpm voice --dry      count the characters it would use, generate nothing
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { scriptOf, videos } from '../record/videos/index.ts';
import { demo, TUTORIAL } from './env.ts';

// Chris: middle-aged, down-to-earth American. Override with ELEVENLABS_VOICE_ID.
const DEFAULT_VOICE = 'iP95p4xoKVk53GoZ742B';
const MODEL = 'eleven_multilingual_v2';
const SETTINGS = { stability: 0.55, similarity_boost: 0.75, style: 0.1, speed: 0.92 };

const dry = process.argv.includes('--dry');
const only = process.argv.slice(2).find((a) => !a.startsWith('--'));

export interface Word {
  text: string;
  start: number; // seconds
  end: number;
}
export interface VoiceClip {
  id: string;
  file: string;
  duration: number; // seconds
  words: Word[];
}

/** Characters with times -> words with times, for word-by-word captions. */
function toWords(a: {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}) {
  const words: Word[] = [];
  let cur: Word | null = null;
  a.characters.forEach((ch, i) => {
    if (/\s/.test(ch)) {
      if (cur) words.push(cur);
      cur = null;
      return;
    }
    if (!cur) cur = { text: '', start: a.character_start_times_seconds[i], end: 0 };
    cur.text += ch;
    cur.end = a.character_end_times_seconds[i];
  });
  if (cur) words.push(cur);
  return words;
}

async function main() {
  const d = dry ? null : demo();
  const voice = d?.voiceId || DEFAULT_VOICE;
  let total = 0;

  for (const video of videos.filter((v) => !only || v.id === only)) {
    const script = scriptOf(video);
    const dir = resolve(TUTORIAL, 'public/voice', video.id);
    mkdirSync(dir, { recursive: true });
    const clips: VoiceClip[] = [];

    for (const [i, step] of script.steps.entries()) {
      const hash = createHash('sha1')
        .update(JSON.stringify([step.say, voice, MODEL, SETTINGS]))
        .digest('hex')
        .slice(0, 12);
      const file = `${step.id}-${hash}.mp3`;
      const meta = resolve(dir, `${step.id}-${hash}.json`);
      if (existsSync(meta)) {
        clips.push(JSON.parse(readFileSync(meta, 'utf8')));
        continue;
      }
      total += step.say.length;
      if (dry) {
        console.log(`  would generate ${video.id}/${step.id} (${step.say.length} chars)`);
        continue;
      }
      if (!d!.elevenLabsKey)
        throw new Error('ELEVENLABS_API_KEY is not set in ../.env.local');

      console.log(`  ${video.id}/${step.id}`);
      const res = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${voice}/with-timestamps?output_format=mp3_44100_128`,
        {
          method: 'POST',
          headers: { 'xi-api-key': d!.elevenLabsKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: step.say,
            model_id: MODEL,
            voice_settings: SETTINGS,
            // Neighbouring lines keep the tone even from clip to clip
            previous_text: script.steps[i - 1]?.say,
            next_text: script.steps[i + 1]?.say,
          }),
        }
      );
      if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${await res.text()}`);
      const body = (await res.json()) as {
        audio_base64: string;
        alignment: Parameters<typeof toWords>[0];
      };
      writeFileSync(resolve(dir, file), Buffer.from(body.audio_base64, 'base64'));
      const words = toWords(body.alignment);
      const clip: VoiceClip = {
        id: step.id,
        file: `voice/${video.id}/${file}`,
        duration: body.alignment.character_end_times_seconds.at(-1) ?? 0,
        words,
      };
      writeFileSync(meta, JSON.stringify(clip));
      clips.push(clip);
    }
    if (!dry) writeFileSync(resolve(dir, 'voice.json'), JSON.stringify(clips, null, 2));
  }
  console.log(
    dry ? `${total} characters to generate` : `Done (${total} characters used)`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
