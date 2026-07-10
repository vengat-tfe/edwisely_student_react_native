// The adaptive-exam state machine. One screen hosts the whole attempt→results flow
// in place (no navigation between phases — CaseStudyScreen pattern), driven by this hook:
//
//   boot ──getNextQuestion──▶ exam ──answer loop──▶ submitting ──endTest──▶ results
//     │ (also = resume restore)  │ proctoring · early End                     │ Retake
//     ▶ bootError (retry)        ▶ submitError (retry)                        ▶ boot (new id)
//
// No time limit: the test ends only at the last question (test_complete), a manual End,
// or the malpractice auto-submit — there is no countdown clock.
//
// getNextQuestion/logResponse are a stateful server CURSOR (same call returns different
// data after every answer), so the loop is imperative — NOT useQuery (caching/refetch
// semantics would replay stale questions). Only immutable reads (analysis, weak topics)
// use TanStack Query, from the screen.
import { useCallback, useEffect, useRef, useState } from 'react';

import { isOfflineError } from '@core/api';
import { hideLoader, showAlert, showLoader } from '@core/utils';

import { practiceTestsApi } from '../services/practiceTestsApi';
import {
  TAB_SWITCH_LIMIT,
  TAB_SWITCH_WARN_AT,
  type NextQuestionData,
  type ProctorEventCode,
  type Question,
  type SubmissionType,
  type TopicObj,
} from '../types';
import { errorMessage, isValidationError, useStartTest } from './usePracticeTests';
import {
  clearPersistedSwitches,
  readPersistedSwitches,
  useProctorEvents,
} from './useProctorEvents';

export type RunnerPhase = 'boot' | 'bootError' | 'exam' | 'submitting' | 'submitError' | 'results';

export interface TestRunner {
  phase: RunnerPhase;
  practiceId: number;
  question: Question | null;
  questionNumber: number;
  totalQuestions: number;
  /** Elapsed time in the test (counts UP; seeded from the server on resume). No limit. */
  elapsedSecs: number;
  /** An answer/next chain is in flight (buttons disable; global loader is up anyway). */
  busy: boolean;
  /** logResponse landed but getNextQuestion failed — show the inline retry row. */
  nextFailed: boolean;
  /** How the test ended (drives the results reason line). Null until finished. */
  submissionType: SubmissionType | null;
  /** App-switch count (proctoring) + the returned-from-background warning modal. */
  tabSwitchCount: number;
  proctorWarningVisible: boolean;
  dismissProctorWarning: () => void;
  boot: () => void;
  /** Submit the current question. undefined = skip (not offered in the UI, but the
   *  contract matches the API). Chains logResponse → getNextQuestion. */
  advance: (selectedOptionId?: string | number) => void;
  /** Re-run only the getNextQuestion half after nextFailed. */
  retryNext: () => void;
  /** End the test now (manual = 3; the malpractice auto-submit path calls it with 4). */
  finishTest: (type: SubmissionType) => void;
  /** Start a fresh test on the same scope and restart the flow in place. */
  retake: () => void;
}

export const useTestRunner = (params: {
  practiceId: number;
  csm: number;
  topics: TopicObj[];
  totalQuestions?: number;
}): TestRunner => {
  const startTest = useStartTest();

  const [phase, setPhase] = useState<RunnerPhase>('boot');
  const [practiceId, setPracticeId] = useState(params.practiceId);
  const [question, setQuestion] = useState<Question | null>(null);
  const [questionNumber, setQuestionNumber] = useState(1);
  const [totalQuestions, setTotalQuestions] = useState(params.totalQuestions ?? 0);
  const [elapsedSecs, setElapsedSecs] = useState(0);
  const [busy, setBusy] = useState(false);
  const [nextFailed, setNextFailed] = useState(false);
  const [submissionType, setSubmissionType] = useState<SubmissionType | null>(null);
  const [initialTabSwitches, setInitialTabSwitches] = useState(0);
  const [proctorWarningVisible, setProctorWarningVisible] = useState(false);

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const practiceIdRef = useRef(practiceId);
  practiceIdRef.current = practiceId;
  const advancingRef = useRef(false); // answer chain in flight (double-tap guard)
  const doneRef = useRef(false); // endTest already dispatched
  const questionShownAtRef = useRef(Date.now());
  // Elapsed stopwatch: base = server's elapsed_seconds at (re)start; live = base + wall-clock
  // since the anchor, so it stays correct across app backgrounding.
  const elapsedBaseRef = useRef(0);
  const elapsedAnchorRef = useRef(Date.now());

  // ── finish ──────────────────────────────────────────────────────────────────
  // No feed/analysis invalidation here: the feed refetches on the landing screen's focus
  // and the results phase fetches analysis/weak-topics fresh on mount — so nothing is
  // refetched in the background while the student is still in the runner.
  const finishTest = useCallback((type: SubmissionType): void => {
    if (doneRef.current) return;
    doneRef.current = true;
    setSubmissionType(type);
    setPhase('submitting');
    setProctorWarningVisible(false);
    showLoader('Submitting test…');
    practiceTestsApi
      .endTest(practiceIdRef.current, type)
      .then(() => {
        clearPersistedSwitches(practiceIdRef.current); // test done → drop the persisted count
        setPhase('results');
      })
      .catch((error: unknown) => {
        if (isValidationError(error)) {
          // "already completed" — a previous submit landed; results are there.
          clearPersistedSwitches(practiceIdRef.current);
          setPhase('results');
          return;
        }
        doneRef.current = false; // allow Retry
        setPhase('submitError');
      })
      .finally(hideLoader);
  }, []);
  const finishRef = useRef(finishTest);
  finishRef.current = finishTest;

  // ── proctoring (handoff §7): warn on return from background, auto-submit at limit ──
  const emitProctorRef = useRef<
    (code: ProctorEventCode, metadata?: Record<string, unknown>) => void
  >(() => {});
  const onTabReturn = useCallback((count: number): void => {
    if (phaseRef.current !== 'exam') return;
    if (count >= TAB_SWITCH_LIMIT) {
      emitProctorRef.current('autoSubmitTriggered', { reason: 'excessive_app_switches' });
      finishRef.current(4);
      return;
    }
    if (count === TAB_SWITCH_WARN_AT) {
      emitProctorRef.current('warningIssued', {
        message: `App switch ${count} of ${TAB_SWITCH_LIMIT} — the test auto-submits at the limit`,
        reason: 'app_switches',
      });
    }
    setProctorWarningVisible(true);
  }, []);

  const proctor = useProctorEvents(practiceId, phase === 'exam', initialTabSwitches, onTabReturn);
  emitProctorRef.current = proctor.emit;

  // ── boot (also = resume restore) ─────────────────────────────────────────────
  const boot = useCallback((): void => {
    setPhase('boot');
    practiceTestsApi
      .getNextQuestion(practiceIdRef.current)
      .then((data) => {
        setTotalQuestions(data.total_questions);
        if (data.test_complete || !data.question) {
          finishRef.current(3); // all answered but never finalized → finalize now
          return;
        }
        // Seed from whichever is higher: the server's count or the locally-persisted one
        // (which survives an app-kill).
        const serverSwitches = data.violation_counts?.tab_switch_count ?? 0;
        const seed = Math.max(serverSwitches, readPersistedSwitches(practiceIdRef.current));
        // Reconcile the backend: an app-kill's tabHidden POST usually dies mid-flight with the
        // process, so the server under-counts. Now we're alive + online again — replay only the
        // exact shortfall (never the ones that already landed) so proctoring counts the kill too.
        for (let n = serverSwitches; n < seed; n++) {
          emitProctorRef.current('tabHidden', { count: n + 1, reason: 'resume_reconciliation' });
        }
        // If that already meets the limit, a killed-and-reopened attempt auto-submits instead
        // of letting the student resume past it.
        if (seed >= TAB_SWITCH_LIMIT) {
          finishRef.current(4);
          return;
        }
        setInitialTabSwitches(seed);
        // Seed the elapsed stopwatch from the server (resume continues where it left off).
        elapsedBaseRef.current = data.elapsed_seconds ?? 0;
        elapsedAnchorRef.current = Date.now();
        setElapsedSecs(elapsedBaseRef.current);
        setQuestion(data.question);
        setQuestionNumber(data.question_number ?? 1);
        questionShownAtRef.current = Date.now();
        setPhase('exam');
      })
      .catch((error: unknown) => {
        if (isValidationError(error)) {
          // "already completed" — jump to results; the analysis query is the arbiter.
          clearPersistedSwitches(practiceIdRef.current);
          doneRef.current = true;
          setSubmissionType(3);
          setPhase('results');
          return;
        }
        setPhase('bootError');
      });
  }, []);

  useEffect(() => {
    boot();
    // boot exactly once on mount; retake re-runs it explicitly with the new id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Elapsed stopwatch — ticks UP while in the exam phase (no limit). Recomputes from the
  // wall-clock anchor each tick, so a paused interval (app backgrounded) self-corrects.
  useEffect(() => {
    if (phase !== 'exam') return;
    const tick = (): void =>
      setElapsedSecs(
        elapsedBaseRef.current + Math.floor((Date.now() - elapsedAnchorRef.current) / 1000),
      );
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [phase]);

  // ── answer chain: logResponse → getNextQuestion ──────────────────────────────
  const applyNext = useCallback((data: NextQuestionData): void => {
    if (data.test_complete || !data.question) {
      finishRef.current(3);
      return;
    }
    const next = data.question;
    setQuestion(next);
    setQuestionNumber((n) => data.question_number ?? n + 1);
    setTotalQuestions(data.total_questions);
    setNextFailed(false);
    questionShownAtRef.current = Date.now();
  }, []);

  const fetchNext = useCallback((): void => {
    practiceTestsApi
      .getNextQuestion(practiceIdRef.current)
      .then(applyNext)
      .catch((error: unknown) => {
        if (isValidationError(error)) {
          // "already completed" — nothing left to serve.
          finishRef.current(3);
          return;
        }
        // The answer is already saved server-side — only the fetch failed. Inline retry.
        setNextFailed(true);
      })
      .finally(() => {
        advancingRef.current = false;
        setBusy(false);
        hideLoader();
      });
  }, [applyNext]);

  const advance = useCallback(
    (selectedOptionId?: string | number): void => {
      const q = question;
      if (advancingRef.current || doneRef.current || !q) return;
      advancingRef.current = true;
      setBusy(true);
      showLoader('Submitting…');
      const timeSpent = Math.max(0, Math.round((Date.now() - questionShownAtRef.current) / 1000));
      practiceTestsApi
        .logResponse({
          practiceId: practiceIdRef.current,
          questionId: q.question_id,
          selectedOptionId,
          timeSpent,
        })
        .then(() => fetchNext())
        .catch((error: unknown) => {
          if (isValidationError(error)) {
            // "question already answered" (a lost response landed) or "already
            // completed" — either way the server knows best: ask it what's next.
            fetchNext();
            return;
          }
          // Offline: request() already alerted. Other: surface the server message.
          if (!isOfflineError(error)) {
            showAlert(errorMessage(error, 'Could not submit your answer. Please try again.'));
          }
          advancingRef.current = false;
          setBusy(false);
          hideLoader();
        });
    },
    [fetchNext, question],
  );

  const retryNext = useCallback((): void => {
    if (advancingRef.current || doneRef.current) return;
    advancingRef.current = true;
    setBusy(true);
    showLoader('Loading question…');
    fetchNext();
  }, [fetchNext]);

  // ── retake: fresh session on the same scope, flow restarts in place ──────────
  const retake = useCallback((): void => {
    if (startTest.isPending) return;
    showLoader('Starting test…');
    startTest
      .mutateAsync({ csm: params.csm, topics: params.topics })
      .then((data) => {
        doneRef.current = false;
        advancingRef.current = false;
        setQuestion(null);
        setQuestionNumber(1);
        setTotalQuestions(data.total_questions);
        setNextFailed(false);
        setBusy(false);
        setSubmissionType(null);
        setInitialTabSwitches(0);
        practiceIdRef.current = data.practice_id;
        setPracticeId(data.practice_id);
        boot();
      })
      .catch(() => undefined) // mutation errors already popup globally
      .finally(hideLoader);
  }, [boot, params.csm, params.topics, startTest]);

  return {
    phase,
    practiceId,
    question,
    questionNumber,
    totalQuestions,
    elapsedSecs,
    busy,
    nextFailed,
    submissionType,
    tabSwitchCount: proctor.tabSwitchCount,
    proctorWarningVisible,
    dismissProctorWarning: () => setProctorWarningVisible(false),
    boot,
    advance,
    retryNext,
    finishTest,
    retake,
  };
};
