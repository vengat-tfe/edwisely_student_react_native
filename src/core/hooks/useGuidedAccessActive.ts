// Live Guided Access state (iOS). iOS has no JS event for "Guided Access started/ended", and ending
// it doesn't reliably move AppState, so this POLLS the exam-guard check while `enabled`, plus an
// immediate re-check whenever the app returns to the foreground (back from Settings).
//
// It also REMEMBERS that Guided Access has been seen running on this device. iOS exposes no API for
// "is the Guided Access toggle ON in Settings" — only "is a session active right now" — so having
// once seen a session is our only proof the one-time Settings setup is done. The setup panel uses
// `hasUsedGuidedAccess()` to skip straight to "triple-click → Start" for returning students.
//
// ⚠️ PLATFORM: iOS-only. Guided Access doesn't exist on Android → always `false` there, no polling.
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { isGuidedAccessActive } from 'react-native-exam-guard';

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
    const id = setInterval(() => void check(), intervalMs);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void check();
    });
    return () => {
      alive = false;
      clearInterval(id);
      sub.remove();
    };
  }, [enabled, intervalMs]);

  return active;
};
