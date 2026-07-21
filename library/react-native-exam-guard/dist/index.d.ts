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
  | 'WIFI_DISABLED_DURING_EXAM';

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

export interface ExamGuardConfig {
  blockedApps?: string[];
  blockedDomains?: string[];
  allowBriefBackground?: boolean;
  backgroundGracePeriodMs?: number;
  autoSubmitOnViolations?: number;
  onViolation?: (violation: Violation) => void;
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

export function runPreFlightCheck(): Promise<PreFlightResult>;

// ── Exam admin grant ──────────────────────────────────────────────────────

/**
 * Request the exam-lockdown admin permission. Android → Device Admin activation
 * dialog; iOS → no-op (Guided Access is enabled manually). Re-run
 * runPreFlightCheck() afterwards to confirm it passed.
 */
export function requestExamAdmin(): void;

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
