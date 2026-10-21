// ─────────────────────────────────────────────────────────────────────────────
// types.ts — All shared types for react-native-exam-guard
// ─────────────────────────────────────────────────────────────────────────────

export type ViolationSeverity = 'low' | 'medium' | 'high' | 'critical';

export type ViolationType =
  // App switching / background
  | 'APP_BACKGROUNDED'
  | 'SUSPICIOUS_APP_FOREGROUND'
  | 'SCREEN_RECORD_STARTED'
  | 'SCREENSHOT_TAKEN'
  // AI-related
  | 'AI_APP_DETECTED'
  | 'AI_API_CALL_DETECTED'
  | 'AI_CLIPBOARD_CONTENT'
  | 'AI_ACCESSIBILITY_SERVICE'
  // Navigation tampering
  | 'BACK_BUTTON_PRESSED'
  | 'HOME_BUTTON_PRESSED'
  | 'RECENT_APPS_PRESSED'
  // Developer / debug
  | 'USB_DEBUG_ENABLED'
  | 'ADB_CONNECTION_DETECTED'
  | 'SCREEN_MIRROR_DETECTED'
  | 'DEVELOPER_OPTIONS_ENABLED'
  // Misc
  | 'MULTI_TOUCH_SUSPICIOUS'
  | 'DEVICE_NOT_SECURE'
  | 'VOICE_ASSISTANT_TRIGGERED'
  | 'PHONE_CALL_DETECTED'
  | 'SPLIT_SCREEN_DETECTED'
  | 'OVERLAY_APP_DETECTED'
  | 'SCREEN_SHARING_DETECTED'
  | 'VPN_DETECTED'
  | 'BLUETOOTH_DEVICE_CONNECTED'
  | 'EXTERNAL_DISPLAY_DETECTED'
  | 'PHYSICAL_KEYBOARD_DETECTED'
  | 'MOCK_LOCATION_DETECTED'
  | 'APP_CLONER_DETECTED'
  | 'HOTSPOT_SHARING_DETECTED'
  | 'WIFI_DISABLED_DURING_EXAM'
  | 'EMULATOR_DETECTED'
  | 'APP_INTEGRITY_COMPROMISED'
  | 'VOIP_CALL_DETECTED'
  /** The kiosk lockdown is no longer in force (unpinned / Device Admin revoked / Guided
   *  Access ended). Carries the specific `reason` in metadata — see LockdownLostReason. */
  | 'KIOSK_DISABLED';

export interface Violation {
  id: string;
  type: ViolationType;
  severity: ViolationSeverity;
  timestamp: number;
  /** Human-readable description of what was detected */
  description: string;
  /** Extra metadata (app package name, URL, etc.) */
  metadata?: Record<string, unknown>;
}

export interface ExamSession {
  examId: string;
  candidateId: string;
  startedAt: number;
  submittedAt?: number;
  violations: Violation[];
  /** True while exam is active and navigation is locked */
  isLocked: boolean;
}

export interface ViolationReport {
  session: ExamSession;
  totalViolations: number;
  criticalCount: number;
  highCount: number;
  summary: string;
}

/** Why the exam lockdown stopped being in force.
 *  • `UNPINNED`          — Android: student left screen-pinning; Device Admin still granted,
 *                          so the guard re-pins automatically (informational).
 *  • `DEVICE_ADMIN_OFF`  — Android: admin revoked, so it CANNOT be re-pinned until the student
 *                          grants it again (call `requestExamAdmin()`).
 *  • `GUIDED_ACCESS_OFF` — iOS: Guided Access ended. The OS gives apps no way to restart it —
 *                          the student must re-enable it (instruction only). */
export type LockdownLostReason = 'UNPINNED' | 'DEVICE_ADMIN_OFF' | 'GUIDED_ACCESS_OFF';

export interface ExamGuardConfig {
  /** Apps considered suspicious (AI assistants, browsers, etc.) */
  blockedApps?: string[];
  /** Network domains to flag as suspicious */
  blockedDomains?: string[];
  /** Whether to allow brief backgrounding (e.g. for phone calls) */
  allowBriefBackground?: boolean;
  /** Max seconds allowed in background before flagging */
  backgroundGracePeriodMs?: number;
  /** Auto-submit if violation count exceeds this */
  autoSubmitOnViolations?: number;
  /**
   * SHA-256 hashes (lowercase hex) of the signing certificate(s) your app was
   * built with — Android only. When set, IntegrityGuard flags
   * APP_INTEGRITY_COMPROMISED if the installed app's actual signature doesn't
   * match any of these, which catches a repackaged/tampered APK. Get yours via
   * `ExamGuardNative.getAppSignatureHashes()` on a build signed with your real
   * release key. Omit to skip this check.
   */
  expectedSignatureHashes?: string[];
  /**
   * Auto-reject incoming cellular calls during the exam — Android only, and
   * only takes effect once the student has granted your app the "Caller ID &
   * spam app" role (see `ExamGuardNative.requestCallScreeningRole()`/
   * `isCallScreeningRoleGranted()`). Defaults to true; set false to keep
   * detect-and-flag-only behavior even when the role is granted.
   */
  autoRejectIncomingCalls?: boolean;
  /** Called whenever a new violation is detected */
  onViolation?: (violation: Violation) => void;
  /** The lockdown is no longer in force. Fired ONCE per episode (not every re-check) and
   *  again only after it has been restored. Android `UNPINNED` self-heals (the guard re-pins
   *  immediately); `DEVICE_ADMIN_OFF` / `GUIDED_ACCESS_OFF` need the student to act, so the
   *  host app should block the exam UI and prompt. */
  onLockdownLost?: (reason: LockdownLostReason) => void;
  /** The lockdown is back in force (re-pinned / Guided Access re-enabled) — drop any
   *  blocking UI shown for `onLockdownLost`. */
  onLockdownRestored?: () => void;
  /** Fired immediately BEFORE the kiosk guard raises the system "Screen pinning" consent
   *  prompt (non-Device-Owner devices only — a Device Owner pins silently and this never
   *  fires). That prompt briefly backgrounds the app, which the SDK reports as a
   *  self-inflicted APP_BACKGROUNDED; a consumer counting tab-switches uses this to ignore
   *  exactly that one, instead of blanket-ignoring every return to the foreground. */
  onKioskPrompt?: () => void;
  /** Return true while the exam is submitting / navigating away. The kiosk guard then skips
   *  re-pinning: on a non-Device-Owner device startLockTask() raises the system
   *  "Screen pinning → Got it" prompt, and a prompt confirmed AFTER the exam ends would pin
   *  the student on whatever screen came next. */
  isExamEnding?: () => boolean;
  /** true ⇒ engage everything EXCEPT the kiosk lock (no screen-pinning, no re-pin, no
   *  lockdown-lost prompts). For open-book / relaxed tests. Screenshot-blocking still applies. */
  disableKiosk?: boolean;
  /** true ⇒ start NONE of the detection monitors — AI-app/background (AppMonitor), network,
   *  dev-tools, accessibility, voice-assistant, call/DND, system-state (Bluetooth / split-screen /
   *  external display), process, integrity, clipboard. Use for a non-proctored (open-book /
   *  relaxed) test: nothing is flagged and none of those native sensors/permissions are engaged
   *  (no iOS Bluetooth prompt, no DND / phone-state demand). Screenshot-block and the kiosk lock
   *  are independent — they still follow their own rules (kiosk via `disableKiosk`). */
  disableMonitoring?: boolean;
  /** Every telephony state change (Android, needs READ_PHONE_STATE). RINGING/OFFHOOK = a call
   *  is present; IDLE = it ended (declined or hung up). Lets the host BLUR the exam while a call
   *  is active and clear the blur on IDLE. Fires in addition to the PHONE_CALL_DETECTED violation. */
  onCallStateChange?: (state: 'RINGING' | 'OFFHOOK' | 'IDLE') => void;
  /** Called when exam is force-submitted due to violations */
  onForceSubmit?: (report: ViolationReport) => void;
}

// Known AI app package names (Android) and bundle IDs (iOS)
export const AI_APP_IDENTIFIERS = {
  android: [
    'com.openai.chatgpt',
    'com.google.android.apps.bard',
    'com.anthropic.claude',
    'com.microsoft.copilot',
    'com.perplexity.app',
    'ai.character.app',
    'com.inflection.pi',
    'com.jasper.ai',
    'net.whatsapp.WhatsApp', // AI integrations
    'com.snapchat.android',  // My AI
  ],
  ios: [
    'com.openai.chat',
    'com.google.Bard',
    'com.anthropic.claudeai',
    'com.microsoft.copilot',
    'com.perplexity.perplexityai',
    'ai.character.characterai',
  ],
};

// AI API domains to flag in network monitor
export const AI_API_DOMAINS = [
  'api.openai.com',
  'generativelanguage.googleapis.com',
  'api.anthropic.com',
  'api.perplexity.ai',
  'api.cohere.ai',
  'api.mistral.ai',
  'api.together.xyz',
  'api.groq.com',
  'huggingface.co',
];

export const SEVERITY_MAP: Record<ViolationType, ViolationSeverity> = {
  APP_BACKGROUNDED: 'medium',
  SUSPICIOUS_APP_FOREGROUND: 'critical',
  SCREEN_RECORD_STARTED: 'critical',
  SCREENSHOT_TAKEN: 'high',
  AI_APP_DETECTED: 'critical',
  AI_API_CALL_DETECTED: 'critical',
  AI_CLIPBOARD_CONTENT: 'high',
  AI_ACCESSIBILITY_SERVICE: 'critical',
  BACK_BUTTON_PRESSED: 'low',
  HOME_BUTTON_PRESSED: 'medium',
  RECENT_APPS_PRESSED: 'medium',
  USB_DEBUG_ENABLED: 'high',
  ADB_CONNECTION_DETECTED: 'critical',
  SCREEN_MIRROR_DETECTED: 'critical',
  DEVELOPER_OPTIONS_ENABLED: 'high',
  MULTI_TOUCH_SUSPICIOUS: 'low',
  DEVICE_NOT_SECURE: 'medium',
  VOICE_ASSISTANT_TRIGGERED: 'critical',
  PHONE_CALL_DETECTED: 'high',
  SPLIT_SCREEN_DETECTED: 'critical',
  OVERLAY_APP_DETECTED: 'critical',
  SCREEN_SHARING_DETECTED: 'critical',
  VPN_DETECTED: 'high',
  BLUETOOTH_DEVICE_CONNECTED: 'medium',
  EXTERNAL_DISPLAY_DETECTED: 'critical',
  PHYSICAL_KEYBOARD_DETECTED: 'medium',
  MOCK_LOCATION_DETECTED: 'high',
  APP_CLONER_DETECTED: 'critical',
  HOTSPOT_SHARING_DETECTED: 'medium',
  WIFI_DISABLED_DURING_EXAM: 'medium',
  EMULATOR_DETECTED: 'critical',
  APP_INTEGRITY_COMPROMISED: 'critical',
  VOIP_CALL_DETECTED: 'high',
  KIOSK_DISABLED: 'critical',
};
