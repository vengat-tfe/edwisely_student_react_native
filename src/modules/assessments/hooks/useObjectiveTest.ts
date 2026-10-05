// Server state + timing/answer orchestration for the objective test flow.
//   • useObjectiveDetails(testId) — pre-test overview (IntroScreen).
//   • useObjectiveExam(testId)    — opens the session (getQuestions, once), tracks
//     per-question time intervals, and exposes save/submit/tab-switch mutations.
// Marks are server-evaluated; timetaken here is telemetry. Per-answer saves upsert,
// and the final submit re-sends EVERY answered question (idempotent), so a failed
// mid-test save is naturally recovered at submit — no separate Redux queue needed.
import { useCallback, useMemo, useRef } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';

import { ApiError, isOfflineError } from '@core/api';
import { datadog } from '@core/datadog';
import { isOnline, logger } from '@core/utils';

import { objectiveApi } from '../services/objectiveApi';
import type {
  ObjAnswerPayload,
  ObjProctorAction,
  ObjQuestionVM,
  ObjSubmitResponseDTO,
} from '../types';

export const objectiveKeys = {
  all: ['objective'] as const,
  details: (id: number) => [...objectiveKeys.all, 'details', id] as const,
  questions: (id: number) => [...objectiveKeys.all, 'questions', id] as const,
  results: (id: number) => [...objectiveKeys.all, 'results', id] as const,
};

export const useObjectiveResults = (testId: number) =>
  useQuery({
    queryKey: objectiveKeys.results(testId),
    queryFn: () => objectiveApi.getResults(testId),
    enabled: testId > 0,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnReconnect: false,
    // The screen surfaces the API message itself (403 not-released → popup → close).
    meta: { silent: true },
  });

export const useObjectiveDetails = (testId: number) =>
  useQuery({
    queryKey: objectiveKeys.details(testId),
    queryFn: () => objectiveApi.getDetails(testId),
    enabled: testId > 0,
    // 409 maps to kind 'unknown', which the global policy would retry 2× (3 hits). These
    // are hard "can't open" errors (attempts exceeded / closed / not found) — never retry.
    retry: false,
    // Test flow → NEVER serve cached/stale data: fetch fresh every time the screen opens,
    // and don't refetch in the background mid-flow.
    staleTime: 0,
    gcTime: 0,
    refetchOnReconnect: false,
    // The screen surfaces the API message itself (popup → close), so skip the global popup.
    meta: { silent: true },
  });

/** User-facing message from an objective API error — the backend message when present.
 *  In-body errors carry `details` as the message STRING; real HTTP errors carry the raw
 *  body OBJECT ({ status, message, data }) — handle both so we never fall back for a
 *  message the backend actually sent (e.g. "Test is already closed!"). */
export const objErrorMessage = (e: unknown): string => {
  if (e instanceof ApiError) {
    const d = e.details;
    if (typeof d === 'string' && d.trim()) return d.trim();
    if (d && typeof d === 'object') {
      const m = (d as { message?: unknown }).message;
      if (typeof m === 'string' && m.trim()) return m.trim();
    }
  }
  return 'Something went wrong. Please try again.';
};

// ── time helpers ─────────────────────────────────────────────────────────────
const pad = (n: number): string => String(n).padStart(2, '0');
const stamp = (d: Date): string =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
  `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

interface Timing {
  startedAt: Map<number, string>; // question_id → first-seen timestamp
  accum: Map<number, number>; // question_id → accumulated seconds (closed intervals)
  intervals: Map<number, [string, string, number][]>; // closed [start,end,secs]
  activeId: number | null;
  enterAt: Date | null;
}

/**
 * Exam controller. Opens the session (getQuestions) on mount and returns the questions +
 * resume state. Test flow → no caching: fresh fetch every entry (a resume re-opens and
 * restores prior answers, per the API), but NO background refetch mid-test — the exam runs
 * on that one fetch + local answer state, so a reconnect won't re-open the session or wipe
 * progress. `enterQuestion` starts a timing interval; `buildAnswer` snapshots it.
 */
export const useObjectiveExam = (testId: number) => {
  const questionsQ = useQuery({
    queryKey: objectiveKeys.questions(testId),
    queryFn: () => objectiveApi.getQuestions(testId),
    enabled: testId > 0,
    staleTime: 0, // never serve stale — always the live session state
    gcTime: 0, // drop on unmount so the next entry re-opens fresh
    retry: false,
    refetchOnReconnect: false, // don't re-open the session / disturb progress on reconnect
    meta: { silent: true }, // the exam screen surfaces the API message itself (popup → close)
  });

  const t = useRef<Timing>({
    startedAt: new Map(),
    accum: new Map(),
    intervals: new Map(),
    activeId: null,
    enterAt: null,
  }).current;

  // Close the currently-open interval into the accumulator.
  const flush = useCallback((): void => {
    if (t.activeId == null || !t.enterAt) return;
    const now = new Date();
    const secs = Math.max(1, Math.round((now.getTime() - t.enterAt.getTime()) / 1000));
    const list = t.intervals.get(t.activeId) ?? [];
    list.push([stamp(t.enterAt), stamp(now), secs]);
    t.intervals.set(t.activeId, list);
    t.accum.set(t.activeId, (t.accum.get(t.activeId) ?? 0) + secs);
    t.enterAt = null;
  }, [t]);

  // Make a question active (starts its interval). Call when the question is shown.
  const enterQuestion = useCallback(
    (questionId: number): void => {
      if (t.activeId === questionId && t.enterAt) return;
      flush();
      t.activeId = questionId;
      t.enterAt = new Date();
      if (!t.startedAt.has(questionId)) t.startedAt.set(questionId, stamp(t.enterAt));
    },
    [t, flush],
  );

  // Build an API-3 answer payload for a question. `index` null ⇒ cleared answer.
  const buildAnswer = useCallback(
    (
      q: ObjQuestionVM,
      index: number | null,
      actionType: number,
      bookmarked = false,
    ): ObjAnswerPayload => {
      flush(); // close current interval so timetaken/total are up to date
      const optionId = index != null ? q.options[index]?.id : undefined;
      const payload: ObjAnswerPayload = {
        question_id: q.id,
        question_option_id: optionId != null ? [optionId] : [],
        field_type: q.fieldType,
        option_order: 0, // MCQ (ordering questions would send 1)
        total_timetaken: t.accum.get(q.id) ?? 0,
        timetaken: JSON.stringify(t.intervals.get(q.id) ?? []),
        action_type: actionType,
        internet_speed: 0,
        screenshot: 0,
        question_section_id: q.sectionId,
        question_section_marks: q.marks,
        started_time: t.startedAt.get(q.id) ?? stamp(new Date()),
        isBookMarked: bookmarked,
      };
      if (t.activeId === q.id) t.enterAt = new Date(); // reopen so time keeps counting
      return payload;
    },
    [t, flush],
  );

  // Background per-answer save: fire-and-forget, no popup. Skipped while offline (the
  // answer stays in the screen's local state and is re-sent in the final submission).
  const saveAnswer = useCallback(
    (payload: ObjAnswerPayload): void => {
      if (!isOnline()) return;
      void objectiveApi.saveAnswer(testId, payload).catch(() => {});
    },
    [testId],
  );

  // Final submission — the screen awaits this and shows its own loader/alert, so the
  // global error popup is suppressed via `meta.silent`.
  const submitMut = useMutation({
    meta: { silent: true },
    mutationFn: (input: {
      submissionType: number;
      answers: ObjAnswerPayload[];
      reason?: string;
    }): Promise<ObjSubmitResponseDTO> =>
      objectiveApi.submitTest({ questionnaireId: testId, ...input }),
    // Datadog custom actions — support/debug signal for exam submission outcomes. Fire-and-forget
    // (the seam swallows); the screen still owns its own loader/alert UX via meta.silent above.
    onSuccess: () => datadog.rum.addAction('assessment.submit_succeeded', { test_id: testId }),
    onError: (e) => {
      if (isOfflineError(e)) return; // offline is handled globally, not a real submit failure
      datadog.rum.addAction('assessment.submit_failed', {
        test_id: testId,
        reason: e instanceof ApiError ? e.kind : String(e),
      });
    },
  });

  // Proctoring log (recordProctorAction). Best-effort telemetry: never surfaces an error and
  // never blocks the exam. `proctorEventId` MUST be resolved from the details catalog by the
  // caller — a missing/invalid id would 400, so the caller skips instead. `extraDetails` is the
  // canonical token saying WHICH detection/reason this was (see ObjProctorReport.detail).
  //
  // Both failure paths below are logged via logger.warn (NOT .info — only warn/error reach
  // Datadog). They used to be silent, which is why a whole exam's proctoring could go missing
  // with no trace: an offline moment drops events, and a rejected POST was swallowed whole.
  const recordProctor = useCallback(
    (action: ObjProctorAction, proctorEventId: number, extraDetails = ''): void => {
      if (!isOnline()) {
        logger.warn(
          `[objective] proctor event dropped (offline): action=${action} id=${proctorEventId} detail=${extraDetails || '-'} test=${testId}`,
        );
        return;
      }
      void objectiveApi
        .recordProctorAction(testId, action, proctorEventId, false, extraDetails)
        .catch((e: unknown) => {
          logger.warn(
            `[objective] recordProctorAction failed: action=${action} id=${proctorEventId} detail=${extraDetails || '-'} test=${testId} — ${e instanceof Error ? e.message : String(e)}`,
          );
        });
    },
    [testId],
  );

  // Stable identity so screen effects (the 1-second timer especially) don't tear down
  // on every render — the members are already stable (useCallback / query / mutation).
  return useMemo(
    () => ({
      questionsQ,
      enterQuestion,
      buildAnswer,
      saveAnswer,
      submitMut,
      recordProctor,
    }),
    [questionsQ, enterQuestion, buildAnswer, saveAnswer, submitMut, recordProctor],
  );
};
