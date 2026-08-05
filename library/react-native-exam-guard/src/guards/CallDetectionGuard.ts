import { NativeModules, NativeEventEmitter, Platform } from 'react-native';
import { violationBus } from '../utils/ViolationEventBus';
import { ExamGuardConfig } from '../types';

const { ExamGuardNative } = NativeModules;

export class CallDetectionGuard {
  private nativeEventSubscriptions: Array<{ remove: () => void }> = [];
  private voipPollInterval: ReturnType<typeof setInterval> | null = null;
  private voipCallFlagged = false;
  private rejectedCallPollInterval: ReturnType<typeof setInterval> | null = null;
  private config: ExamGuardConfig;

  constructor(config: ExamGuardConfig = {}) {
    this.config = config;
  }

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
      // Surface EVERY state (incl. IDLE = call ended/declined) so the host can blur while a
      // call is active and clear the blur when it ends. IDLE raises no violation on its own.
      if (state === 'RINGING' || state === 'OFFHOOK' || state === 'IDLE') {
        this.config.onCallStateChange?.(state);
      }
    });
    this.nativeEventSubscriptions.push(callSub);
    if (ExamGuardNative.startCallMonitor) {
      ExamGuardNative.startCallMonitor();
    }

    // WhatsApp/Slack/Zoom/etc. calls never touch the telephony stack above,
    // so poll the system-wide audio mode for any active VoIP session too
    // (Android only — see isVoipCallActive's iOS stub for why).
    if (Platform.OS === 'android') {
      if (ExamGuardNative.isVoipCallActive) {
        this.voipPollInterval = setInterval(this.checkVoipCall, 3000);
      }

      // Tell ExamGuardCallScreeningService to start auto-rejecting incoming
      // calls, if the role is granted — harmless no-op otherwise, since the
      // OS never binds that service without it. Off only if explicitly
      // disabled via config; detection above is unaffected either way.
      if (this.config.autoRejectIncomingCalls !== false && ExamGuardNative.setExamCallScreeningActive) {
        ExamGuardNative.setExamCallScreeningActive(true);
        this.rejectedCallPollInterval = setInterval(this.checkRejectedCalls, 3000);
      }
    }
  }

  stop(): void {
    this.nativeEventSubscriptions.forEach(s => s.remove());
    this.nativeEventSubscriptions = [];
    if (ExamGuardNative?.stopCallMonitor) {
      ExamGuardNative.stopCallMonitor();
    }
    if (this.voipPollInterval) {
      clearInterval(this.voipPollInterval);
      this.voipPollInterval = null;
    }
    this.voipCallFlagged = false;
    if (this.rejectedCallPollInterval) {
      clearInterval(this.rejectedCallPollInterval);
      this.rejectedCallPollInterval = null;
    }
    if (ExamGuardNative?.setExamCallScreeningActive) {
      ExamGuardNative.setExamCallScreeningActive(false);
    }
  }

  private checkVoipCall = async (): Promise<void> => {
    try {
      const active: boolean = await ExamGuardNative.isVoipCallActive();
      if (active && !this.voipCallFlagged) {
        this.voipCallFlagged = true;
        violationBus.emit(
          'VOIP_CALL_DETECTED',
          'VoIP call (WhatsApp/Slack/Zoom/etc.) detected during exam',
          undefined,
          'high'
        );
      } else if (!active) {
        this.voipCallFlagged = false;
      }
    } catch {}
  };

  private checkRejectedCalls = async (): Promise<void> => {
    try {
      const count: number = await ExamGuardNative.getAndClearRejectedCallCount();
      if (count > 0) {
        violationBus.emit(
          'PHONE_CALL_DETECTED',
          `${count} incoming call(s) auto-rejected during exam`,
          { autoRejected: true, count },
          'high'
        );
      }
    } catch {}
  };
}
