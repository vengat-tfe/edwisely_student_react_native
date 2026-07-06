// Phase-1 proctoring for the subjective test screen (feasible, detect-and-warn):
//  • Test chrome: hides the Android nav bar (immersive) + keep-awake. The status
//    bar itself is owned by SubjectiveFlow (SystemBars). Both use react-native-edge-to-edge's
//    SystemBars (not expo-navigation-bar / expo-status-bar, which use APIs deprecated under
//    edge-to-edge).
//  • Tab switch / focus loss: AppState background/inactive → logs an integrity
//    event + blurs the screen until the student resumes.
//  • Network: NetInfo → online/offline banner + logs drops.
// NOTE: this DETECTS + warns + logs; it does not hard-block app switching (that
// needs kiosk/lock-task — see Phase 2). No API yet; events are kept in memory.
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { SystemBars } from 'react-native-edge-to-edge';

import type { IntegrityEvent, ProctorAction, Severity } from '../types';

export interface ProctorState {
  events: IntegrityEvent[];
  online: boolean;
  justReconnected: boolean;
  blurred: boolean;
  resume: () => void;
  runTrusted: <V>(fn: () => Promise<V>) => Promise<V>;
}

const TAG = 'subjective-test';

const enterImmersive = (): void => {
  // Only manage the Android nav bar here (hide it; swipe reveals it transiently by
  // default under edge-to-edge). The STATUS BAR (icon style) is owned by SubjectiveFlow
  // via SystemBars, so we don't touch it here.
  if (Platform.OS === 'android') {
    SystemBars.setHidden({ navigationBar: true });
  }
};

export const useProctoring = (
  active: boolean,
  startEpoch: number,
  /** Reports a proctoring violation (tab switch / full screen exit) to the backend. */
  onAction?: (action: ProctorAction) => void,
  /** When true (proctoring_config.disable_tab_switch), tab switching is allowed:
   *  no warn popup, no event log, no recordProctorAction (and so no auto-submit). */
  disableTabSwitch = false,
): ProctorState => {
  const [events, setEvents] = useState<IntegrityEvent[]>([]);
  const [online, setOnline] = useState(true);
  const [justReconnected, setJustReconnected] = useState(false);
  const [blurred, setBlurred] = useState(false);
  const wasOffline = useRef(false);
  // Latest onAction without resubscribing the AppState listener each render.
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;
  const disableTabSwitchRef = useRef(disableTabSwitch);
  disableTabSwitchRef.current = disableTabSwitch;
  // True while the app is in the background/inactive, so one switch-away (which
  // can emit inactive→background) reports a single tab_switch.
  const away = useRef(false);
  // True while a TRUSTED in-app interaction (camera / file picker) is running, so
  // the AppState background it causes isn't flagged as a tab switch.
  const trusted = useRef(false);

  const stamp = (): string => {
    const t = Math.max(0, Math.floor((Date.now() - startEpoch) / 1000));
    const hh = String(Math.floor(t / 3600)).padStart(2, '0');
    const mm = String(Math.floor((t % 3600) / 60)).padStart(2, '0');
    const ss = String(t % 60).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  };
  const addEvent = (sev: Severity, msg: string): void =>
    setEvents((e) => [...e, { sev, msg, at: stamp() }]);

  // Test chrome + keep-awake while the test is active.
  useEffect(() => {
    if (!active) return;
    enterImmersive();
    void activateKeepAwakeAsync(TAG);
    return () => {
      deactivateKeepAwake(TAG);
      if (Platform.OS === 'android') SystemBars.setHidden({ navigationBar: false });
    };
  }, [active]);

  // Tab switch / focus loss → log + blur; re-assert immersive on return.
  useEffect(() => {
    if (!active) return;
    const sub = AppState.addEventListener('change', (state) => {
      // Ignore the background/foreground cycle caused by our own picker/camera.
      if (trusted.current) {
        if (state === 'active') enterImmersive();
        return;
      }
      if (state === 'background' || state === 'inactive') {
        // Tab-switch monitoring disabled by config → allow switching silently
        // (no popup, no event log, no recordProctorAction → no auto-submit).
        if (disableTabSwitchRef.current) return;
        // Report once per away period (iOS can emit inactive then background).
        if (!away.current) {
          away.current = true;
          setBlurred(true);
          addEvent(
            'warn',
            state === 'background' ? 'Switched away from the test' : 'Test window lost focus',
          );
          // Tab switch / app left / incoming call → record the proctoring event.
          onActionRef.current?.('tab_switch');
        }
      } else if (state === 'active') {
        away.current = false;
        enterImmersive();
      }
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // Network status.
  useEffect(() => {
    if (!active) return;
    const unsub = NetInfo.addEventListener((state) => {
      const isOnline = state.isConnected !== false;
      setOnline(isOnline);
      if (!isOnline) {
        wasOffline.current = true;
        addEvent('info', 'Network connection dropped');
      } else if (wasOffline.current) {
        wasOffline.current = false;
        setJustReconnected(true);
        setTimeout(() => setJustReconnected(false), 2500);
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const resume = (): void => {
    setBlurred(false);
    enterImmersive();
  };

  // Run an in-app system interaction (camera / file picker) WITHOUT tripping the
  // tab-switch monitor. Keeps the suppression on briefly after it returns so the
  // trailing "active" transition is absorbed.
  const runTrusted = async <V>(fn: () => Promise<V>): Promise<V> => {
    trusted.current = true;
    try {
      return await fn();
    } finally {
      setTimeout(() => {
        trusted.current = false;
        if (active) enterImmersive();
      }, 800);
    }
  };

  return { events, online, justReconnected, blurred, resume, runTrusted };
};
