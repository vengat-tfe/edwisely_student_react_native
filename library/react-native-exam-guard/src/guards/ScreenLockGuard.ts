// ─────────────────────────────────────────────────────────────────────────────
// ScreenLockGuard.ts — Blocks navigation away from the exam screen
// Intercepts Android back button, flags screenshots and screen recordings
// ─────────────────────────────────────────────────────────────────────────────

import {
  BackHandler,
  NativeModules,
  NativeEventEmitter,
  Platform,
} from 'react-native';
import { violationBus } from '../utils/ViolationEventBus';

const { ExamGuardNative } = NativeModules;

export class ScreenLockGuard {
  private backHandlerSubscription: ReturnType<typeof BackHandler.addEventListener> | null = null;
  private nativeEventSubscriptions: Array<{ remove: () => void }> = [];

  start(): void {
    this.lockBackButton();
    this.listenForScreenEvents();

    // Tell native layer to flag secure window (blocks screenshots on both platforms)
    if (ExamGuardNative?.enableSecureWindow) {
      ExamGuardNative.enableSecureWindow(true);
    }

    // iOS: FLAG_SECURE has no equivalent, so also start active detection
    if (Platform.OS === 'ios') {
      ExamGuardNative?.startScreenshotDetection?.();
      ExamGuardNative?.startScreenRecordingMonitor?.();
    }
  }

  stop(): void {
    this.backHandlerSubscription?.remove();
    this.nativeEventSubscriptions.forEach((s) => s.remove());
    this.nativeEventSubscriptions = [];

    if (ExamGuardNative?.enableSecureWindow) {
      ExamGuardNative.enableSecureWindow(false);
    }
  }

  private lockBackButton(): void {
    if (Platform.OS !== 'android') return;

    this.backHandlerSubscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        violationBus.emit(
          'BACK_BUTTON_PRESSED',
          'Hardware back button pressed during exam — navigation blocked'
        );
        // Return true = event consumed, navigation blocked
        return true;
      }
    );
  }

  private listenForScreenEvents(): void {
    if (!ExamGuardNative) return;

    const emitter = new NativeEventEmitter(ExamGuardNative);

    // Screenshot detected (Android WindowManager FLAG_SECURE blocks it, but we still log the attempt)
    const screenshotSub = emitter.addListener('onScreenshotTaken', (event) => {
      violationBus.emit(
        'SCREENSHOT_TAKEN',
        'Screenshot attempt detected and blocked',
        event
      );
    });

    // Screen recording started
    const recordSub = emitter.addListener('onScreenRecordingStarted', (event) => {
      violationBus.emit(
        'SCREEN_RECORD_STARTED',
        'Screen recording started during exam',
        event,
        'critical'
      );
    });

    // Screen mirroring / cast detected
    const mirrorSub = emitter.addListener('onScreenMirrorDetected', (event) => {
      violationBus.emit(
        'SCREEN_MIRROR_DETECTED',
        `Screen mirroring/casting detected: ${event?.target ?? 'unknown target'}`,
        event,
        'critical'
      );
    });

    this.nativeEventSubscriptions.push(screenshotSub, recordSub, mirrorSub);
  }
}
