import { NativeModules, NativeEventEmitter } from 'react-native';
import { violationBus } from '../utils/ViolationEventBus';

const { ExamGuardNative } = NativeModules;

const VOICE_ASSISTANT_PACKAGES = [
  'com.google.android.googlequicksearchbox',
  'com.samsung.android.bixby.agent',
  'com.samsung.android.bixby.service',
  'com.huawei.vassistant',
  'com.microsoft.cortana',
  'com.amazon.alexa',
];

export class VoiceAssistantGuard {
  private nativeEventSubscriptions: Array<{ remove: () => void }> = [];
  private pollInterval: ReturnType<typeof setInterval> | null = null;

  start(): void {
    this.listenForNativeEvents();
    this.pollInterval = setInterval(this.checkForegroundForAssistant, 2000);
  }

  stop(): void {
    this.nativeEventSubscriptions.forEach(s => s.remove());
    this.nativeEventSubscriptions = [];
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }

  private bringToForeground(): void {
    if (ExamGuardNative?.bringToForeground) {
      ExamGuardNative.bringToForeground();
    }
  }

  private listenForNativeEvents(): void {
    if (!ExamGuardNative) return;
    const emitter = new NativeEventEmitter(ExamGuardNative);
    const assistSub = emitter.addListener('onVoiceAssistantTriggered', (event) => {
      violationBus.emit(
        'VOICE_ASSISTANT_TRIGGERED',
        'Voice assistant triggered: ' + (event?.packageName ?? 'unknown'),
        event,
        'critical'
      );
      this.bringToForeground();
    });
    this.nativeEventSubscriptions.push(assistSub);
    if (ExamGuardNative.startAssistMonitor) {
      ExamGuardNative.startAssistMonitor();
    }
  }

  private checkForegroundForAssistant = async (): Promise<void> => {
    if (!ExamGuardNative?.getForegroundApp) return;
    try {
      const packageName: string = await ExamGuardNative.getForegroundApp();
      if (!packageName) return;
      const isAssistant = VOICE_ASSISTANT_PACKAGES.some(pkg =>
        packageName.toLowerCase().includes(pkg.toLowerCase())
      );
      if (isAssistant) {
        violationBus.emit(
          'VOICE_ASSISTANT_TRIGGERED',
          'Voice assistant detected in foreground: ' + packageName,
          { packageName },
          'critical'
        );
        this.bringToForeground();
      }
    } catch {}
  };
}
