// ─────────────────────────────────────────────────────────────────────────────
// IntegrityGuard.ts — Detects emulators/virtual devices and repackaged builds
// ─────────────────────────────────────────────────────────────────────────────

import { NativeModules, Platform } from 'react-native';
import { violationBus } from '../utils/ViolationEventBus';
import { ExamGuardConfig } from '../types';

const { ExamGuardNative } = NativeModules;

export class IntegrityGuard {
  private config: ExamGuardConfig;
  private checkInterval: ReturnType<typeof setInterval> | null = null;

  constructor(config: ExamGuardConfig) {
    this.config = config;
  }

  start(): void {
    this.runChecks();
    // The environment and app signature don't change mid-session; this is a
    // slow defense-in-depth re-check, not a fast poll.
    this.checkInterval = setInterval(this.runChecks, 30_000);
  }

  stop(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
  }

  private runChecks = async (): Promise<void> => {
    if (!ExamGuardNative) return;

    try {
      const isEmulator = await ExamGuardNative.isRunningOnEmulator?.();
      if (isEmulator) {
        violationBus.emit(
          'EMULATOR_DETECTED',
          'Exam is running on an emulator or virtual device',
          undefined,
          'critical'
        );
      }
    } catch {}

    const expectedHashes = this.config.expectedSignatureHashes;
    if (Platform.OS === 'android' && expectedHashes && expectedHashes.length > 0) {
      try {
        const actualHashes: string[] = (await ExamGuardNative.getAppSignatureHashes?.()) ?? [];
        const normalizedExpected = expectedHashes.map((h) => h.toLowerCase());
        const matches = actualHashes.some((h) => normalizedExpected.includes(h.toLowerCase()));
        if (actualHashes.length > 0 && !matches) {
          violationBus.emit(
            'APP_INTEGRITY_COMPROMISED',
            'Installed app signature does not match the expected build — app may have been repackaged',
            { actualHashes },
            'critical'
          );
        }
      } catch {}
    }
  };
}
