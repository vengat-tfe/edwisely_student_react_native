// ─────────────────────────────────────────────────────────────────────────────
// ViolationEventBus.ts — Central event bus for all exam guard violations
// ─────────────────────────────────────────────────────────────────────────────

import { Violation, ViolationType, ViolationSeverity, SEVERITY_MAP } from '../types';

type ViolationListener = (violation: Violation) => void;

let _listenerCount = 0;

/**
 * Violations that are still DETECTED by their guard but deliberately NOT dispatched: no
 * violationLog entry, no listener call. So they reach no screen, no banner, no proctoring log
 * and no report total — while the detection code itself stays in place, ready to turn back on
 * by removing an entry here.
 *
 * Suppressing at the BUS rather than in the guard is deliberate: it's the one chokepoint every
 * flow reads from (objective/adaptive/subjective via `config.onViolation`, coding via the
 * `violations` array from `useExamSession`), so one entry covers all of them — and it keeps the
 * array itself clean, which matters because the coding screen only reacts to its LAST element,
 * so a signal repeating every few seconds can mask a real violation arriving in the same batch.
 *
 * ⚠️ LOCAL DEVIATION from the reference copy — see EXAM_GUARD.md. Preserve it on the next
 * upstream sync; a wholesale folder copy would silently restore the suppressed detections.
 */
const SUPPRESSED_VIOLATIONS = new Set<ViolationType>([
  // Mobile hotspot. A shared connection is weak, circumstantial evidence (a smartwatch or a
  // sibling's phone looks identical to a laptop being fed answers), it gates nothing, and the
  // poll re-raises it every 3s for as long as it's on — so one student who left hotspot enabled
  // generates a MEDIUM warning every few seconds for the whole exam. Not worth the noise.
  // (It also never actually fired: WifiManager.isWifiApEnabled is hidden-API blocked for
  // targetSdk 28+ and this app is minSdk 29 / targetSdk 36, while iOS hardcodes false. This
  // entry is therefore also a guard rail — if that native method is ever "fixed", it still
  // won't start spamming every student's log.)
  'HOTSPOT_SHARING_DETECTED',
]);

class ViolationEventBus {
  private listeners: Map<string, ViolationListener> = new Map();
  private violationLog: Violation[] = [];
  /** Types already logged as suppressed, so the trace prints ONCE per type, not per poll. */
  private suppressedSeen = new Set<ViolationType>();

  /**
   * Subscribe to all violation events. Returns an unsubscribe function.
   */
  subscribe(listener: ViolationListener): () => void {
    const id = `listener_${++_listenerCount}`;
    this.listeners.set(id, listener);
    return () => this.listeners.delete(id);
  }

  /**
   * Emit a new violation — called by guards when they detect something.
   *
   * A SUPPRESSED_VIOLATIONS type returns here without being logged or dispatched. The object is
   * still built and returned so the signature is unchanged for any caller that uses it.
   */
  emit(
    type: ViolationType,
    description: string,
    metadata?: Record<string, unknown>,
    overrideSeverity?: ViolationSeverity
  ): Violation {
    const violation: Violation = {
      id: `v_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      type,
      severity: overrideSeverity ?? SEVERITY_MAP[type] ?? 'medium',
      timestamp: Date.now(),
      description,
      metadata,
    };

    if (SUPPRESSED_VIOLATIONS.has(type)) {
      // Traced once per type so a dev can still see the detection happened — grep "[ExamGuard]"
      // in the device log. Once per type, never per poll, so a 3s detector can't flood the log.
      if (!this.suppressedSeen.has(type)) {
        this.suppressedSeen.add(type);
        console.warn(`[ExamGuard] ${type} detected but SUPPRESSED (not reported): ${description}`);
      }
      return violation;
    }

    this.violationLog.push(violation);

    this.listeners.forEach((listener) => {
      try {
        listener(violation);
      } catch (err) {
        // Guard listener errors must never crash the exam session
        console.warn('[ExamGuard] Listener error:', err);
      }
    });

    return violation;
  }

  getLog(): Violation[] {
    return [...this.violationLog];
  }

  clearLog(): void {
    this.violationLog = [];
    // Re-arm the once-per-type suppression trace, so the NEXT exam session logs it again
    // (ExamSessionGuard calls clearLog on mount) instead of staying silent for the process life.
    this.suppressedSeen.clear();
  }

  get criticalCount(): number {
    return this.violationLog.filter((v) => v.severity === 'critical').length;
  }

  get highCount(): number {
    return this.violationLog.filter((v) => v.severity === 'high').length;
  }
}

// Singleton — one bus per app process
export const violationBus = new ViolationEventBus();
