import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Freeze,
  Img,
  interpolate,
  OffthreadVideo,
  Sequence,
  staticFile,
  useCurrentFrame,
} from 'remotion';

import {
  cameraAt,
  cursorAt,
  END_MS,
  FPS,
  H,
  outputAt,
  segmentAt,
  sourceAt,
  TITLE_MS,
  W,
  type Segment,
  type Timeline,
} from './timeline';

// Don's colours (from the quote emails)
const BROWN = '#3d3126';
const CREAM = '#fdf9f4';
const TAN = '#c4b49e';

const f = (ms: number) => Math.round((ms / 1000) * FPS);
const fade = (frame: number, a: number, b: number, c: number, d: number) =>
  interpolate(frame, [a, b, c, d], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

export type TutorialProps = {
  timeline: Timeline | null;
  next?: string;
};

export const Tutorial: React.FC<TutorialProps> = ({ timeline: tl, next }) => {
  if (!tl) return <AbsoluteFill style={{ background: CREAM }} />;
  const contentEnd = TITLE_MS + tl.contentMs;
  return (
    <AbsoluteFill
      style={{ background: BROWN, fontFamily: 'Segoe UI, Arial, sans-serif' }}
    >
      <Sequence from={f(TITLE_MS - 600)} durationInFrames={f(tl.contentMs + 600)}>
        <Screen tl={tl} offset={TITLE_MS - 600} />
      </Sequence>
      {tl.segments.map(
        (s) =>
          s.voice && (
            <Sequence
              key={s.id}
              from={f(s.out0 + 200)}
              durationInFrames={f(s.voice.duration * 1000 + 400)}
            >
              <Audio src={staticFile(s.voice.file)} />
            </Sequence>
          )
      )}
      <Sequence durationInFrames={f(TITLE_MS)}>
        <TitleCard
          title={tl.script.title}
          subtitle={tl.script.subtitle}
          length={f(TITLE_MS)}
        />
      </Sequence>
      <Sequence from={f(contentEnd)} durationInFrames={f(END_MS)}>
        <EndCard next={next} />
      </Sequence>
    </AbsoluteFill>
  );
};

const TitleCard: React.FC<{ title: string; subtitle: string; length: number }> = ({
  title,
  subtitle,
  length,
}) => {
  const frame = useCurrentFrame();
  const out = interpolate(frame, [length - 15, length], [1, 0], {
    extrapolateLeft: 'clamp',
  });
  const rise = interpolate(frame, [0, 20], [30, 0], { extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill
      style={{
        background: CREAM,
        opacity: out,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 40,
      }}
    >
      <Img
        src={staticFile('logo.svg')}
        style={{ width: 620, opacity: fade(frame, 0, 15, 999, 1000) }}
      />
      <div
        style={{
          transform: `translateY(${rise}px)`,
          textAlign: 'center',
          opacity: fade(frame, 5, 20, 999, 1000),
        }}
      >
        <div
          style={{
            color: TAN,
            fontSize: 40,
            letterSpacing: 4,
            textTransform: 'uppercase',
          }}
        >
          {subtitle}
        </div>
        <div
          style={{
            color: BROWN,
            fontSize: 92,
            fontWeight: 600,
            fontFamily: 'Georgia, serif',
          }}
        >
          {title}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const EndCard: React.FC<{ next?: string }> = ({ next }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill
      style={{
        background: CREAM,
        opacity: interpolate(frame, [0, 15], [0, 1], { extrapolateRight: 'clamp' }),
        alignItems: 'center',
        justifyContent: 'center',
        gap: 36,
      }}
    >
      <Img src={staticFile('logo.svg')} style={{ width: 520 }} />
      <div
        style={{
          color: BROWN,
          fontSize: 64,
          fontFamily: 'Georgia, serif',
          textAlign: 'center',
        }}
      >
        {next ? (
          <>
            <div
              style={{
                color: TAN,
                fontSize: 36,
                letterSpacing: 4,
                textTransform: 'uppercase',
              }}
            >
              Up next
            </div>
            {next}
          </>
        ) : (
          "That's everything!"
        )}
      </div>
    </AbsoluteFill>
  );
};

/** The recording, framed by the camera, with the cursor, click marks and captions on top. */
const Screen: React.FC<{ tl: Timeline; offset: number }> = ({ tl, offset }) => {
  const frame = useCurrentFrame();
  const t = offset + (frame / FPS) * 1000;
  const cam = cameraAt(tl, t);
  const k = W / tl.rec.width; // page px -> video px
  const x0 = cam.cx - tl.rec.width / 2 / cam.zoom;
  const y0 = cam.cy - tl.rec.height / 2 / cam.zoom;
  const toScreen = (p: { x: number; y: number }) => ({
    x: (p.x - x0) * cam.zoom * k,
    y: (p.y - y0) * cam.zoom * k,
  });
  const src = sourceAt(tl, Math.max(TITLE_MS, t));
  const seg = segmentAt(tl, t);

  return (
    <AbsoluteFill style={{ background: BROWN }}>
      <AbsoluteFill
        style={{
          transformOrigin: '0 0',
          transform: `scale(${cam.zoom}) translate(${-x0 * k}px, ${-y0 * k}px)`,
        }}
      >
        <Footage tl={tl} offset={offset} />
      </AbsoluteFill>
      <ClickMarks tl={tl} t={t} toScreen={toScreen} zoom={cam.zoom * k} />
      <Cursor at={toScreen(cursorAt(tl.rec, src))} pressed={pressAmount(tl, t)} />
      <Caption seg={seg} t={t} />
    </AbsoluteFill>
  );
};

const VIDEO = (tl: Timeline) => staticFile(`rec/${tl.rec.name}/screen.mp4`);

/** Plays each step's footage, holding its first and last frames as the voice needs. */
const Footage: React.FC<{ tl: Timeline; offset: number }> = ({ tl, offset }) => {
  const style = { width: W, height: H };
  return (
    <>
      <Sequence durationInFrames={f(TITLE_MS - offset)}>
        <Freeze frame={0}>
          <OffthreadVideo src={VIDEO(tl)} style={style} muted />
        </Freeze>
      </Sequence>
      {tl.segments.flatMap((s: Segment) => {
        const play = s.src1 - s.src0;
        const hold = s.out1 - s.out0 - s.pre - play;
        const at = (ms: number) => f(ms - offset);
        return [
          <Sequence
            key={`${s.id}-pre`}
            from={at(s.out0)}
            durationInFrames={Math.max(1, f(s.pre))}
          >
            <Freeze frame={0}>
              <OffthreadVideo
                src={VIDEO(tl)}
                style={style}
                muted
                trimBefore={f(s.src0)}
              />
            </Freeze>
          </Sequence>,
          <Sequence
            key={`${s.id}-play`}
            from={at(s.out0 + s.pre)}
            durationInFrames={Math.max(1, f(play))}
          >
            <OffthreadVideo src={VIDEO(tl)} style={style} muted trimBefore={f(s.src0)} />
          </Sequence>,
          hold > 30 && (
            <Sequence
              key={`${s.id}-hold`}
              from={at(s.out0 + s.pre + play)}
              durationInFrames={Math.max(1, f(hold))}
            >
              <Freeze frame={0}>
                <OffthreadVideo
                  src={VIDEO(tl)}
                  style={style}
                  muted
                  trimBefore={Math.max(0, f(s.src1) - 1)}
                />
              </Freeze>
            </Sequence>
          ),
        ];
      })}
    </>
  );
};

const clicks = (tl: Timeline) =>
  tl.rec.events.flatMap((e) =>
    e.type === 'click' ? [{ ...e, out: outputAt(tl, e.t) }] : []
  );

/** 0..1: how far the mouse button is pressed, for the cursor's squeeze. */
function pressAmount(tl: Timeline, t: number) {
  for (const c of clicks(tl)) {
    const d = t - c.out;
    if (d > -60 && d < 220) return 1 - Math.abs(d - 80) / 160;
  }
  return 0;
}

/**
 * Before each click a glowing box shows where the mouse is going, then a ripple shows the
 * click itself.
 */
const ClickMarks: React.FC<{
  tl: Timeline;
  t: number;
  toScreen: (p: { x: number; y: number }) => { x: number; y: number };
  zoom: number;
}> = ({ tl, t, toScreen, zoom }) => (
  <>
    {clicks(tl).map((c, i) => {
      const d = t - c.out;
      if (d < -1100 || d > 500) return null;
      const tl0 = toScreen({ x: c.box.x, y: c.box.y });
      const pad = 10;
      const ring = interpolate(d, [-1100, -700, 150, 500], [0, 1, 1, 0], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
      const ripple = d >= 0 && d < 700 ? d / 700 : null;
      const at = toScreen(c.at);
      return (
        <React.Fragment key={i}>
          <div
            style={{
              position: 'absolute',
              left: tl0.x - pad,
              top: tl0.y - pad,
              width: c.box.width * zoom + pad * 2,
              height: c.box.height * zoom + pad * 2,
              borderRadius: 14,
              border: '5px solid #ffb703',
              boxShadow: '0 0 0 6px rgba(255,183,3,0.25), 0 0 40px rgba(255,183,3,0.6)',
              opacity: ring,
            }}
          />
          {ripple !== null && (
            <div
              style={{
                position: 'absolute',
                left: at.x - 70 * ripple,
                top: at.y - 70 * ripple,
                width: 140 * ripple,
                height: 140 * ripple,
                borderRadius: '50%',
                border: '6px solid #ffb703',
                opacity: 1 - ripple,
              }}
            />
          )}
        </React.Fragment>
      );
    })}
  </>
);

/** A large arrow pointer that squeezes a little when it clicks. */
const Cursor: React.FC<{ at: { x: number; y: number }; pressed: number }> = ({
  at,
  pressed,
}) => (
  <svg
    width={56}
    height={56}
    viewBox='0 0 28 28'
    style={{
      position: 'absolute',
      left: at.x - 6,
      top: at.y - 3,
      transform: `scale(${1 - 0.15 * pressed})`,
      transformOrigin: '6px 3px',
      filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.35))',
    }}
  >
    <path
      d='M3 1.5 L3 22 L8.5 16.8 L12.3 25.2 L16 23.6 L12.3 15.4 L19.6 15.2 Z'
      fill='#111'
      stroke='#fff'
      strokeWidth={1.8}
      strokeLinejoin='round'
    />
  </svg>
);

/** The narration as a caption, the spoken word highlighted. */
const Caption: React.FC<{ seg: Segment; t: number }> = ({ seg, t }) => {
  if (!seg.voice) return null;
  const local = (t - seg.out0 - 200) / 1000;
  const opacity = interpolate(
    t,
    [seg.out0, seg.out0 + 250, seg.out1 - 250, seg.out1],
    [0, 1, 1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );
  return (
    <AbsoluteFill
      style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 54 }}
    >
      <div
        style={{
          maxWidth: 1500,
          color: '#fff',
          fontSize: 30,
          lineHeight: 1.35,
          fontWeight: 700,
          textAlign: 'center',
          opacity,
          WebkitTextStroke: '1px rgba(0,0,0,0.9)',
          letterSpacing: 0.4,
          paintOrder: 'stroke fill',
          textShadow:
            '0 0 3px rgba(0,0,0,0.9), 0 0 6px rgba(0,0,0,0.7), 0 1px 10px rgba(0,0,0,0.5)',
        }}
      >
        {seg.voice.words.map((w, i) => (
          <span key={i} style={{ opacity: local >= w.start ? 1 : 0.5 }}>
            {w.text}{' '}
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};
