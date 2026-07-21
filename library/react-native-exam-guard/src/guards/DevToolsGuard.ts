// ─────────────────────────────────────────────────────────────────────────────
// DevToolsGuard.ts — Detects USB debugging, ADB, developer options, and
// screen mirroring which can be used to bypass exam security
// ─────────────────────────────────────────────────────────────────────────────

import { NativeModules, NativeEventEmitter, Platform } from 'react-native';
import { violationBus } from '../utils/ViolationEventBus';
import { isDevBuild } from '../utils/isDevBuild';

const { ExamGuardNative } = NativeModules;

export class DevToolsGuard {
  private nativeEventSubscriptions: Array<{ remove: () => void }> = [];
  private checkInterval: ReturnType<typeof setInterval> | null = null;

  async start(): Promise<void> {
    await this.runInitialChecks();

    // Periodic re-check every 10 seconds
    this.checkInterval = setInterval(this.runInitialChecks, 10_000);

    // Skip ADB/developer-options event listeners in dev builds — the dev
    // team always has these on while building/testing. Release builds
    // (isDevBuild === false) always register them.
    if (ExamGuardNative && !isDevBuild) {
      const emitter = new NativeEventEmitter(ExamGuardNative);

      // ADB connection state changed
      const adbSub = emitter.addListener('onAdbConnectionChange', (event) => {
        if (event?.connected) {
          violationBus.emit(
            'ADB_CONNECTION_DETECTED',
            'ADB / USB debug connection established during exam',
            event,
            'critical'
          );
        }
      });

      // Developer options toggled on
      const devOptSub = emitter.addListener('onDeveloperOptionsEnabled', () => {
        violationBus.emit(
          'DEVELOPER_OPTIONS_ENABLED',
          'Developer options were enabled during the exam',
          undefined,
          'high'
        );
      });

      this.nativeEventSubscriptions.push(adbSub, devOptSub);
    }
  }

  stop(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
    this.nativeEventSubscriptions.forEach((s) => s.remove());
    this.nativeEventSubscriptions = [];
  }

  private runInitialChecks = async (): Promise<void> => {
    if (!ExamGuardNative) return;

    try {
      // Skip USB debugging / ADB / developer-options checks in dev builds —
      // these are always on for the dev team while building/testing, and
      // only matter for detecting real cheating in release builds.
      if (Platform.OS === 'android' && !isDevBuild) {
        const isDebuggable: boolean = await ExamGuardNative.isUsbDebuggingEnabled?.();
        if (isDebuggable) {
          violationBus.emit(
            'USB_DEBUG_ENABLED',
            'USB debugging is enabled on this device',
            undefined,
            'high'
          );
        }

        const isAdbConnected: boolean = await ExamGuardNative.isAdbConnected?.();
        if (isAdbConnected) {
          violationBus.emit(
            'ADB_CONNECTION_DETECTED',
            'ADB connection is active on this device',
            undefined,
            'critical'
          );
        }

        const hasDeveloperOptions: boolean = await ExamGuardNative.isDeveloperOptionsEnabled?.();
        if (hasDeveloperOptions) {
          violationBus.emit(
            'DEVELOPER_OPTIONS_ENABLED',
            'Developer options are enabled on this device',
            undefined,
            'high'
          );
        }
      }

      // Check if device has a secure lock screen
      const isDeviceSecure: boolean = await ExamGuardNative.isDeviceSecure?.();
      if (isDeviceSecure === false) {
        violationBus.emit(
          'DEVICE_NOT_SECURE',
          'Device does not have a secure lock screen set up',
          undefined,
          'medium'
        );
      }
    } catch {
      // Fail silently — native module may not support all checks
    }
  };
}
