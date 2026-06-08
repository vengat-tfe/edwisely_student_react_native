// Phase-1 proctoring for the subjective test screen (feasible, detect-and-warn):
//  • Full screen: hides the status bar + Android nav bar (immersive) + keep-awake.
//  • Tab switch / focus loss: AppState background/inactive → logs an integrity
//    event + blurs the screen until the student resumes.
//  • Network: NetInfo → online/offline banner + logs drops.
// NOTE: this DETECTS + warns + logs; it does not hard-block app switching (that
// needs kiosk/lock-task — see Phase 2). No API yet; events are kept in memory.
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, StatusBar } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as NavigationBar from 'expo-navigation-bar';

import type { IntegrityEvent, Severity } from '../types';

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
  StatusBar.setHidden(true, 'fade');
  if (Platform.OS === 'android') {
    void NavigationBar.setVisibilityAsync('hidden');
    void NavigationBar.setBehaviorAsync('overlay-swipe');
  }
};

export const useProctoring = (active: boolean, startEpoch: number): ProctorState => {
  const [events, setEvents] = useState<IntegrityEvent[]>([]);
  const [online, setOnline] = useState(true);
  const [justReconnected, setJustReconnected] = useState(false);
  const [blurred, setBlurred] = useState(false);
  const wasOffline = useRef(false);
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

  // Full screen + keep-awake while the test is active.
  useEffect(() => {
    if (!active) return;
    enterImmersive();
    void activateKeepAwakeAsync(TAG);
    return () => {
      StatusBar.setHidden(false, 'fade');
      deactivateKeepAwake(TAG);
      if (Platform.OS === 'android') void NavigationBar.setVisibilityAsync('visible');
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
        setBlurred(true);
        addEvent(
          'warn',
          state === 'background' ? 'Switched away from the test' : 'Test window lost focus',
        );
      } else if (state === 'active') {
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
