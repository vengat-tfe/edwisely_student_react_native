// Server state via TanStack Query (NEVER Redux). Query keys are colocated.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useAppState } from '@core/hooks';
import { useRealtimeChannel, type RealtimeEnvelope } from '@core/realtime';
import { ensureOnline, hideLoader, showAlert, showLoader, showToast } from '@core/utils';

import { isValidationError, liveClassApi, serverMessage } from '../services/liveClassApi';
import type { LiveClass, LiveClassScope } from '../types';
import { FAST_REFRESH_MS, SLOW_REFRESH_MS, needsFastRefresh, serverNow } from '../utils';

export const liveClassKeys = {
  all: ['live-class'] as const,
  list: (scope: LiveClassScope) => [...liveClassKeys.all, 'list', scope] as const,
  detail: (id: number) => [...liveClassKeys.all, 'detail', id] as const,
};

/** Upcoming / past list. Polls every 20 s only while a class is live or near a boundary (§6.1).
 *  `silent`: the screen shows its own "Couldn't load live classes · Retry" state (web parity)
 *  instead of the global popup. */
export const useLiveClasses = (scope: LiveClassScope, enabled = true) =>
  useQuery({
    queryKey: liveClassKeys.list(scope),
    queryFn: () => liveClassApi.list(scope),
    enabled,
    meta: { silent: true },
    // Upcoming: 20 s near a class boundary, else every 60 s while the module is open (QA #47 — a
    // class cancelled by the faculty otherwise stayed on the card as a greyed-out Join until a
    // manual refresh, whenever the realtime nudge didn't arrive). Past never changes underneath.
    refetchInterval: (query) =>
      scope !== 'upcoming'
        ? false
        : needsFastRefresh(query.state.data, serverNow())
          ? FAST_REFRESH_MS
          : SLOW_REFRESH_MS,
  });

export const useLiveClassDetail = (liveClassId: number) =>
  useQuery({
    queryKey: liveClassKeys.detail(liveClassId),
    queryFn: () => liveClassApi.detail(liveClassId),
    enabled: liveClassId > 0,
    meta: { silent: true }, // the screen shows an inline error with Retry
    refetchInterval: (query) => {
      const d = query.state.data;
      return d && needsFastRefresh([d], serverNow()) ? FAST_REFRESH_MS : false;
    },
  });

/** Ticking SERVER-synced clock (QA #29) so status / countdowns move between refetches and agree
 *  with the server's `closes_at` / start / end, whatever the phone's own clock says. */
export const useNow = (intervalMs: number): number => {
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
};

/** Silent refetch of every Live Class query (list + any open detail). */
export const useRefreshLiveClasses = (): (() => void) => {
  const qc = useQueryClient();
  return useCallback(() => void qc.invalidateQueries({ queryKey: liveClassKeys.all }), [qc]);
};

/** Refetch on return to foreground (§6.1) — the global client has refetchOnWindowFocus off. */
export const useRefreshOnForeground = (): void => {
  const appState = useAppState();
  const refresh = useRefreshLiveClasses();
  const prev = useRef(appState);
  useEffect(() => {
    if (prev.current !== 'active' && appState === 'active') refresh();
    prev.current = appState;
  }, [appState, refresh]);
};

/** Mark a check-in answered in a cached class, so its banner hides at once (web parity). */
const markResponded = (c: LiveClass, checkinId: number): LiveClass =>
  c.active_checkin?.id === checkinId
    ? { ...c, active_checkin: { ...c.active_checkin, responded: true } }
    : c;

/** Join + check-in actions (global blocking loader → toast / alert, per CLAUDE.md). */
export const useLiveClassActions = () => {
  const qc = useQueryClient();
  const refresh = useRefreshLiveClasses();

  // §6.3: call joinLiveClass on EVERY tap (it logs the click + marks attempted) and open the link
  // it returns — never a cached one. The platform app opens the link if installed.
  const join = useCallback(
    async (liveClassId: number): Promise<void> => {
      if (!ensureOnline()) return;
      showLoader('Joining…');
      try {
        const url = await liveClassApi.join(liveClassId);
        hideLoader();
        await Linking.openURL(url).catch(() =>
          showAlert('Could not open the meeting link on this device.'),
        );
      } catch (e) {
        hideLoader();
        showAlert(serverMessage(e, "Couldn't join this class. Please try again."));
        if (isValidationError(e)) refresh();
      }
    },
    [refresh],
  );

  // §6.4: "Marked present" / "Already marked present" are both success → mark it answered in the
  // cache (banner hides immediately). A failure (closed / not open / not found) → show it, then
  // refresh so the banner reflects the server.
  const checkIn = useCallback(
    async (checkinId: number): Promise<void> => {
      showLoader('Marking…');
      try {
        const msg = await liveClassApi.respondCheckin(checkinId);
        qc.setQueriesData<LiveClass[]>({ queryKey: [...liveClassKeys.all, 'list'] }, (rows) =>
          rows?.map((r) => markResponded(r, checkinId)),
        );
        qc.setQueriesData<LiveClass | null>({ queryKey: [...liveClassKeys.all, 'detail'] }, (d) =>
          d ? markResponded(d, checkinId) : d,
        );
        showToast(msg);
      } catch (e) {
        showAlert(serverMessage(e, "Couldn't mark your attendance. Please try again."));
        refresh();
      } finally {
        hideLoader();
      }
    },
    [qc, refresh],
  );

  return { join, checkIn };
};

// ── Realtime (§8) ─────────────────────────────────────────────────────────────
// Events are hints — re-fetch over REST (polling stays the fallback). Every student-relevant event
// (checkin_opened, ended, cancelled, updated) simply refreshes the list + detail.
const LIVE_CLASS_FEATURE_ID = 28;
const MAX_CHANNELS = 10; // "subscribe to the next ~10 classes in the upcoming list"

// A burst of events across the ~10 channels (a check-in opening, an update, …) collapses into ONE
// refetch, 500 ms after the last event — same as the web.
const REALTIME_DEBOUNCE_MS = 500;
let realtimeTimer: ReturnType<typeof setTimeout> | null = null;
const debounced = (fn: () => void): void => {
  if (realtimeTimer) clearTimeout(realtimeTimer);
  realtimeTimer = setTimeout(() => {
    realtimeTimer = null;
    fn();
  }, REALTIME_DEBOUNCE_MS);
};

/** One mount-scoped channel per class: `live_class:{env}.{college}.activity.{id}`. */
export const useLiveClassChannel = (liveClassId: number): void => {
  const refresh = useRefreshLiveClasses();
  useRealtimeChannel(
    { featureId: LIVE_CLASS_FEATURE_ID, scope: 'activity', activityId: liveClassId },
    {
      onEvent: (e: RealtimeEnvelope) => {
        if (e.type.startsWith('live_class.')) debounced(refresh);
      },
      onGap: () => debounced(refresh),
    },
  );
};

/** Ids of the classes to keep a channel open for — the next ~10 upcoming/live ones. */
export const useChannelClassIds = (): number[] => {
  const { data } = useLiveClasses('upcoming');
  return (data ?? []).slice(0, MAX_CHANNELS).map((c) => c.id);
};
