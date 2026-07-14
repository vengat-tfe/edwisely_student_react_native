// Proctoring for the adaptive exam, per handoff §7 mapped to mobile:
//   monitoringStarted on exam start · app background/foreground → tabHidden/tabVisible
//   · connectivity loss/regain → networkDisconnected/networkReconnected.
// Every call is FIRE-AND-FORGET — never awaited by the question loop, errors swallowed.
//
// ⚠️ Offline gotcha handled here: a POST fired while offline would trip the global
// "No internet" alert in @core/api request(). emit() therefore pre-checks the network
// snapshot and queues events (original timestamps kept) until connectivity returns.
//
// ⚠️ PLATFORM: identical on iOS + Android (AppState + NetInfo via @core/hooks). ONE leave of
// the exam = ONE count, whatever the student does from the minimised / app-switcher state
// (reopen us, switch to another app, or swipe-kill). iOS counts `inactive` (app switcher /
// notification shade / Face ID / permission sheet) as that leave too — accepted (see the
// AppState effect below for why and the false-positive trade-off).
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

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

  // App switches → tabHidden {count} / tabVisible (+ runner callback for warnings).
  // ONE leave of the exam = ONE count. We increment on the FIRST non-active state so that:
  //   • iOS `active → inactive → background` (minimise → switch to another app) counts ONCE,
  //     on the `inactive`, NOT twice — the later `background` is absorbed by the open episode.
  //   • iOS `active → inactive → active` (peek the app switcher / minimise and come straight
  //     back — the screenshot state) is now counted too; previously it was MISSED because it
  //     never reached `background`.
  //   • a swipe-kill from the switcher is already counted (at `inactive`) and persisted, so
  //     the boot-time reconciliation re-enforces it on reopen — see useTestRunner boot().
  //   • Android (which may jump straight to `background`) still counts once, on whichever
  //     state it reports first.
  // ⚠️ PLATFORM: iOS trade-off — the app switcher and benign system `inactive` blips (Control
  // Center, notification shade, Face ID / permission sheet, incoming-call banner) are the SAME
  // AppState from JS, so those now count as a leave too. Accepted to satisfy "minimise must
  // count"; if it proves too aggressive in testing, gate the count behind a short debounce
  // (start a timer on `inactive`, cancel it if we return to `active` within ~400ms).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (!activeRef.current) return;
      if ((s === 'inactive' || s === 'background') && !awayRef.current) {
        // Student left the exam view — open the episode and count this leave exactly once.
        awayRef.current = true;
        countRef.current += 1;
        // Write-through BEFORE the emit — a synchronous MMKV write is the one thing that
        // reliably persists even as the OS is tearing the app down (swipe-kill from here).
        // Persisting at the earliest point (`inactive`) is what makes a kill still count.
        storage.setNumber(switchesKey(practiceIdRef.current), countRef.current);
        setTabSwitchCount(countRef.current);
        emitRef.current('tabHidden', { count: countRef.current });
      } else if (s === 'active' && awayRef.current) {
        // Back in the exam — close the episode and run the warn / auto-submit check.
        awayRef.current = false;
        emitRef.current('tabVisible');
        onTabReturnRef.current(countRef.current);
      }
    });
    return () => sub.remove();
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
