// ─────────────────────────────────────────────────────────────────────────────
// AppMonitorGuard.ts — Detects app switches and suspicious foreground apps
// Uses AppState (cross-platform) + NativeModules for package name detection
// ─────────────────────────────────────────────────────────────────────────────

import { AppState, AppStateStatus, NativeModules, Platform } from 'react-native';
import { violationBus } from '../utils/ViolationEventBus';
import { AI_APP_IDENTIFIERS, ExamGuardConfig } from '../types';

const { ExamGuardNative } = NativeModules;

export class AppMonitorGuard {
  private appStateSubscription: ReturnType<typeof AppState.addEventListener> | null = null;
  private backgroundedAt: number | null = null;
  private config: ExamGuardConfig;
  private pollInterval: ReturnType<typeof setInterval> | null = null;

  constructor(config: ExamGuardConfig) {
    this.config = config;
  }

  start(): void {
    // Monitor app foreground/background transitions
    this.appStateSubscription = AppState.addEventListener(
      'change',
      this.handleAppStateChange
    );

    // Poll running apps every 3 seconds on Android where we can check foreground package
    if (Platform.OS === 'android') {
      this.pollInterval = setInterval(this.pollForegroundApp, 3000);
    }
  }

  stop(): void {
    this.appStateSubscription?.remove();
    this.appStateSubscription = null;

    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }

  private handleAppStateChange = (nextState: AppStateStatus): void => {
    if (nextState === 'background' || nextState === 'inactive') {
      this.backgroundedAt = Date.now();
      violationBus.emit(
        'APP_BACKGROUNDED',
        'Exam app sent to background or became inactive',
        { appState: nextState }
      );
    } else if (nextState === 'active' && this.backgroundedAt !== null) {
      const duration = Date.now() - this.backgroundedAt;
      this.backgroundedAt = null;

      // Log how long they were away
      if (duration > 2000) {
        violationBus.emit(
          'APP_BACKGROUNDED',
          `Returned from background after ${Math.round(duration / 1000)}s`,
          { durationMs: duration }
        );
      }
    }
  };

  private pollForegroundApp = async (): Promise<void> => {
    if (!ExamGuardNative?.getForegroundApp) return;

    try {
      // Native getForegroundApp already returns null when the exam app itself is in
      // the foreground (it filters its own package by the real installed package name,
      // brand-agnostic), so any package we get here is genuinely another app.
      const packageName: string = await ExamGuardNative.getForegroundApp();
      if (!packageName) return;

      const allBlockedApps = [
        ...AI_APP_IDENTIFIERS.android,
        ...(this.config.blockedApps ?? []),
      ];

      const isAIApp = allBlockedApps.some((pkg) =>
        packageName.toLowerCase().includes(pkg.toLowerCase())
      );

      if (isAIApp) {
        violationBus.emit(
          'AI_APP_DETECTED',
          `AI application detected in foreground: ${packageName}`,
          { packageName },
          'critical'
        );
      } else {
        // Any non-exam app in the foreground during the exam is suspicious
        violationBus.emit(
          'SUSPICIOUS_APP_FOREGROUND',
          `Suspicious app detected: ${packageName}`,
          { packageName }
        );
      }
    } catch {
      // Native call may fail on some devices — fail silently
    }
  };
}
