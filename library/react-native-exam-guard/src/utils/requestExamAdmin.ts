import { NativeModules, Platform } from 'react-native';

const { ExamGuardNative } = NativeModules;

/**
 * Request the OS exam-lockdown admin permission before starting an exam.
 *
 * Cross-platform seam so consumers never reach into NativeModules directly:
 *
 * - **Android:** fires the system Device Admin activation dialog
 *   (`ACTION_ADD_DEVICE_ADMIN`) — a focused prompt showing this app's admin
 *   description + an "Activate" button; it returns to the app afterwards. Re-run
 *   `runPreFlightCheck()` after the user activates; `isDeviceAdminActive` then passes.
 * - **iOS:** no programmatic grant exists — Guided Access is a manual
 *   *Settings → Accessibility → Guided Access* toggle that the user starts with a
 *   triple-click. So this is a **no-op**; surface the `GUIDED_ACCESS_OFF` failure
 *   instruction instead and re-check with `runPreFlightCheck()` once the user has
 *   enabled and started it (`isGuidedAccessEnabled` then passes).
 */
export function requestExamAdmin(): void {
  if (Platform.OS === 'android') {
    (ExamGuardNative as { requestDeviceAdmin?: () => void } | undefined)?.requestDeviceAdmin?.();
  }
  // iOS: intentional no-op — Guided Access cannot be granted programmatically.
}
