import { NativeEventEmitter, NativeModules, Platform } from 'react-native';

const { ExamGuardNative } = NativeModules;

/**
 * Is Do Not Disturb / notification-policy access currently granted? (Android only.)
 * Used to RE-CHECK mid-exam whether the student has revoked it. iOS → always true (no such
 * concept; pre-flight never gates DND there).
 */
export async function isDndAccessGranted(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    return !!(await (
      ExamGuardNative as { isNotificationPolicyAccessGranted?: () => Promise<boolean> } | undefined
    )?.isNotificationPolicyAccessGranted?.());
  } catch {
    return true; // can't determine → don't false-alarm
  }
}

/**
 * Open the system Do Not Disturb / Notification-Policy access screen so the student can
 * grant it (Android only). With it, CallDetectionGuard can fully silence incoming calls
 * during the exam instead of leaving them on vibrate. Re-run `runPreFlightCheck()` after the
 * user returns; `DND_ACCESS_MISSING` then clears.
 *
 * iOS: **no-op** — there is no equivalent concept, and pre-flight never raises this failure
 * on iOS (the DND check is Android-gated).
 */
export function requestDndAccess(): void {
  if (Platform.OS === 'android') {
    (
      ExamGuardNative as { requestNotificationPolicyAccess?: () => void } | undefined
    )?.requestNotificationPolicyAccess?.();
  }
}

/**
 * Is a Guided Access session currently ACTIVE? (iOS only.) Lets the host app show a "how to exit
 * Guided Access" reminder only when the student actually turned it on — not on every exam end.
 * Android → always false (Guided Access is an iOS-only concept). Never throws.
 */
export async function isGuidedAccessActive(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    return !!(await (
      ExamGuardNative as { isGuidedAccessEnabled?: () => Promise<boolean> } | undefined
    )?.isGuidedAccessEnabled?.());
  } catch {
    return false; // can't determine → don't nag
  }
}

/**
 * Fire the system call-screening role request (Android only) so incoming cellular calls can be
 * auto-rejected during the exam. It's a one-time OS prompt; the student picks this app as the
 * "Caller ID & spam app". Re-run `runPreFlightCheck()` after; `CALL_SCREENING_ROLE_MISSING`
 * then clears.
 *
 * iOS: **no-op** — no such role, and pre-flight never raises this failure on iOS.
 */
export function requestCallScreeningRole(): void {
  if (Platform.OS === 'android') {
    (
      ExamGuardNative as { requestCallScreeningRole?: () => void } | undefined
    )?.requestCallScreeningRole?.();
  }
}

/**
 * Subscribe to Guided Access SESSION start/end (iOS). Backed by iOS's own
 * `UIAccessibilityGuidedAccessStatusDidChangeNotification`, so the callback fires the instant a
 * session begins or ends — no polling delay. It also fires once on subscribe with the current
 * state.
 *
 * ⚠️ This reports a RUNNING SESSION, never the Settings > Accessibility > Guided Access toggle:
 * iOS exposes no API for that toggle, so "on in Settings but not started" looks exactly like
 * "off". Android → no-op (returns a no-op unsubscribe).
 *
 * @returns unsubscribe — always call it from the effect cleanup.
 */
export function onGuidedAccessChange(listener: (active: boolean) => void): () => void {
  if (Platform.OS !== 'ios' || !ExamGuardNative) return () => {};
  try {
    const emitter = new NativeEventEmitter(ExamGuardNative);
    const sub = emitter.addListener('onGuidedAccessStatusChange', (e: { active?: boolean }) =>
      listener(!!e?.active),
    );
    (ExamGuardNative as { startGuidedAccessMonitor?: () => void }).startGuidedAccessMonitor?.();
    return () => {
      sub.remove();
      (ExamGuardNative as { stopGuidedAccessMonitor?: () => void }).stopGuidedAccessMonitor?.();
    };
  } catch {
    return () => {}; // native unavailable → caller falls back to polling
  }
}
