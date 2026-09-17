// ─────────────────────────────────────────────────────────────────────────────
// ViolationEventBus.ts — Central event bus for all exam guard violations
// ─────────────────────────────────────────────────────────────────────────────

import { Violation, ViolationType, ViolationSeverity, SEVERITY_MAP } from '../types';

type ViolationListener = (violation: Violation) => void;

let _listenerCount = 0;

class ViolationEventBus {
  private listeners: Map<string, ViolationListener> = new Map();
  private violationLog: Violation[] = [];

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
