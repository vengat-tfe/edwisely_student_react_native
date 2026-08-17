// Phase-1 proctoring for the subjective test screen (feasible, detect-and-warn):
//  • Test chrome: hides the Android nav bar (immersive). Screen keep-awake is held for the
//    WHOLE subjective flow at the SubjectiveFlow level (useKeepScreenAwake — the same shared
//    hook the objective/adaptive exams use), NOT here. The status bar itself is owned by
//    SubjectiveFlow (SystemBars). Both use react-native-edge-to-edge's SystemBars (not
//    expo-navigation-bar / expo-status-bar, which use APIs deprecated under edge-to-edge).
//  • Tab switch / focus loss: AppState background/inactive → logs an integrity
//    event + blurs the screen until the student resumes.
//  • Network: NetInfo → online/offline banner + logs drops.
// NOTE: this DETECTS + warns + logs; it does not hard-block app switching (that
// needs kiosk/lock-task — see Phase 2). No API yet; events are kept in memory.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { SystemBars } from 'react-native-edge-to-edge';

import type { IntegrityEvent, ProctorAction, Severity } from '../types';

export interface ProctorState {
  events: IntegrityEvent[];
  online: boolean;
  justReconnected: boolean;
  blurred: boolean;
  resume: () => void;
  runTrusted: <V>(fn: () => Promise<V>) => Promise<V>;
  /** Report a tab switch — call this from the exam-guard SDK's APP_BACKGROUNDED violation.
   *  No-ops during a trusted in-app interaction (camera/picker), when tab switching is
   *  disabled by config, or if this away-period was already reported. */
  reportTabSwitch: () => void;
}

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
  // Kiosk-prompt grace (Android): the exam-guard kiosk raises the system "Screen pinning → Got it"
  // prompt on entry AND on each return after the student unpinned to leave — each briefly
  // backgrounds the app → a self-inflicted APP_BACKGROUNDED. Ignore tab-switch reporting for a
  // short window so that prompt isn't counted (and can't auto-submit at a low threshold). Genuine
  // switches outside the window still count. iOS has no prompt → armed from the start.
  const armed = useRef(Platform.OS !== 'android');
  const graceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const disarmGrace = useCallback((ms: number): void => {
    if (Platform.OS !== 'android') return;
    armed.current = false;
    if (graceTimer.current) clearTimeout(graceTimer.current);
    graceTimer.current = setTimeout(() => {
      armed.current = true;
    }, ms);
  }, []);

  const stamp = (): string => {
    const t = Math.max(0, Math.floor((Date.now() - startEpoch) / 1000));
    const hh = String(Math.floor(t / 3600)).padStart(2, '0');
    const mm = String(Math.floor((t % 3600) / 60)).padStart(2, '0');
    const ss = String(t % 60).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  };
  const addEvent = (sev: Severity, msg: string): void =>
    setEvents((e) => [...e, { sev, msg, at: stamp() }]);

  // Test chrome (Android immersive nav bar) while the test is active. NOTE: screen keep-awake
  // is intentionally NOT here — it's held for the WHOLE subjective flow at the SubjectiveFlow
  // level (useKeepScreenAwake). Releasing it exactly when the test ends (after a long stretch
  // with no touches, e.g. auto-submit) makes Android re-check the idle timer and lock the
  // screen immediately (which also breaks a manual screen-pin).
  useEffect(() => {
    if (!active) return undefined;
    enterImmersive();
    disarmGrace(3000); // initial kiosk-engage "Screen pinning" prompt on entry
    return () => {
      if (Platform.OS === 'android') SystemBars.setHidden({ navigationBar: false });
      if (graceTimer.current) clearTimeout(graceTimer.current);
    };
  }, [active, disarmGrace]);

  // Foreground return → clear the away flag + re-assert immersive (Android nav bar). The
  // tab-switch REPORTING itself is now driven by the exam-guard SDK (reportTabSwitch below),
  // not by AppState — this listener only handles the return-to-foreground housekeeping.
  useEffect(() => {
    if (!active) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        away.current = false;
        // Returning re-engages the kiosk → the pin prompt appears again → a self-inflicted
        // APP_BACKGROUNDED. Disarm the grace so THAT isn't counted (the real leave was already
        // counted). A genuine re-leave after the window still counts.
        disarmGrace(2500);
        enterImmersive();
      }
    });
    return () => sub.remove();
  }, [active, disarmGrace]);

  // Called from the exam-guard SDK's APP_BACKGROUNDED violation (the "left the exam" signal).
  // Same effect the old AppState path had: blur + integrity log + record the proctoring event
  // (→ backend recordProctorAction → threshold/auto-submit). Guards: skip during a trusted
  // in-app interaction (camera/picker), when config disables tab switching, and dedup one
  // report per away period.
  const reportTabSwitch = useCallback((): void => {
    if (trusted.current) return;
    if (!armed.current) return; // kiosk pin-prompt grace (Android) — see `armed`
    if (disableTabSwitchRef.current) return;
    if (away.current) return;
    away.current = true;
    setBlurred(true);
    addEvent('warn', 'Switched away from the test');
    onActionRef.current?.('tab_switch');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    away.current = false;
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

  return { events, online, justReconnected, blurred, resume, runTrusted, reportTabSwitch };
};
