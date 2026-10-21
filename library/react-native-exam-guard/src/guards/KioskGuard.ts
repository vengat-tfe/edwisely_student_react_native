import { AppState, NativeModules, Platform, type NativeEventSubscription } from 'react-native';

import { violationBus } from '../utils/ViolationEventBus';
import { ExamGuardConfig, LockdownLostReason } from '../types';

const { ExamGuardNative } = NativeModules;

/** How often we re-check that the lockdown is still in force. Also the notification-panel
 *  collapse cadence (unchanged). */
const TICK_MS = 500;
/** After a re-pin ATTEMPT, wait this long before attempting again. On a device that is NOT
 *  Device Owner, startLockTask() raises the system "Screen pinning → Got it" consent prompt
 *  instead of pinning silently; re-firing it every TICK_MS re-shows that prompt before the
 *  student can confirm it — an endless, un-dismissable loop. This back-off gives them time to
 *  tap "Got it" (which pins → isInKioskMode true → re-engaging stops entirely). On a Device
 *  Owner the first engage pins silently, so isInKioskMode is true on the next tick and this
 *  cooldown never matters. A genuine later unpin is still re-pinned promptly (the cooldown has
 *  long since elapsed). */
const ENGAGE_COOLDOWN_MS = 5000;
/** stop() confirms the unpin actually took effect and retries — see forceExit(). This is a
 *  GIVE-UP LIMIT, not a delay: the normal case succeeds on the first check (~250ms) and stops.
 *  2s comfortably covers the real failure (the native exit being dropped while the activity is
 *  momentarily unavailable), which resolves in well under a second. It deliberately does NOT
 *  try to outlast a student confirming a pending "Screen pinning" prompt late — that's human
 *  timing, and no timeout can fix it; `isExamEnding` prevents that prompt instead. */
const EXIT_ATTEMPTS = 8;
const EXIT_RETRY_MS = 250;

/**
 * Kiosk / app-lock guard.
 *
 * Engaging once on mount is NOT enough: a student can leave screen-pinning (Android: hold
 * Back+Recents; iOS: end Guided Access) and the exam would stay unlocked for the rest of the
 * attempt. So we re-assert it on every tick AND the moment the app returns to the foreground
 * (the "unpin → leave → come back" case, where no tick may have run while backgrounded).
 *
 * ⚠️ PLATFORM: Android re-pins PROGRAMMATICALLY (Lock-Task via Device Admin). iOS CANNOT —
 * Guided Access is user-controlled, so there we only DETECT it and report, letting the app
 * instruct the student. Both surface through `config.onLockdownLost`.
 */
export class KioskGuard {
  private tickInterval: ReturnType<typeof setInterval> | null = null;
  private appStateSub: NativeEventSubscription | null = null;
  private stopped = false;
  /** Last reason reported, so a persistent loss doesn't spam the callback every tick. */
  private reported: LockdownLostReason | null = null;
  /** True once the pin has actually been established at least once (isInKioskMode returned true).
   *  Until then, isInKioskMode being false is the EXPECTED "waiting for the student to confirm the
   *  system 'Screen pinning → Got it' prompt" state — NOT the student unpinning. Reporting UNPINNED
   *  in that window is a self-inflicted CRITICAL violation on every entry (Android, non-Device-
   *  Owner), so we gate the UNPINNED report on this. A real unpin (everPinned already true) still
   *  reports. */
  private everPinned = false;
  /** Timestamp (ms) of the last enterKioskMode ATTEMPT — throttles re-engagement so a
   *  non-Device-Owner consent prompt isn't re-fired every tick (see ENGAGE_COOLDOWN_MS). */
  private lastEngageAt = 0;

  constructor(private config: ExamGuardConfig = {}) {}

  start(): void {
    this.stopped = false;
    // OPEN BOOK / relaxed proctoring: no kiosk at all — don't pin, don't re-assert, and don't
    // raise lockdown-lost prompts. Screenshot-blocking (a separate guard) is unaffected.
    if (this.config.disableKiosk) return;
    this.engage();
    this.tickInterval = setInterval(() => {
      if (ExamGuardNative?.collapseNotificationPanel) {
        ExamGuardNative.collapseNotificationPanel();
      }
      void this.reassert();
    }, TICK_MS);
    // Returning to the foreground is the most likely moment to find the lockdown gone
    // (the student unpinned, left, and came back) — re-assert immediately, don't wait a tick.
    this.appStateSub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void this.reassert();
    });
  }

  private engage(): void {
    // Never pin after teardown — a reassert() that was mid-await when stop() ran would
    // otherwise re-pin the app right after exitKioskMode(), leaving it stuck pinned on the
    // next screen.
    if (this.stopped || this.config.isExamEnding?.()) return;
    // Back off re-engagement: on a non-Device-Owner device enterKioskModeWithAdmin →
    // startLockTask() raises the system "Screen pinning" consent prompt rather than pinning
    // silently. Calling it every TICK_MS re-shows that prompt before the student can confirm it,
    // so it never stops. Only re-attempt once per ENGAGE_COOLDOWN_MS. (The initial call from
    // start() fires immediately — lastEngageAt is 0.)
    const now = Date.now();
    if (now - this.lastEngageAt < ENGAGE_COOLDOWN_MS) return;
    this.lastEngageAt = now;
    if (ExamGuardNative?.enterKioskModeWithAdmin) {
      // Tell the consumer a consent prompt is about to appear, so it can discount the
      // self-inflicted APP_BACKGROUNDED it causes. Fired before the call, since the prompt can
      // show synchronously. Never throws into the guard.
      try {
        this.config.onKioskPrompt?.();
      } catch {
        /* a consumer callback must never break the lockdown */
      }
      ExamGuardNative.enterKioskModeWithAdmin();
    }
  }

  /** Report a lost lockdown once per episode (cleared when it's restored). */
  private report(reason: LockdownLostReason): void {
    if (this.reported === reason) return;
    this.reported = reason;
    violationBus.emit(
      'KIOSK_DISABLED',
      reason === 'GUIDED_ACCESS_OFF'
        ? 'Guided Access was turned off during the exam'
        : reason === 'DEVICE_ADMIN_OFF'
          ? 'Device Admin was revoked — the exam can no longer be pinned'
          : 'The exam was unpinned from the screen',
      { reason },
      'critical',
    );
    this.config.onLockdownLost?.(reason);
  }

  /** Lockdown is back in force — tell the app (so it can drop any blocking UI) and re-arm
   *  reporting for a future loss. */
  private clearReport(): void {
    if (this.reported === null) return;
    this.reported = null;
    this.config.onLockdownRestored?.();
  }

  /** Re-assert the lockdown if it's no longer in force. Never throws.
   *  Skipped entirely while the exam is finishing (see config.isExamEnding): on a device that
   *  is NOT Device Owner, startLockTask() shows the system "Screen pinning → Got it" prompt
   *  instead of pinning immediately. If that prompt is raised as the test auto-submits, the
   *  student can confirm it AFTER we've navigated away — pinning them on the results screen.
   *  NOTE the `stopped` re-checks after every await: stop() can land mid-flight (the student
   *  submitted / navigated away), and acting on a stale reading would re-pin the app AFTER
   *  exitKioskMode() — leaving it pinned on whatever screen came next. */
  private async reassert(): Promise<void> {
    if (this.stopped || !ExamGuardNative) return;
    // The exam is submitting / navigating away — don't raise a pin prompt it could outlive.
    if (this.config.isExamEnding?.()) return;
    try {
      if (Platform.OS === 'ios') {
        // iOS: Guided Access is user-controlled — detect + report only, never auto-fix.
        const active = await ExamGuardNative.isGuidedAccessEnabled?.();
        if (this.stopped) return;
        if (active) this.clearReport();
        else this.report('GUIDED_ACCESS_OFF');
        return;
      }
      const pinned = await ExamGuardNative.isInKioskMode?.();
      if (this.stopped) return;
      if (pinned) {
        this.everPinned = true;
        this.clearReport();
        return;
      }
      // Not pinned. If Device Admin is still granted this is just an unpin → re-pin silently.
      // If it was revoked we CAN'T pin; the app must prompt the student to grant it again.
      const adminActive = await ExamGuardNative.isDeviceAdminActive?.();
      if (this.stopped) return;
      if (adminActive) {
        // Only report a REAL unpin — one that follows a pin we actually established. Before the
        // first successful pin, isInKioskMode is legitimately false while the system "Screen
        // pinning → Got it" consent prompt is pending (non-Device-Owner); reporting UNPINNED there
        // is a spurious CRITICAL violation. Either way, keep (re-)engaging until it takes.
        if (this.everPinned) this.report('UNPINNED');
        this.engage();
      } else {
        // No Device Admin → we genuinely can't pin, even before a first pin → always report.
        this.report('DEVICE_ADMIN_OFF');
      }
    } catch {
      // Native call failed — leave the lockdown as-is rather than risk a false alarm.
    }
  }

  stop(): void {
    this.stopped = true;
    this.reported = null;
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
    this.appStateSub?.remove();
    this.appStateSub = null;
    // Nothing was ever pinned when kiosk is disabled → nothing to exit.
    if (!this.config.disableKiosk) void this.forceExit();
  }

  /**
   * Leave the lockdown and VERIFY it actually happened, retrying if not.
   *
   * A single fire-and-forget exitKioskMode() is not enough. Native does:
   *     Activity a = getCurrentActivity(); if (a == null) return;   // silent no-op
   * so if the activity is momentarily unavailable during the submit/navigation transition,
   * the exit is dropped and the app stays PINNED on the next screen with nothing left running
   * to correct it (the tick + AppState listener are gone by now). A queued startLockTask from
   * a re-pin that was in flight when stop() ran can also land after the exit.
   *
   * So: exit, confirm with isInKioskMode, and retry a few times. Idempotent — stopLockTask on
   * an already-unpinned activity is a no-op.
   */
  private async forceExit(): Promise<void> {
    if (!ExamGuardNative?.exitKioskMode) return;
    for (let attempt = 0; attempt < EXIT_ATTEMPTS; attempt += 1) {
      try {
        ExamGuardNative.exitKioskMode();
        // No state to check on iOS (Guided Access is user-controlled) — one call is all we can do.
        if (Platform.OS === 'ios') return;
        await new Promise((r) => setTimeout(r, EXIT_RETRY_MS));
        const stillPinned = await ExamGuardNative.isInKioskMode?.();
        if (!stillPinned) return;
      } catch {
        return; // native unavailable (screen already torn down) — nothing more we can do
      }
    }
  }
}
