// Live Guided Access state (iOS). Driven by the library's `onGuidedAccessChange` subscription,
// which is backed by iOS's own UIAccessibilityGuidedAccessStatusDidChangeNotification — so a
// session start/end lands INSTANTLY instead of up to a poll apart. Polling is kept as a fallback
// (older library builds / a native module that failed to attach), along with a re-check whenever
// the app returns to the foreground.
//
// ⚠️ This is "a Guided Access SESSION is running", NOT "the toggle in Settings > Accessibility >
// Guided Access is on" — iOS exposes no API for that toggle, so "on but not started" reads exactly
// like "off". Don't present this as the Settings state.
//
// It also REMEMBERS that Guided Access has been seen running on this device. iOS exposes no API for
// "is the Guided Access toggle ON in Settings" — only "is a session active right now" — so having
// once seen a session is our only proof the one-time Settings setup is done. The setup panel uses
// `hasUsedGuidedAccess()` to skip straight to "triple-click → Start" for returning students.
//
// ⚠️ PLATFORM: iOS-only. Guided Access doesn't exist on Android → always `false` there, no polling.
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { isGuidedAccessActive, onGuidedAccessChange } from 'react-native-exam-guard';

import { storage } from '@core/storage';

const IS_IOS = Platform.OS === 'ios';
/** Device-level (not per-user): the Guided Access setting belongs to the iPhone, not the account. */
const USED_KEY = 'guidedAccess.usedOnDevice';

/** True once a Guided Access session has been seen on this device (so Settings setup is done). */
export const hasUsedGuidedAccess = (): boolean => storage.getBoolean(USED_KEY) === true;

/** One Guided Access check (iOS) that also records "seen on this device". Never throws; `false`
 *  on Android or when the check fails. Shared by the hook below and GuidedAccessExitHost. */
export const checkGuidedAccess = async (): Promise<boolean> => {
  if (!IS_IOS) return false;
  const on = await isGuidedAccessActive();
  if (on && !hasUsedGuidedAccess()) storage.setBoolean(USED_KEY, true);
  return on;
};

/** Forget the "set up on this device" claim — the evidence says the Settings toggle is OFF again. */
export const clearGuidedAccessUsed = (): void => storage.remove(USED_KEY);

export interface GuidedAccessSetup {
  /** Is the one-time Settings setup believed done? (Drives the ticked step 1 — inferred.) */
  done: boolean;
  /** Is a Guided Access session running right now? `null` until the first check. */
  active: boolean | null;
  /** The claim is wrong (the student said so) — forget it now. */
  markNotDone: () => void;
}

/** When the "set up" claim first looked doubtful (ms since epoch). PERSISTED: the setup panel
 *  re-mounts whenever its popup refreshes, and a component-state timer would restart each time and
 *  never fire. Cleared whenever a real session is seen. */
const DOUBT_KEY = 'guidedAccess.setupDoubtSince';

/**
 * "Step 1 is already done" state for the setup panel, re-evaluated continuously.
 *
 * ⚠️ iOS exposes NO API for the Guided Access TOGGLE in Settings — `isGuidedAccessEnabled` reports
 * only whether a SESSION IS RUNNING. So this is the closest the app can get:
 *   • a running session → `done` (and remembered for next time);
 *   • otherwise the remembered claim is trusted for `graceMs`, then dropped, so the panel falls
 *     back to showing step 1 with Open Settings. The countdown start is stored, so a re-mount can't
 *     restart it — and it is re-armed as soon as a session is seen again.
 * `markNotDone` lets the student say it outright (tapping the ticked step).
 *
 * ⚠️ PLATFORM: iOS-only. Always `{ done: false, active: false }` on Android.
 */
export const useGuidedAccessSetup = (graceMs = 6000): GuidedAccessSetup => {
  const [done, setDone] = useState(() => IS_IOS && hasUsedGuidedAccess());
  const active = useGuidedAccessActive(IS_IOS);

  const markNotDone = useCallback(() => {
    clearGuidedAccessUsed();
    storage.remove(DOUBT_KEY);
    setDone(false);
  }, []);

  useEffect(() => {
    if (!IS_IOS || active === null) return undefined;
    // A session is running — that's proof, so tick it (and start the next doubt window clean).
    if (active) {
      storage.remove(DOUBT_KEY);
      setDone(true);
      return undefined;
    }
    if (!done) return undefined;
    // No session: trust the remembered claim only until the grace window runs out.
    let since = storage.getNumber(DOUBT_KEY);
    if (since === undefined || since > Date.now()) {
      since = Date.now();
      storage.setNumber(DOUBT_KEY, since);
    }
    const left = since + graceMs - Date.now();
    if (left <= 0) {
      setDone(false);
      return undefined;
    }
    const t = setTimeout(() => setDone(false), left);
    return () => clearTimeout(t);
  }, [done, active, graceMs]);

  return { done, active, markNotDone };
};

/**
 * @param enabled     poll only while true (e.g. while a gate is showing).
 * @param intervalMs  poll cadence.
 * @returns `null` until the first iOS check lands, then whether a Guided Access session is ACTIVE
 *          right now. A failed check reads as `false` (never trap a student on a broken check).
 */
export const useGuidedAccessActive = (enabled: boolean, intervalMs = 1000): boolean | null => {
  const [active, setActive] = useState<boolean | null>(IS_IOS ? null : false);

  useEffect(() => {
    if (!IS_IOS || !enabled) return undefined;
    let alive = true;
    const check = async (): Promise<void> => {
      const next = await checkGuidedAccess();
      if (alive) setActive(next);
    };
    void check();
    // Instant path: iOS tells us the moment a session starts or ends.
    const unsubscribe = onGuidedAccessChange((next) => {
      if (!alive) return;
      if (next && !hasUsedGuidedAccess()) storage.setBoolean(USED_KEY, true);
      setActive(next);
    });
    // Fallback path: still poll (cheap) so a missing/old native module can't leave us stale.
    const id = setInterval(() => void check(), intervalMs);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void check();
    });
    return () => {
      alive = false;
      unsubscribe();
      clearInterval(id);
      sub.remove();
    };
  }, [enabled, intervalMs]);

  return active;
};
