// Mid-exam permission watchdog (Android). While a test is being taken, a student could revoke
// a permission the proctoring relies on:
//   • READ_PHONE_STATE → incoming-call detection stops (a real security downgrade)
//   • Do Not Disturb access → calls stop being fully silenced
// Both are gated at entry by the pre-flight; this re-checks them CONTINUOUSLY so a mid-test
// revocation is caught. The consumer BLOCKS the exam UI while `lost` is set (like the kiosk
// lockdown-lost overlay) and offers the re-grant, then it clears automatically once re-granted.
//
// ⚠️ PLATFORM: Android-only. iOS has neither concept, so this is a permanent no-op there.
import { useEffect, useRef, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import { isDndAccessGranted, requestDndAccess } from 'react-native-exam-guard';

/** Which required permission was revoked mid-exam (checked in this priority order). */
export type ExamPermission = 'PHONE_STATE' | 'DND';

const READ_PHONE_STATE = PermissionsAndroid.PERMISSIONS.READ_PHONE_STATE;
const POLL_MS = 4000;

const phoneGranted = async (): Promise<boolean> => {
  if (Platform.OS !== 'android' || !READ_PHONE_STATE) return true;
  try {
    return await PermissionsAndroid.check(READ_PHONE_STATE);
  } catch {
    return true; // can't determine → don't false-alarm
  }
};

export interface ExamPermissionWatch {
  /** The revoked permission (blocks the exam), or null when all are granted. */
  lost: ExamPermission | null;
  /** Open the OS prompt/settings to re-grant the currently-lost permission. */
  regrant: () => void;
}

/**
 * @param active   true while the exam is being taken (poll only then).
 * @param onLost   fired ONCE per revocation episode — record a proctoring event here.
 */
export const useExamPermissionWatch = (
  active: boolean,
  onLost?: (perm: ExamPermission) => void,
): ExamPermissionWatch => {
  const [lost, setLost] = useState<ExamPermission | null>(null);
  const onLostRef = useRef(onLost);
  onLostRef.current = onLost;
  // Latest `lost` without re-arming the interval each change.
  const lostRef = useRef<ExamPermission | null>(null);
  lostRef.current = lost;

  useEffect(() => {
    if (!active || Platform.OS !== 'android') return undefined;
    let cancelled = false;
    const check = async (): Promise<void> => {
      // Phone-state first (higher impact), then DND.
      const next: ExamPermission | null = !(await phoneGranted())
        ? 'PHONE_STATE'
        : !(await isDndAccessGranted())
          ? 'DND'
          : null;
      if (cancelled) return;
      const prev = lostRef.current;
      if (next !== prev) {
        setLost(next);
        if (next && next !== prev) onLostRef.current?.(next); // report on each NEW loss
      }
    };
    void check(); // immediate, then poll
    const id = setInterval(() => void check(), POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [active]);

  const regrant = (): void => {
    if (lostRef.current === 'PHONE_STATE') {
      if (READ_PHONE_STATE) void PermissionsAndroid.request(READ_PHONE_STATE);
    } else if (lostRef.current === 'DND') {
      requestDndAccess();
    }
  };

  return { lost, regrant };
};
