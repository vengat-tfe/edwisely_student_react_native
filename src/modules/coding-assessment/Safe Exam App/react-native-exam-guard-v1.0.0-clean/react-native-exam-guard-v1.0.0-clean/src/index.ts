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
} from './types';

// Pre-flight check � run before allowing exam to start
export { runPreFlightCheck } from './utils/PreFlightCheck';
export type { PreFlightResult, PreFlightFailure } from './utils/PreFlightCheck';

// Advanced: access the violation bus directly for custom integrations
export { violationBus } from './utils/ViolationEventBus';

// Constants: the full list of flagged AI apps and domains
export { AI_APP_IDENTIFIERS, AI_API_DOMAINS, SEVERITY_MAP } from './types';
