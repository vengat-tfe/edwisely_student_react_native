import { NativeModules } from 'react-native';

const { ExamGuardNative } = NativeModules;

/**
 * Block screen capture for whatever is on screen — WITHOUT the rest of the exam lockdown.
 *
 * `<ExamSessionGuard>` already engages this, but it also starts the kiosk guard and swallows the
 * Android hardware back button (and logs it as a violation), which is right for an exam and wrong
 * for an ordinary screen that just shouldn't be screenshotted (e.g. a case-study chat). This is the
 * same native secure-window switch on its own: call `true` when the screen appears, `false` when
 * it goes away. Cross-platform seam, so consumers never reach into NativeModules directly.
 *
 * ⚠️ PLATFORM: same RESULT, different mechanism.
 *  - Android — FLAG_SECURE: screenshots and screen recordings capture a black screen, and the
 *    app-switcher thumbnail is blank. Official OS API.
 *  - iOS — no public API, so the native side hosts the app's content inside a secure text field's
 *    private content container (what iOS blanks for passwords): screenshots, recordings, mirroring
 *    and the app-switcher snapshot come out black. Real-view re-parenting only (no layer surgery —
 *    see EXAM_GUARD.md "Don't repeat"). UNDOCUMENTED: verify on each major iOS, on a real device.
 *
 * No-op if the native module isn't in the build.
 */
export function setScreenCaptureBlocked(blocked: boolean): void {
  ExamGuardNative?.enableSecureWindow?.(blocked);
}
