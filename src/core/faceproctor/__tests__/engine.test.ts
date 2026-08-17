import { createProctorEngine } from '../engine';
import type { FaceFrame, ProctorEvent } from '../types';

// Feed a run of identical frames `count` faces at `step`ms apart, from t0.
const feed = (
  engine: ReturnType<typeof createProctorEngine>,
  frames: FaceFrame[],
): ProctorEvent['code'][] => frames.flatMap((f) => engine.push(f).map((e) => e.code));

const frame = (faceCount: number, at: number, extra: Partial<FaceFrame> = {}): FaceFrame => ({
  faceCount,
  at,
  ...extra,
});

describe('faceproctor engine', () => {
  it('does not fire before the sustain window', () => {
    const e = createProctorEngine({ sustainMs: 1500 });
    // 0 faces for 1s only → nothing yet
    const codes = feed(e, [frame(0, 0), frame(0, 500), frame(0, 1000)]);
    expect(codes).toEqual([]);
  });

  it('fires noFace once the condition is sustained', () => {
    const e = createProctorEngine({ sustainMs: 1500 });
    const codes = feed(e, [frame(0, 0), frame(0, 1000), frame(0, 1600)]);
    expect(codes).toEqual(['noFace']);
  });

  it('fires multipleFaces when ≥2 faces persist', () => {
    const e = createProctorEngine({ sustainMs: 1000 });
    const codes = feed(e, [frame(2, 0), frame(3, 600), frame(2, 1100)]);
    expect(codes).toEqual(['multipleFaces']);
  });

  it('debounces a brief flicker (face clips the edge for one sample)', () => {
    const e = createProctorEngine({ sustainMs: 1500 });
    // 0 faces briefly, then back to 1 → the noFace timer resets, nothing fires
    const codes = feed(e, [frame(1, 0), frame(0, 500), frame(1, 700), frame(1, 2500)]);
    expect(codes).toEqual([]);
  });

  it('respects the cooldown between repeats of the same event', () => {
    const e = createProctorEngine({ sustainMs: 1000, cooldownMs: 5000 });
    // sustained noFace → fire; keep going → should NOT re-fire until cooldown elapses
    const first = feed(e, [frame(0, 0), frame(0, 1100)]);
    expect(first).toEqual(['noFace']);
    const during = feed(e, [frame(0, 2000), frame(0, 3000)]);
    expect(during).toEqual([]);
  });

  it('emits faceReturned after a noFace episode when a single face is back', () => {
    const e = createProctorEngine({ sustainMs: 1000 });
    const codes = feed(e, [frame(0, 0), frame(0, 1100), frame(1, 1500)]);
    expect(codes).toEqual(['noFace', 'faceReturned']);
  });

  it('lookingAway is off by default and on when enabled past the yaw threshold', () => {
    const off = createProctorEngine({ sustainMs: 1000 });
    expect(feed(off, [frame(1, 0, { yaw: 80 }), frame(1, 1100, { yaw: 80 })])).toEqual([]);

    const on = createProctorEngine({ sustainMs: 1000, detectGaze: true, gazeYawDeg: 35 });
    expect(feed(on, [frame(1, 0, { yaw: 80 }), frame(1, 1100, { yaw: 80 })])).toEqual([
      'lookingAway',
    ]);
  });

  it('reset() clears state so a new question starts fresh', () => {
    const e = createProctorEngine({ sustainMs: 1000 });
    feed(e, [frame(0, 0), frame(0, 1100)]);
    e.reset();
    // after reset, the sustain timer restarts from the next frames
    const codes = feed(e, [frame(0, 2000), frame(0, 2500)]);
    expect(codes).toEqual([]); // only 500ms sustained post-reset
  });
});
