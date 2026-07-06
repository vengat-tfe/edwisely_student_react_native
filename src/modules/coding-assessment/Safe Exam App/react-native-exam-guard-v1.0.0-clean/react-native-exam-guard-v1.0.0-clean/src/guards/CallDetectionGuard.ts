import { NativeModules, NativeEventEmitter } from 'react-native';
import { violationBus } from '../utils/ViolationEventBus';

const { ExamGuardNative } = NativeModules;

export class CallDetectionGuard {
  private nativeEventSubscriptions: Array<{ remove: () => void }> = [];

  start(): void {
    if (!ExamGuardNative) return;
    const emitter = new NativeEventEmitter(ExamGuardNative);
    const callSub = emitter.addListener('onPhoneCallStateChange', (event) => {
      const state = event?.state;
      if (state === 'RINGING') {
        violationBus.emit(
          'PHONE_CALL_DETECTED',
          'Incoming call detected during exam',
          { state, ...event },
          'high'
        );
      } else if (state === 'OFFHOOK') {
        violationBus.emit(
          'PHONE_CALL_DETECTED',
          'Phone call active during exam',
          { state, ...event },
          'high'
        );
      }
    });
    this.nativeEventSubscriptions.push(callSub);
    if (ExamGuardNative.startCallMonitor) {
      ExamGuardNative.startCallMonitor();
    }
  }

  stop(): void {
    this.nativeEventSubscriptions.forEach(s => s.remove());
    this.nativeEventSubscriptions = [];
    if (ExamGuardNative?.stopCallMonitor) {
      ExamGuardNative.stopCallMonitor();
    }
  }
}
