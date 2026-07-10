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
  | 'WIFI_DISABLED_DURING_EXAM';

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
  /** Called whenever a new violation is detected */
  onViolation?: (violation: Violation) => void;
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
};
