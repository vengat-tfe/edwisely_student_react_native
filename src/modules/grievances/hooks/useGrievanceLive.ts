// Live updates for grievances over the shared realtime seam (feature id 51). Subscribes the
// student's own room and the college-wide settings room for as long as it is mounted, batches
// events (~500 ms), de-dupes by event_id, then invalidates only what is loaded. Invalidation
// keeps the current data on screen while it refetches (no spinner flash). Best-effort: the app
// works fully off REST if the socket is down. Connect / background / foreground is owned by
// `useRealtimeLifecycle` (RootNavigator); a missed event surfaces as `onGap` → refetch.
import { useCallback, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { useRealtimeChannel, type RealtimeEnvelope, type SubIntent } from '@core/realtime';
import { showToast } from '@core/utils';

import { summarizeGrievanceEvents, type GrievanceLiveEvent } from '../liveEvents';
import { grievanceKeys } from './useGrievances';

const FEATURE_ID = 51;
const BATCH_MS = 500;

// The backend pins student_id to the caller — no id is sent.
const STUDENT_ROOM: SubIntent = { featureId: FEATURE_ID, scope: 'student' };
const FEATURE_ROOM: SubIntent = { featureId: FEATURE_ID, scope: 'feature' };

export const useGrievanceLive = (enabled: boolean): void => {
  const qc = useQueryClient();
  const buffer = useRef<GrievanceLiveEvent[]>([]);
  const seen = useRef<Set<string>>(new Set());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Bumped on unmount / disable so a flush scheduled by a stale subscription does nothing.
  const generation = useRef(0);

  const flush = useCallback(
    (gen: number) => {
      timer.current = null;
      if (gen !== generation.current) return;
      const events = buffer.current;
      buffer.current = [];
      const { settings, toasts } = summarizeGrievanceEvents(events, seen.current);
      // The detail screen reads the list entry, so one list refetch covers an open detail too.
      void qc.invalidateQueries({ queryKey: grievanceKeys.list() });
      // SLA numbers ride on the eligibility (config) query.
      if (settings) void qc.invalidateQueries({ queryKey: grievanceKeys.config() });
      toasts.forEach((t) => showToast(t));
    },
    [qc],
  );

  const schedule = useCallback(() => {
    if (timer.current) return;
    const gen = generation.current;
    timer.current = setTimeout(() => flush(gen), BATCH_MS);
  }, [flush]);

  useEffect(() => {
    if (!enabled) return undefined;
    generation.current += 1;
    return () => {
      generation.current += 1;
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      buffer.current = [];
    };
  }, [enabled]);

  const handlers = {
    onEvent: (e: RealtimeEnvelope) => {
      buffer.current.push(e as unknown as GrievanceLiveEvent);
      schedule();
    },
    // Missed messages → silent refetch (cached data stays visible meanwhile).
    onGap: () => {
      void qc.invalidateQueries({ queryKey: grievanceKeys.list() });
      void qc.invalidateQueries({ queryKey: grievanceKeys.config() });
    },
    onError: () => undefined, // best-effort; fail silently
  };

  useRealtimeChannel(STUDENT_ROOM, handlers, enabled);
  useRealtimeChannel(FEATURE_ROOM, handlers, enabled);
};
