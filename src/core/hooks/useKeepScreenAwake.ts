// Keep the device screen ON (no dim / auto-lock) while a screen is active — for TEST-TAKING
// screens, where the student can read a long question for minutes without touching the
// display and must never have it lock mid-answer.
//
// Cross-platform: expo-keep-awake maps to Android FLAG_KEEP_SCREEN_ON and iOS
// `isIdleTimerDisabled` — same behaviour on both, nothing platform-specific to branch on.
//
// Scope it to the answering screen ONLY (not intro / results / receipt): the lock is released
// on unmount and whenever `active` flips false, so normal auto-lock returns the moment the
// student submits or leaves. Backgrounding the app releases it at the OS level too.
//
// `tag` namespaces the lock so concurrent/nested screens can't release each other's.
import { useEffect } from 'react';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

/**
 * @param active true while the screen should stay awake (e.g. `screen === 'test'`).
 * @param tag    unique per screen — e.g. 'objective-exam'.
 */
export const useKeepScreenAwake = (active: boolean, tag: string): void => {
  useEffect(() => {
    if (!active) return undefined;
    // Failure here is non-fatal (the screen just dims as usual) — never break the exam.
    void activateKeepAwakeAsync(tag).catch(() => {});
    // Wrapped in a block: deactivateKeepAwake returns a promise, and an effect cleanup must
    // return void (returning the promise would be read as a cleanup function).
    return () => {
      void deactivateKeepAwake(tag);
    };
  }, [active, tag]);
};
