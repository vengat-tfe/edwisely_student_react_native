// ─────────────────────────────────────────────────────────────────────────────
// index.ts — Public API for react-native-exam-guard
// ─────────────────────────────────────────────────────────────────────────────

// Main wrapper component — use this around your exam screen
export { ExamSessionGuard } from './ExamSessionGuard';

// React context and hook — use inside any component within ExamSessionGuard
export { ExamGuardProvider, useExamSession } from './context/ExamContext';

// Optional UI component — drop into your exam screen for real-time alerts
export { ViolationBanner } from './ViolationBanner';

// Types — useful for integrating violation reports with your backend
export type {
  Violation,
  ViolationSeverity,
  ViolationType,
  ViolationReport,
  ExamSession,
  ExamGuardConfig,
  LockdownLostReason,
} from './types';

// Pre-flight check — run before allowing exam to start
export { runPreFlightCheck } from './utils/PreFlightCheck';
export type { PreFlightResult, PreFlightFailure, PreFlightOptions } from './utils/PreFlightCheck';

// Request the exam-lockdown admin permission — Android fires the Device Admin
// activation dialog; iOS is a no-op (Guided Access is manual). Call on a grantable
// pre-flight failure, then re-run runPreFlightCheck().
export { requestExamAdmin } from './utils/requestExamAdmin';

// Open the OS settings/role prompts for the Android-only pre-flight grants (DND access,
// call-screening role) — same seam idea as requestExamAdmin. No-ops on iOS.
export {
  requestDndAccess,
  requestCallScreeningRole,
  isDndAccessGranted,
  isGuidedAccessActive,
  onGuidedAccessChange,
} from './utils/requestPermissions';

// Block screen capture on its own (no kiosk, no back-button lock, no monitoring) — for screens
// that shouldn't be screenshotted but aren't exams. Captures come out black on both platforms
// (⚠️ iOS via an undocumented secure-container technique). See utils/screenCapture.ts.
export { setScreenCaptureBlocked } from './utils/screenCapture';

// Advanced: access the violation bus directly for custom integrations
export { violationBus } from './utils/ViolationEventBus';

// Constants: the full list of flagged AI apps and domains
export { AI_APP_IDENTIFIERS, AI_API_DOMAINS, SEVERITY_MAP } from './types';
