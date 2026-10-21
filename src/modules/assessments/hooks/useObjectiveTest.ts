// Server state + timing/answer orchestration for the objective test flow.
//   • useObjectiveDetails(testId) — pre-test overview (IntroScreen).
//   • useObjectiveExam(testId)    — opens the session (getQuestions, once), tracks
//     per-question time intervals, and exposes save/submit/tab-switch mutations.
// Marks are server-evaluated; timetaken here is telemetry. Per-answer saves upsert,
// and the final submit re-sends EVERY answered question (idempotent), so a failed
// mid-test save is naturally recovered at submit — no separate Redux queue needed.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { AppState } from 'react-native';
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

/**
 * Is this attempt already FINAL on the server — submitted from another device (the same student
 * also open on web), or closed by the deadline/faculty?
 *
 * Retrying can never succeed, so the exam screen must land on the Submitted screen instead of
 * showing "Could not submit the test. Please try again." It used to treat every failure as
 * retryable, which TRAPPED a student who had submitted from web: the alert returned every time,
 * and because the screen never navigated away the exam guard never unmounted — so the phone
 * stayed PINNED and back just reopened the exam (reported from QA).
 *
 * 409 is the backend's signal here ("Test is already submitted!" / "Test is already closed!");
 * the message check is a backstop in case it ever arrives with a different status.
 */
export const isAlreadyFinalised = (e: unknown): boolean => {
  if (!(e instanceof ApiError)) return false;
  if (e.status === 409) return true;
  const m = objErrorMessage(e).toLowerCase();
  return m.includes('already submitted') || m.includes('already closed');
};

// ── time helpers ─────────────────────────────────────────────────────────────
const pad = (n: number): string => String(n).padStart(2, '0');
const stamp = (d: Date): string =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
  `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

/**
 * Per-question timing.
 *
 * ⚠️ The server SUMS `total_timetaken` across every call, so each payload must carry the time
 * NOT YET REPORTED — a DELTA, never a running total. Sending the cumulative figure (what this
 * did before) meant a question visited 3 times was reported as 10 → 30 → 60 → 60 and stored as
 * 160s for 60s of real reading; the more a student revisited, the worse it got. Matches the web
 * client, which posts one interval per question-leave.
 */
interface Timing {
  startedAt: Map<number, string>; // question_id → first-seen timestamp
  /** Closed intervals not yet handed to the server, per question.
   *
   *  A payload TAKES its intervals out of here as it is built, and they are pushed back only if
   *  the request never reaches the server (offline, or a failed POST) — so time is never lost
   *  and never sent twice. Holding them until a save SUCCEEDED raced: two saves for the same
   *  question in flight together (fast back-and-forth navigation) both carried the first
   *  interval, and the server SUMS, so it was counted twice — QA saw the timer double. */
  pending: Map<number, [string, string, number][]>;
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
    pending: new Map(),
    activeId: null,
    enterAt: null,
  }).current;

  // Close the currently-open interval into this question's PENDING (unreported) list.
  //
  // A ZERO-length interval is discarded, not banked as 1s. `buildAnswer` reopens the stopwatch
  // after saving ("so time keeps counting" — correct when the student STAYS, e.g. Clear response),
  // but `goq` saves and then navigates, so the reopened interval is closed microseconds later by
  // `enterQuestion`. Flooring that to 1s added a fabricated second to EVERY question visit — which
  // is why a question merely skimmed past recorded 0:01, and why heavy revisiting compounded it.
  // A genuine visit of half a second or more still rounds up to 1s.
  const flush = useCallback((): void => {
    if (t.activeId == null || !t.enterAt) return;
    const now = new Date();
    const enteredAt = t.enterAt;
    t.enterAt = null; // stopwatch closed either way — never leave it open on an early return
    const secs = Math.round((now.getTime() - enteredAt.getTime()) / 1000);
    if (secs <= 0) return; // nothing really elapsed — don't invent a second
    const list = t.pending.get(t.activeId) ?? [];
    list.push([stamp(enteredAt), stamp(now), secs]);
    t.pending.set(t.activeId, list);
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

  // PAUSE the per-question stopwatch while the app isn't in the foreground, and resume it on the
  // SAME question when it comes back.
  //
  // The interval is a wall-clock delta, so without this the whole background period lands on
  // whichever question happened to be active: a student who answers a phone call mid-exam banked
  // the entire call onto one question (observed in QA — a single question read 59 minutes on a
  // 30-minute exam, and that attempt totalled 90 minutes across two answers).
  //
  // This mirrors what the exam COUNTDOWN already does (ObjectiveExamScreen stamps the leave and
  // subtracts the away seconds on return) — the two were inconsistent, with the same background
  // window subtracted from the exam clock and added to the question timer.
  //
  // Any non-'active' state pauses: Android background, and on iOS 'inactive' too (app switcher,
  // notification shade, an incoming-call banner). iOS fires inactive→background, and the second
  // transition is a no-op because `flush` already closed the stopwatch.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') {
        flush(); // bank what was genuinely spent, then stop counting
      } else if (t.activeId != null && !t.enterAt) {
        t.enterAt = new Date(); // back in the foreground — resume the same question
      }
    });
    return () => sub.remove();
  }, [t, flush]);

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
      // Time NOT YET REPORTED for this question — the server SUMS what we send (see Timing).
      // Shape matches the web client exactly: ONE flat triple [start, end, secs], as a real
      // array (we used to send a JSON *string* of nested arrays, which is why `timetaken` came
      // back null in DynamoDB). Normally there's exactly one unsent interval — the visit just
      // ended; several only pile up when a save was skipped offline or failed, and they're
      // merged into one span whose `secs` is still exact.
      const unsent = t.pending.get(q.id) ?? [];
      const secs = unsent.reduce((n, iv) => n + iv[2], 0);
      const span: ObjAnswerPayload['timetaken'] = unsent.length
        ? [unsent[0]![0], unsent[unsent.length - 1]![1], secs]
        : [];
      t.pending.delete(q.id); // taken for this report; restoreTime puts them back if it fails
      const payload: ObjAnswerPayload = {
        question_id: q.id,
        question_option_id: optionId != null ? [optionId] : [],
        field_type: q.fieldType,
        option_order: 0, // MCQ (ordering questions would send 1)
        total_timetaken: secs,
        timetaken: span,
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

  /** Push a payload's time back into `pending` because the request never reached the server.
   *  Rebuilt from the payload itself, so nothing has to be remembered about what it carried —
   *  and it goes to the FRONT, keeping the intervals in the order they happened. */
  const restoreTime = useCallback(
    (payload: ObjAnswerPayload): void => {
      const [start, end, secs] = payload.timetaken;
      if (typeof start !== 'string' || typeof end !== 'string' || typeof secs !== 'number') return;
      if (secs <= 0) return;
      const list = t.pending.get(payload.question_id) ?? [];
      list.unshift([start, end, secs]);
      t.pending.set(payload.question_id, list);
    },
    [t],
  );

  // Background per-answer save: fire-and-forget, no popup. Skipped while offline (the answer
  // stays in the screen's local state and is re-sent in the final submission).
  //
  // Offline or a failed POST puts the time BACK, so it rides along with the next report instead
  // of being lost. Since the server SUMS what it receives, the time must leave `pending` exactly
  // once — taken when the payload is built, returned only if the request didn't happen.
  const saveAnswer = useCallback(
    (payload: ObjAnswerPayload): void => {
      if (!isOnline()) {
        restoreTime(payload);
        return;
      }
      void objectiveApi.saveAnswer(testId, payload).catch(() => restoreTime(payload));
    },
    [testId, restoreTime],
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
    onError: (e, vars) => {
      // The submit carried each answer's unreported time and it didn't land — put it back, so a
      // retry still reports it (the screen re-arms and lets the student submit again).
      vars.answers.forEach(restoreTime);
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
