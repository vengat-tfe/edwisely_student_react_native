// The proctoring decision engine — PURE, no native deps, so it runs the same on iOS,
// Android and in unit tests. It turns a stream of raw detector readings (FaceFrame)
// into debounced ProctorEvents using per-condition hysteresis + cooldown, so a face
// briefly clipping the frame edge doesn't spam violations.
import {
  DEFAULT_FACE_PROCTOR_CONFIG,
  type FaceFrame,
  type FaceProctorConfig,
  type ProctorEvent,
  type ResolvedFaceProctorConfig,
} from './types';

/** The three sustained conditions the engine tracks. */
type Cond = 'noFace' | 'multipleFaces' | 'lookingAway';
const CONDS: Cond[] = ['noFace', 'multipleFaces', 'lookingAway'];

const COND_EVENT: Record<Cond, ProctorEvent['code']> = {
  noFace: 'noFace',
  multipleFaces: 'multipleFaces',
  lookingAway: 'lookingAway',
};

export interface ProctorEngine {
  /** Feed one detector reading; returns any events that tripped on this frame. */
  push: (frame: FaceFrame) => ProctorEvent[];
  /** Reset all internal state (e.g. when a new question begins). */
  reset: () => void;
}

/** Build a stateful engine. Keep ONE instance per monitoring session. */
export const createProctorEngine = (config: FaceProctorConfig = {}): ProctorEngine => {
  const cfg: ResolvedFaceProctorConfig = { ...DEFAULT_FACE_PROCTOR_CONFIG, ...config };

  // when each condition first became continuously true (null = not currently true)
  let since: Record<Cond, number | null> = { noFace: null, multipleFaces: null, lookingAway: null };
  // last time we emitted each condition (for cooldown)
  let lastFired: Record<Cond, number | null> = {
    noFace: null,
    multipleFaces: null,
    lookingAway: null,
  };
  // condition currently in the "already fired, still ongoing" state (fire once per episode)
  let active: Record<Cond, boolean> = { noFace: false, multipleFaces: false, lookingAway: false };
  // did we emit a noFace episode that hasn't been "returned" yet?
  let awaitingReturn = false;

  const evaluate = (f: FaceFrame): Record<Cond, boolean> => ({
    noFace: f.faceCount === 0,
    multipleFaces: f.faceCount >= 2,
    lookingAway:
      cfg.detectGaze &&
      f.faceCount === 1 &&
      ((f.yaw != null && Math.abs(f.yaw) > cfg.gazeYawDeg) ||
        (f.pitch != null && Math.abs(f.pitch) > cfg.gazePitchDeg)),
  });

  const build = (c: Cond, f: FaceFrame): ProctorEvent => ({
    code: COND_EVENT[c],
    at: f.at,
    faceCount: f.faceCount,
    ...(c === 'lookingAway' ? { yaw: f.yaw, pitch: f.pitch } : {}),
  });

  const push = (f: FaceFrame): ProctorEvent[] => {
    const out: ProctorEvent[] = [];
    const now = evaluate(f);

    for (const c of CONDS) {
      if (now[c]) {
        if (since[c] == null) since[c] = f.at;
        const sustained = f.at - (since[c] as number) >= cfg.sustainMs;
        const cooled = lastFired[c] == null || f.at - (lastFired[c] as number) >= cfg.cooldownMs;
        if (sustained && !active[c] && cooled) {
          active[c] = true;
          lastFired[c] = f.at;
          if (c === 'noFace') awaitingReturn = true;
          out.push(build(c, f));
        }
      } else {
        since[c] = null;
        active[c] = false;
      }
    }

    // A single face back on screen after a fired noFace episode → a positive "returned"
    // marker (useful for the consumer to clear a warning banner).
    if (awaitingReturn && f.faceCount === 1) {
      awaitingReturn = false;
      out.push({ code: 'faceReturned', at: f.at, faceCount: 1 });
    }

    return out;
  };

  const reset = (): void => {
    since = { noFace: null, multipleFaces: null, lookingAway: null };
    lastFired = { noFace: null, multipleFaces: null, lookingAway: null };
    active = { noFace: false, multipleFaces: false, lookingAway: false };
    awaitingReturn = false;
  };

  return { push, reset };
};
