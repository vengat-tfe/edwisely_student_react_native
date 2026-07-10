// Proctoring for the adaptive exam, per handoff §7 mapped to mobile:
//   monitoringStarted on exam start · app background/foreground → tabHidden/tabVisible
//   · connectivity loss/regain → networkDisconnected/networkReconnected.
// Every call is FIRE-AND-FORGET — never awaited by the question loop, errors swallowed.
//
// ⚠️ Offline gotcha handled here: a POST fired while offline would trip the global
// "No internet" alert in @core/api request(). emit() therefore pre-checks the network
// snapshot and queues events (original timestamps kept) until connectivity returns.
//
// ⚠️ PLATFORM: identical on iOS + Android (AppState + NetInfo via @core/hooks). iOS
// counts `inactive` (app switcher / notification shade) as a switch too — accepted.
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
  // Did we actually reach `background` (a real app-switch), vs. just a transient `inactive`
  // blip that returned to `active`? Gates the return-to-foreground warning so it only fires
  // for a genuine round-trip.
  const backgroundedRef = useRef(false);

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
  // Only a real `background` counts as ONE switch. iOS emits `active → inactive → background`
  // (so counting `inactive` too made one minimize worth 2), and for benign blips (Control
  // Center, notification shade, biometric/permission sheet) it goes `active → inactive →
  // active` WITHOUT ever backgrounding — those must not count or warn at all.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (!activeRef.current) return;
      if (s === 'background') {
        backgroundedRef.current = true;
        countRef.current += 1;
        // Write-through BEFORE the emit — a synchronous MMKV write is the one thing that
        // reliably persists even as the OS is tearing the app down.
        storage.setNumber(switchesKey(practiceIdRef.current), countRef.current);
        setTabSwitchCount(countRef.current);
        emitRef.current('tabHidden', { count: countRef.current });
      } else if (s === 'active' && backgroundedRef.current) {
        backgroundedRef.current = false;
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
