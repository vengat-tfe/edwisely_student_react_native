// ─────────────────────────────────────────────────────────────────────────────
// index.d.ts — Public type declarations for react-native-exam-guard
// Hand-consolidated from src/**/*.ts(x) — see src/ for implementation.
// ─────────────────────────────────────────────────────────────────────────────

import * as React from 'react';

// ── Violation types ────────────────────────────────────────────────────────

export type ViolationSeverity = 'low' | 'medium' | 'high' | 'critical';

export type ViolationType =
  | 'APP_BACKGROUNDED'
  | 'SUSPICIOUS_APP_FOREGROUND'
  | 'SCREEN_RECORD_STARTED'
  | 'SCREENSHOT_TAKEN'
  | 'AI_APP_DETECTED'
  | 'AI_API_CALL_DETECTED'
  | 'AI_CLIPBOARD_CONTENT'
  | 'AI_ACCESSIBILITY_SERVICE'
  | 'BACK_BUTTON_PRESSED'
  | 'HOME_BUTTON_PRESSED'
  | 'RECENT_APPS_PRESSED'
  | 'USB_DEBUG_ENABLED'
  | 'ADB_CONNECTION_DETECTED'
  | 'SCREEN_MIRROR_DETECTED'
  | 'DEVELOPER_OPTIONS_ENABLED'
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
  /** Kiosk lockdown no longer in force (unpinned / admin revoked / Guided Access ended).
   *  metadata.reason carries the LockdownLostReason. */
  | 'KIOSK_DISABLED';

export interface Violation {
  id: string;
  type: ViolationType;
  severity: ViolationSeverity;
  timestamp: number;
  description: string;
  metadata?: Record<string, unknown>;
}

export interface ExamSession {
  examId: string;
  candidateId: string;
  startedAt: number;
  submittedAt?: number;
  violations: Violation[];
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
 *  • `UNPINNED`          — Android: student left screen-pinning; admin still granted, so the
 *                          guard re-pins automatically (informational).
 *  • `DEVICE_ADMIN_OFF`  — Android: admin revoked; cannot re-pin until re-granted
 *                          (`requestExamAdmin()`).
 *  • `GUIDED_ACCESS_OFF` — iOS: Guided Access ended. No API can restart it — instruct only. */
export type LockdownLostReason = 'UNPINNED' | 'DEVICE_ADMIN_OFF' | 'GUIDED_ACCESS_OFF';

export interface ExamGuardConfig {
  blockedApps?: string[];
  blockedDomains?: string[];
  allowBriefBackground?: boolean;
  backgroundGracePeriodMs?: number;
  autoSubmitOnViolations?: number;
  /** SHA-256 signing-cert hashes (lowercase hex), Android only. When set, IntegrityGuard flags
   *  APP_INTEGRITY_COMPROMISED if the installed app's signature matches none of them. */
  expectedSignatureHashes?: string[];
  /** Auto-reject incoming cellular calls during the exam (Android, needs the call-screening
   *  role). Defaults to true; false = detect-and-flag only. */
  autoRejectIncomingCalls?: boolean;
  onViolation?: (violation: Violation) => void;
  /** Lockdown lost. Fires ONCE per episode, and again only after it has been restored.
   *  `UNPINNED` self-heals; the other two need the student to act — block the exam UI. */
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
  /** Every telephony state (Android, needs READ_PHONE_STATE). RINGING/OFFHOOK = call present;
   *  IDLE = ended. Blur the exam while active, clear on IDLE. Alongside PHONE_CALL_DETECTED. */
  onCallStateChange?: (state: 'RINGING' | 'OFFHOOK' | 'IDLE') => void;
  onForceSubmit?: (report: ViolationReport) => void;
}

export const AI_APP_IDENTIFIERS: {
  android: string[];
  ios: string[];
};

export const AI_API_DOMAINS: string[];

export const SEVERITY_MAP: Record<ViolationType, ViolationSeverity>;

// ── Main component ────────────────────────────────────────────────────────

export interface ExamSessionGuardProps {
  children: React.ReactNode;
  examId: string;
  candidateId: string;
  config?: ExamGuardConfig;
}

export function ExamSessionGuard(props: ExamSessionGuardProps): React.JSX.Element;

// ── Context / hook ────────────────────────────────────────────────────────

export interface ExamGuardProviderProps {
  children: React.ReactNode;
  examId: string;
  candidateId: string;
  config?: ExamGuardConfig;
}

export function ExamGuardProvider(props: ExamGuardProviderProps): React.JSX.Element;

export interface ExamContextValue {
  violations: Violation[];
  isLocked: boolean;
  criticalCount: number;
  highCount: number;
  submitExam: () => ViolationReport;
  session: ExamSession;
}

export function useExamSession(): ExamContextValue;

// ── Violation banner UI ───────────────────────────────────────────────────

export interface ViolationBannerProps {
  autoDismissMs?: number;
  showCount?: boolean;
}

export function ViolationBanner(props: ViolationBannerProps): React.JSX.Element | null;

// ── Pre-flight check ──────────────────────────────────────────────────────

export interface PreFlightFailure {
  code: string;
  message: string;
  instruction: string;
}

export interface PreFlightResult {
  passed: boolean;
  failures: PreFlightFailure[];
}

export interface PreFlightOptions {
  /** SHA-256 signing-cert hashes (lowercase hex), Android only — see
   *  ExamGuardConfig.expectedSignatureHashes. */
  expectedSignatureHashes?: string[];
}

export function runPreFlightCheck(options?: PreFlightOptions): Promise<PreFlightResult>;

/** Open the OS Do Not Disturb / notification-policy access screen (Android only; no-op iOS).
 *  Resolves the DND_ACCESS_MISSING pre-flight failure once granted. */
export function requestDndAccess(): void;

/** Fire the OS call-screening role request (Android only; no-op iOS). Resolves the
 *  CALL_SCREENING_ROLE_MISSING pre-flight failure once granted. */
export function requestCallScreeningRole(): void;

/** Is Do Not Disturb / notification-policy access currently granted? (Android; iOS → true.)
 *  Use to re-check mid-exam whether the student revoked it. */
export function isDndAccessGranted(): Promise<boolean>;

/** Is a Guided Access session currently ACTIVE? (iOS only; Android → false.) Use to show a
 *  "how to exit Guided Access" reminder only when the student actually turned it on. */
export function isGuidedAccessActive(): Promise<boolean>;

/**
 * Subscribe to Guided Access SESSION start/end (iOS), via iOS's own status-change notification —
 * fires instantly, and once on subscribe with the current state. Reports a RUNNING SESSION, never
 * the Settings toggle (iOS exposes no API for that). Android → no-op.
 * @returns unsubscribe
 */
export function onGuidedAccessChange(listener: (active: boolean) => void): () => void;

// ── Exam admin grant ──────────────────────────────────────────────────────

/**
 * Request the exam-lockdown admin permission. Android → Device Admin activation
 * dialog; iOS → no-op (Guided Access is enabled manually). Re-run
 * runPreFlightCheck() afterwards to confirm it passed.
 */
export function requestExamAdmin(): void;

/**
 * Block screen capture on its own — no kiosk, no back-button lock, no monitoring (unlike
 * `<ExamSessionGuard>`). `true` when the screen appears, `false` when it goes away.
 * Captures come out black on both platforms. ⚠️ PLATFORM: Android — FLAG_SECURE (official).
 * iOS — undocumented secure-text-field container technique; verify on each major iOS, on a device.
 */
export function setScreenCaptureBlocked(blocked: boolean): void;

// ── Violation event bus ───────────────────────────────────────────────────

export interface ViolationEventBus {
  subscribe(listener: (violation: Violation) => void): () => void;
  emit(
    type: ViolationType,
    description: string,
    metadata?: Record<string, unknown>,
    overrideSeverity?: ViolationSeverity
  ): Violation;
  getLog(): Violation[];
  clearLog(): void;
  readonly criticalCount: number;
  readonly highCount: number;
}

export const violationBus: ViolationEventBus;
