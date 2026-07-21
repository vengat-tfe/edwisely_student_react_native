// Proctoring for the adaptive exam, per handoff §7 mapped to mobile:
//   monitoringStarted on exam start · app background/foreground → tabHidden/tabVisible
//   · connectivity loss/regain → networkDisconnected/networkReconnected.
// Every call is FIRE-AND-FORGET — never awaited by the question loop, errors swallowed.
//
// ⚠️ Offline gotcha handled here: a POST fired while offline would trip the global
// "No internet" alert in @core/api request(). emit() therefore pre-checks the network
// snapshot and queues events (original timestamps kept) until connectivity returns.
//
// ⚠️ PLATFORM: ONE leave of the exam = ONE count on both platforms (AppState + NetInfo via
// @core/hooks). iOS reports the notification shade / Control Center / app-switcher / Face ID as
// an `inactive` AppState `change`. Android's notification-shade / status-bar pull-down NEVER
// changes AppState, so it's caught via the Android-only AppState `blur`/`focus` events
// (= `onWindowFocusChanged`; no-op on iOS). Duplicate and rapid-fire signals are de-duped into a
// single leave — see the AppState effect below.
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { getNetworkSnapshot, useNetwork } from '@core/hooks';
import { storage } from '@core/storage';

import { practiceTestsApi } from '../services/practiceTestsApi';
import type { ProctorEventCode } from '../types';

interface QueuedEvent {
  eventCode: ProctorEventCode;
  metadata?: Record<string, unknown>;
  timestamp: string;
}

const QUEUE_CAP = 20;

// Debounce window for closing an "away" episode — collapses a rapid leave→return→leave (the iOS
// notification-bar `inactive → active → inactive` double-blip, and Android's paired blur +
// background for one app-switch) into a single counted leave.
const RETURN_GRACE_MS = 700;

// ── app-switch count persistence (survives a full app-kill) ─────────────────────
// MMKV is SYNCHRONOUS, so the write inside the background handler lands before the OS can
// terminate the process. The count is then re-read on resume and re-enforced against the
// limit — closing the "kill the app to reset the counter" bypass. Keyed per practice_id.
const switchesKey = (practiceId: number): string => `pt.proctor.switches.${practiceId}`;
export const readPersistedSwitches = (practiceId: number): number =>
  storage.getNumber(switchesKey(practiceId)) ?? 0;
export const clearPersistedSwitches = (practiceId: number): void =>
  storage.remove(switchesKey(practiceId));

export interface ProctorEventsApi {
  /** Total app switches this session (seeded from the server's tab_switch_count on resume). */
  tabSwitchCount: number;
  /** Log one event now (used by the runner for warningIssued / autoSubmitTriggered). */
  emit: (eventCode: ProctorEventCode, metadata?: Record<string, unknown>) => void;
}

export const useProctorEvents = (
  practiceId: number,
  active: boolean,
  initialTabSwitches: number,
  onTabReturn: (count: number) => void,
): ProctorEventsApi => {
  const [tabSwitchCount, setTabSwitchCount] = useState(initialTabSwitches);
  const countRef = useRef(initialTabSwitches);
  const queueRef = useRef<QueuedEvent[]>([]);
  const activeRef = useRef(active);
  activeRef.current = active;
  const practiceIdRef = useRef(practiceId);
  const onTabReturnRef = useRef(onTabReturn);
  onTabReturnRef.current = onTabReturn;
  // Are we currently in an "away" episode — i.e. the student has left the exam view? An
  // episode OPENS on the first transition out of `active` (`inactive` OR `background`,
  // whichever the OS reports first) and CLOSES on the return to `active`. It's what makes
  // one leave count exactly once and gates the return-to-foreground warning.
  const awayRef = useRef(false);

  const send = (e: QueuedEvent): void => {
    void practiceTestsApi
      .proctorExam({ practiceId: practiceIdRef.current, ...e })
      .catch(() => undefined);
  };

  const emitRef = useRef<(code: ProctorEventCode, metadata?: Record<string, unknown>) => void>(
    () => {},
  );
  emitRef.current = (eventCode, metadata) => {
    const event: QueuedEvent = { eventCode, metadata, timestamp: new Date().toISOString() };
    if (!getNetworkSnapshot().isConnected) {
      if (queueRef.current.length < QUEUE_CAP) queueRef.current.push(event);
      return;
    }
    send(event);
  };

  // New session (mount or retake): reset the counter and open monitoring.
  useEffect(() => {
    if (!active) return;
    practiceIdRef.current = practiceId;
    countRef.current = initialTabSwitches;
    setTabSwitchCount(initialTabSwitches);
    emitRef.current('monitoringStarted', {
      assessmentId: practiceId,
      sessionId: `${practiceId}-${Date.now()}`,
    });
    // initialTabSwitches is part of the same boot payload as practiceId — never changes alone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [practiceId, active]);

  // Leaving the exam view → tabHidden {count} · returning → tabVisible (+ runner warn/auto-submit).
  // TWO signal sources feed ONE episode so a leave counts EXACTLY once:
  //   • AppState `change` → `inactive`/`background` — minimise, app-switch, swipe-kill (both
  //     platforms); on iOS also the Control Center / notification shade / Face ID / permission
  //     sheet (iOS surfaces those as `inactive`).
  //   • AppState `blur`/`focus` — ⚠️ ANDROID ONLY (registered under a Platform guard: the native
  //     `appStateFocusChange` event they use is undeclared on iOS's RCTAppState and throws if
  //     registered). They map to `onWindowFocusChanged`, the only signal for the Android
  //     notification-shade / status-bar pull-down (which never changes AppState). iOS catches the
  //     shade via `change → inactive` instead.
  // The episode OPENS on the first leave signal (count once + persist). To absorb duplicate /
  // rapid-fire signals it CLOSES on a DEBOUNCED return — a leave cancels a pending close — so
  //   • one app-switch that fires both `blur` and `change`→`background` counts once, and
  //   • the iOS notification-bar `inactive → active → inactive` double-blip stays ONE leave
  //     (previously it was sometimes counted as two).
  useEffect(() => {
    let closeTimer: ReturnType<typeof setTimeout> | null = null;
    const cancelClose = (): void => {
      if (closeTimer) {
        clearTimeout(closeTimer);
        closeTimer = null;
      }
    };
    const onLeave = (): void => {
      if (!activeRef.current) return;
      cancelClose(); // a leave inside the grace window → same episode, keep it open
      if (awayRef.current) return; // already away — don't re-count this episode
      awayRef.current = true;
      countRef.current += 1;
      // Write-through BEFORE the emit — a synchronous MMKV write is the one thing that reliably
      // persists even as the OS tears the app down (swipe-kill from here); it's what makes a kill
      // still count on the boot-time reconciliation (see useTestRunner boot()).
      storage.setNumber(switchesKey(practiceIdRef.current), countRef.current);
      setTabSwitchCount(countRef.current);
      emitRef.current('tabHidden', { count: countRef.current });
    };
    const onReturn = (): void => {
      if (!activeRef.current || !awayRef.current) return;
      cancelClose();
      // Debounce the close: finalise (tabVisible + warn/auto-submit) only after a quiet gap, so a
      // rapid leave→return→leave collapses into the single episode opened above.
      closeTimer = setTimeout(() => {
        closeTimer = null;
        if (!awayRef.current) return;
        awayRef.current = false;
        emitRef.current('tabVisible');
        onTabReturnRef.current(countRef.current);
      }, RETURN_GRACE_MS);
    };
    const changeSub = AppState.addEventListener('change', (s) => {
      if (s === 'inactive' || s === 'background') onLeave();
      else if (s === 'active') onReturn();
    });
    // ⚠️ PLATFORM: Android ONLY. `blur`/`focus` map to the native `appStateFocusChange` event,
    // which iOS's RCTAppState does NOT declare — registering it there throws ("not a supported
    // event type"). iOS already catches the notification shade via `change → inactive`, so it
    // needs neither. The soft keyboard doesn't fire these, and the runner uses absolute-fill
    // overlays (not RN `Modal`, which WOULD) — so neither false-counts on Android.
    const focusSubs =
      Platform.OS === 'android'
        ? [
            AppState.addEventListener('blur', onLeave), // notification shade / status-bar pull-down
            AppState.addEventListener('focus', onReturn),
          ]
        : [];
    return () => {
      cancelClose();
      changeSub.remove();
      focusSubs.forEach((s) => s.remove());
    };
  }, []);

  // Connectivity transitions → network events; on reconnect flush the offline queue.
  const { isConnected } = useNetwork();
  const prevConnectedRef = useRef(isConnected);
  useEffect(() => {
    const was = prevConnectedRef.current;
    prevConnectedRef.current = isConnected;
    if (!activeRef.current || was === isConnected) return;
    if (!isConnected) {
      emitRef.current('networkDisconnected');
      return;
    }
    const queued = queueRef.current;
    queueRef.current = [];
    queued.forEach(send);
    emitRef.current('networkReconnected');
  }, [isConnected]);

  return { tabSwitchCount, emit: (code, metadata) => emitRef.current(code, metadata) };
};
