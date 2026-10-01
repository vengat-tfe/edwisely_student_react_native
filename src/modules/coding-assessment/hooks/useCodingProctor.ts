// The proctoring event log for a coding test: turns an in-app event into one
// POST /codingAssessment/recordProctorAction, the same call the web app makes.
//
// Two rules the backend enforces, and one this hook adds:
//   • `proctor_event_id` is REQUIRED and must be a row from THIS test's `proctoring_events`
//     catalog (getTestDetails) — resolved here by event_code, never hardcoded, since the seed
//     ids differ per environment. A code the catalog doesn't carry is silently skipped: sending
//     an unknown id would 400, and a dropped log line beats an error mid-test.
//   • one call per event.
//   • DEDUPE (ours), because the SDK is a POLLER, not an event source. Two shapes:
//       – discrete actions (a screenshot, a back press) → one report per window;
//       – persistent device state (`dedupe: 'once'`: no lock screen, VPN up, external display)
//         → one report per attempt. A window is the wrong tool there: the condition holds for
//         the whole test, so a window only spaces the same fact out instead of collapsing it.
//     Both key on action + event_code, so the ~20 violations filed under `warningIssued` can't
//     suppress each other.
import { useCallback, useRef } from 'react';

import { codingAssessmentApi, type CodingProctorReport } from '../services/codingAssessmentApi';

/** One report per event_code per this window. Matches the objective/subjective exams. */
const PROCTOR_THROTTLE_MS = 10_000;

export interface ProctorReportOptions {
  /** `false` for events the CALLER already dedupes exactly (the window focus/blur pair, which
   *  fires once per away-period, and monitoringStarted, which fires once per attempt). The
   *  timestamp is still recorded either way, so a throttled report of the same code that lands
   *  right after is suppressed. */
  throttle?: boolean;
}

export interface ProctorReportOptionsWithDetail extends ProctorReportOptions {
  /** Overrides `rep.detail` for `extra_details` — used where only the caller knows WHICH
   *  reason it was (e.g. the auto-submit path, which is shared by timer and faculty-end). */
  detail?: string;
}

export type ProctorReporter = (
  rep: CodingProctorReport,
  opts?: ProctorReportOptionsWithDetail,
) => void;

/**
 * Returns a STABLE reporter — its identity never changes, so it can be passed to a memoized
 * child or listed in an effect's deps without re-subscribing anything. The latest testId /
 * catalog are read through a ref at call time.
 *
 * Fire-and-forget by design: proctoring telemetry must never surface an error or block a
 * timed test.
 */
export const useCodingProctor = (
  testId: number | undefined,
  eventIds: Record<string, number> | undefined,
  /** getTestDetails' `proctoring_enabled`. Undefined while the test is still loading — nothing
   *  can be reported then anyway, since the catalog isn't known either. */
  enabled: boolean | undefined,
): ProctorReporter => {
  const ctx = useRef({ testId, eventIds, enabled });
  ctx.current = { testId, eventIds, enabled };
  const lastAt = useRef(new Map<string, number>());
  const reportedOnce = useRef(new Set<string>());

  return useCallback((rep, opts) => {
    const { testId: tid, eventIds: ids, enabled: on } = ctx.current;
    if (!tid || on === false) return;
    const eventId = ids?.[rep.eventCode];
    if (eventId == null) return; // not in this test's catalog → not reportable
    // action + event_code, NOT event_code alone: every device-integrity violation shares the
    // `warningIssued` code, and keying on that would let the first one seen hide all the rest.
    const key = `${rep.eventCode}:${rep.action}`;
    const now = Date.now();
    if (rep.dedupe === 'once') {
      if (reportedOnce.current.has(key)) return;
      reportedOnce.current.add(key);
    } else if (
      opts?.throttle !== false &&
      now - (lastAt.current.get(key) ?? 0) < PROCTOR_THROTTLE_MS
    ) {
      return;
    }
    lastAt.current.set(key, now);
    void codingAssessmentApi
      .recordProctorAction(tid, rep.action, eventId, opts?.detail ?? rep.detail ?? '')
      .catch(() => {});
  }, []);
};
