// ─────────────────────────────────────────────────────────────────────────────
// ExamContext.tsx — React context exposing exam session state and violations
// Usage: wrap your exam screen in <ExamGuardProvider> then use useExamSession()
// ─────────────────────────────────────────────────────────────────────────────

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { violationBus } from '../utils/ViolationEventBus';
import {
  ExamGuardConfig,
  ExamSession,
  Violation,
  ViolationReport,
} from '../types';

// ── Context shape ─────────────────────────────────────────────────────────────

interface ExamContextValue {
  /** All violations recorded so far */
  violations: Violation[];
  /** True while the exam is active (navigation locked) */
  isLocked: boolean;
  /** Count of critical violations */
  criticalCount: number;
  /** Count of high-severity violations */
  highCount: number;
  /** Call when the student submits their exam — unlocks navigation */
  submitExam: () => ViolationReport;
  /** Current session metadata */
  session: ExamSession;
}

const ExamContext = createContext<ExamContextValue | null>(null);

// ── Provider ─────────────────────────────────────────────────────────────────

interface ExamGuardProviderProps {
  children: React.ReactNode;
  examId: string;
  candidateId: string;
  config?: ExamGuardConfig;
}

export function ExamGuardProvider({
  children,
  examId,
  candidateId,
  config = {},
}: ExamGuardProviderProps): React.JSX.Element {
  const [violations, setViolations] = useState<Violation[]>([]);
  const [isLocked, setIsLocked] = useState(true);
  const startedAtRef = useRef(Date.now());

  const buildReport = useCallback((): ViolationReport => {
    const log = violationBus.getLog();
    const session: ExamSession = {
      examId,
      candidateId,
      startedAt: startedAtRef.current,
      submittedAt: Date.now(),
      violations: log,
      isLocked: false,
    };
    return {
      session,
      totalViolations: log.length,
      criticalCount: violationBus.criticalCount,
      highCount: violationBus.highCount,
      summary: buildSummary(log),
    };
  }, [examId, candidateId]);

  const handleAutoSubmit = useCallback(() => {
    const report = buildReport();
    setIsLocked(false);
    config.onForceSubmit?.(report);
  }, [buildReport, config]);

  // Subscribe to the violation bus
  useEffect(() => {
    const unsubscribe = violationBus.subscribe((violation) => {
      setViolations((prev) => [...prev, violation]);

      // Call user-provided callback
      config.onViolation?.(violation);

      // Auto-submit if threshold exceeded
      if (
        config.autoSubmitOnViolations !== undefined &&
        violationBus.criticalCount >= config.autoSubmitOnViolations
      ) {
        handleAutoSubmit();
      }
    });

    return unsubscribe;
  }, [config, handleAutoSubmit]);

  const submitExam = useCallback((): ViolationReport => {
    const report = buildReport();
    setIsLocked(false);
    config.onForceSubmit?.(report);
    return report;
  }, [buildReport, config]);

  const criticalCount = useMemo(
    () => violations.filter((v) => v.severity === 'critical').length,
    [violations]
  );

  const highCount = useMemo(
    () => violations.filter((v) => v.severity === 'high').length,
    [violations]
  );

  const session: ExamSession = useMemo(
    () => ({
      examId,
      candidateId,
      startedAt: startedAtRef.current,
      violations,
      isLocked,
    }),
    [examId, candidateId, violations, isLocked]
  );

  const value: ExamContextValue = {
    violations,
    isLocked,
    criticalCount,
    highCount,
    submitExam,
    session,
  };

  return <ExamContext.Provider value={value}>{children}</ExamContext.Provider>;
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useExamSession(): ExamContextValue {
  const ctx = useContext(ExamContext);
  if (!ctx) {
    throw new Error('useExamSession must be used inside <ExamGuardProvider>');
  }
  return ctx;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function buildSummary(violations: Violation[]): string {
  if (violations.length === 0) return 'No violations detected.';

  const counts = violations.reduce<Record<string, number>>((acc, v) => {
    acc[v.type] = (acc[v.type] ?? 0) + 1;
    return acc;
  }, {});

  const parts = Object.entries(counts)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5)
    .map(([type, count]) => `${type}: ${count}`);

  return `${violations.length} violation(s) — ${parts.join(', ')}`;
}
