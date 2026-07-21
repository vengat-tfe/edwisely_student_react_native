import { NativeModules } from 'react-native';

const { ExamGuardNative } = NativeModules;

export class KioskGuard {
  private collapseInterval: ReturnType<typeof setInterval> | null = null;

  start(): void {
    if (ExamGuardNative?.enterKioskModeWithAdmin) {
      ExamGuardNative.enterKioskModeWithAdmin();
    }
    this.collapseInterval = setInterval(() => {
      if (ExamGuardNative?.collapseNotificationPanel) {
        ExamGuardNative.collapseNotificationPanel();
      }
    }, 500);
  }

  stop(): void {
    if (this.collapseInterval) {
      clearInterval(this.collapseInterval);
      this.collapseInterval = null;
    }
    if (ExamGuardNative?.exitKioskMode) {
      ExamGuardNative.exitKioskMode();
    }
  }
}