// A tiny, backend-agnostic accumulator for proctor events: keeps a per-code tally, the
// latest event, and a ready-to-show banner message. Reusable by any module for an
// on-screen "monitoring" indicator. The actual backend logging (mapping codes to a
// proctoring API) stays in the consuming module — @core must not import @modules.
import { useCallback, useMemo, useRef, useState } from 'react';

import type { ProctorEvent, ProctorEventCode } from './types';

/** Non-lifecycle codes that count as integrity flags. */
export type ProctorFlagCode = Exclude<
  ProctorEventCode,
  'monitoringStarted' | 'monitoringStopped' | 'faceReturned'
>;

const BANNER: Record<ProctorFlagCode, string> = {
  cameraUnavailable: 'Camera unavailable — enable it to continue.',
  noFace: 'Your face is not visible. Stay centred in frame.',
  multipleFaces: 'More than one person detected in frame.',
  lookingAway: 'Please face the camera.',
};

export interface ProctorLog {
  /** Pass this straight to <FaceProctorCamera onEvent>. */
  onEvent: (event: ProctorEvent) => void;
  /** How many times each flag code has fired this session. */
  counts: Record<ProctorFlagCode, number>;
  /** Total integrity flags (sum of counts) — excludes lifecycle + faceReturned. */
  flagged: number;
  /** The most recent event (any code). */
  last: ProctorEvent | null;
  /**
   * Banner for the LAST flag event. ⚠️ It does NOT self-clear for every code: the only event
   * that clears it is `faceReturned`, which the engine emits solely after a `noFace` episode.
   * A `multipleFaces` or `lookingAway` banner therefore stays up after the condition ends,
   * because events alone never say "this stopped" — and it cannot be fixed with a timeout
   * either, since a sustained condition fires only once (the engine holds it `active`).
   * For a banner that tracks the CURRENT state, drive the UI from `onFaceMetrics` instead —
   * that fires every sample and reports what is true right now. Use this one for
   * event-shaped surfaces (history, counts), not live status.
   */
  banner: string | null;
  /** Clear all state (e.g. on a new question). */
  reset: () => void;
}

const zeroCounts = (): Record<ProctorFlagCode, number> => ({
  cameraUnavailable: 0,
  noFace: 0,
  multipleFaces: 0,
  lookingAway: 0,
});

const isFlag = (code: ProctorEventCode): code is ProctorFlagCode =>
  code !== 'monitoringStarted' && code !== 'monitoringStopped' && code !== 'faceReturned';

/**
 * Accumulate proctor events for UI. `onExternal` (optional) is invoked for EVERY event so
 * the consumer can additionally forward it to a backend log — kept as a ref so it never
 * causes the returned `onEvent` to change identity.
 */
export const useProctorLog = (onExternal?: (event: ProctorEvent) => void): ProctorLog => {
  const [counts, setCounts] = useState<Record<ProctorFlagCode, number>>(zeroCounts);
  const [last, setLast] = useState<ProctorEvent | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const externalRef = useRef(onExternal);
  externalRef.current = onExternal;

  const onEvent = useCallback((event: ProctorEvent): void => {
    externalRef.current?.(event);
    setLast(event);
    if (event.code === 'faceReturned') {
      setBanner(null);
      return;
    }
    // Capture the narrowed code in a local const so the type guard survives into the
    // setCounts closure (TS drops property narrowing across function boundaries).
    const code = event.code;
    if (isFlag(code)) {
      setCounts((c) => ({ ...c, [code]: c[code] + 1 }));
      setBanner(BANNER[code]);
    }
  }, []);

  const reset = useCallback((): void => {
    setCounts(zeroCounts());
    setLast(null);
    setBanner(null);
  }, []);

  const flagged = useMemo(() => Object.values(counts).reduce((sum, n) => sum + n, 0), [counts]);

  return { onEvent, counts, flagged, last, banner, reset };
};
