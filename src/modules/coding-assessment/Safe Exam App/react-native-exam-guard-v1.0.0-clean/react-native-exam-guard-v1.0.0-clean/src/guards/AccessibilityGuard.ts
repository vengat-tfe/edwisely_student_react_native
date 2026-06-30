// ─────────────────────────────────────────────────────────────────────────────
// AccessibilityGuard.ts — Detects accessibility services that AI tools use
// to read screen content (e.g. AI-powered screen readers, overlay assistants)
// ─────────────────────────────────────────────────────────────────────────────

import { AccessibilityInfo, NativeModules } from 'react-native';
import { violationBus } from '../utils/ViolationEventBus';

const { ExamGuardNative } = NativeModules;

// Known AI accessibility service names (partial match)
const SUSPICIOUS_ACCESSIBILITY_SERVICES = [
  'com.openai',
  'com.google.android.apps.bard',
  'com.anthropic',
  'com.microsoft.cortana',
  'com.samsung.android.bixby',
  'com.huawei.vassistant',
  'voiceassist',
  'screenreaderplus',
  'aiassistant',
  'talkback', // Flag for awareness; may be legitimate
];

export class AccessibilityGuard {
  private screenReaderSubscription: { remove: () => void } | null = null;
  private checkInterval: ReturnType<typeof setInterval> | null = null;

  async start(): Promise<void> {
    await this.checkActiveAccessibilityServices();

    // Re-check every 5 seconds
    this.checkInterval = setInterval(this.checkActiveAccessibilityServices, 5_000);

    // Listen for screen reader toggle
    this.screenReaderSubscription = AccessibilityInfo.addEventListener(
      'screenReaderChanged',
      this.handleScreenReaderChange
    );
  }

  stop(): void {
    this.screenReaderSubscription?.remove();
    this.screenReaderSubscription = null;

    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
  }

  private handleScreenReaderChange = (isEnabled: boolean): void => {
    if (isEnabled) {
      violationBus.emit(
        'AI_ACCESSIBILITY_SERVICE',
        'Screen reader was enabled during the exam',
        { isEnabled },
        'high'
      );
    }
  };

  private checkActiveAccessibilityServices = async (): Promise<void> => {
    if (!ExamGuardNative?.getActiveAccessibilityServices) return;

    try {
      const services: string[] = await ExamGuardNative.getActiveAccessibilityServices();
      if (!services || !Array.isArray(services)) return;

      for (const service of services) {
        const isSuspicious = SUSPICIOUS_ACCESSIBILITY_SERVICES.some((name) =>
          service.toLowerCase().includes(name.toLowerCase())
        );

        if (isSuspicious) {
          violationBus.emit(
            'AI_ACCESSIBILITY_SERVICE',
            `Suspicious accessibility service detected: ${service}`,
            { service },
            'critical'
          );
        }
      }
    } catch {
      // Fail silently
    }
  };
}
