// Adaptive (IRT) exam runner — imperative CURSOR over the 4 adaptive endpoints. The engine
// serves one question at a time (forward-only). `init` (getTest) is a cache-first useQuery so
// the Intro + Exam share it; the answer loop is imperative local state (like practice-tests'
// useTestRunner). On a slow/empty next-question the runner falls back to the local bank.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import { isOfflineError } from '@core/api';
import { datadog } from '@core/datadog';

import {
  adaptiveApi,
  type AdaptiveAnswer,
  type AdaptiveInit,
  type AdaptiveQ,
  type AdaptiveSubmitResult,
} from '../services/adaptiveApi';

export const adaptiveKeys = {
  all: ['adaptive'] as const,
  init: (testId: number) => [...adaptiveKeys.all, 'init', testId] as const,
};

/** Lightweight init query (getTest) — shared cache key so the Intro fetches the meta and the
 *  Exam reuses it (cache-first, no double fetch). The runner consumes this same query below. */
export const useAdaptiveInit = (testId: number): ReturnType<typeof useQuery<AdaptiveInit, Error>> =>
  useQuery<AdaptiveInit, Error>({
    queryKey: adaptiveKeys.init(testId),
    queryFn: () => adaptiveApi.getTest(testId),
    enabled: testId > 0,
    // getTest is a session open — a hard failure (attempts exceeded / not started / 409) must NOT be
    // retried. The global policy retries 'unknown'/transient errors twice → the Intro was hitting
    // adaptiveGetTest 3× on any error. `retry: false` = one call, error surfaces once (same as the
    // objective details hook). The Intro's `isError` handler shows the message + closes the page.
    retry: false,
    // The screen surfaces the API message itself (alert → close), so skip the GLOBAL error popup —
    // otherwise both fire ("something went wrong" + the screen's alert = two popups for one error).
    meta: { silent: true },
  });

/** Final-submission triggers (map to the API's test_submission_type + reason). */
export const AdaptiveSubmitReason = {
  timeout: { type: 1, reason: 'timeout' },
  back: { type: 2, reason: 'back_navigation' },
  manual: { type: 3, reason: 'user_submit' },
  tabSwitch: { type: 4, reason: 'tabSwitchLimitExceeded' },
  // Faculty ended / force-submitted / removed the student over realtime (type 5 = faculty, like
  // objective). The backend has already finalised the attempt — this is best-effort.
  faculty: { type: 5, reason: 'facultyEnded' },
  removed: { type: 5, reason: 'removedByFaculty' },
} as const;
export type AdaptiveSubmitReasonKey = keyof typeof AdaptiveSubmitReason;

const BLOOM = ['remember', 'understand', 'apply'];
/** Fallback picker (handoff §2): same topic → same bloom, then harder, then easier; exclude seen. */
const pickFallback = (
  bank: Record<string, AdaptiveQ[]>,
  current: AdaptiveQ,
  seen: Set<number>,
): AdaptiveQ | null => {
  const candidates = Object.values(bank)
    .flat()
    .filter((q) => !seen.has(q.id) && q.id !== current.id);
  if (!candidates.length) return null;
  const curBloom = BLOOM.indexOf(current.bloomsLevel);
  const bloomRank = (b: string): number => {
    const i = BLOOM.indexOf(b);
    if (i === curBloom) return 0;
    return i > curBloom ? i - curBloom : curBloom - i + 0.5; // harder preferred over equally-distant easier
  };
  return [...candidates].sort((a, b) => {
    const topic =
      (a.topicCode === current.topicCode ? 0 : 1) - (b.topicCode === current.topicCode ? 0 : 1);
    if (topic !== 0) return topic;
    return bloomRank(a.bloomsLevel) - bloomRank(b.bloomsLevel);
  })[0]!;
};

export interface AdaptiveRunner {
  init: ReturnType<typeof useQuery<AdaptiveInit, Error>>;
  current: AdaptiveQ | null;
  /** How many questions have been served so far (1-based while a question is showing). */
  count: number;
  noMore: boolean;
  advancing: boolean;
  submitting: boolean;
  /** Submit the current answer + fetch the next question (or fall back / end). */
  advance: (optionIds: number[]) => Promise<void>;
  /** Final submission. Even on network error it resolves (test is considered done). */
  finalSubmit: (
    optionIds: number[],
    trigger: AdaptiveSubmitReasonKey,
  ) => Promise<AdaptiveSubmitResult>;
  logTabSwitch: () => void;
}

export const useAdaptiveRunner = (testId: number): AdaptiveRunner => {
  const init = useAdaptiveInit(testId);

  const [current, setCurrent] = useState<AdaptiveQ | null>(null);
  const [count, setCount] = useState(0);
  const [noMore, setNoMore] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const seenRef = useRef<Set<number>>(new Set());
  const startedAtRef = useRef(Date.now());
  const doneRef = useRef(false);

  // Seed the first question once init resolves.
  useEffect(() => {
    if (init.data?.first && current == null && !noMore && seenRef.current.size === 0) {
      seenRef.current.add(init.data.first.id);
      setCurrent(init.data.first);
      setCount(1);
      startedAtRef.current = Date.now();
    }
  }, [init.data, current, noMore]);

  const answerOf = useCallback(
    (q: AdaptiveQ, optionIds: number[]): AdaptiveAnswer => ({
      questionId: q.id,
      fieldType: q.fieldType,
      sectionId: q.sectionId,
      sectionMarks: q.marks,
      optionIds,
      startedTimeMs: startedAtRef.current,
      totalTimetaken: Math.max(0, Math.round((Date.now() - startedAtRef.current) / 1000)),
      isAiPicker: q.isAiPicker,
    }),
    [],
  );

  const showNext = useCallback((q: AdaptiveQ): void => {
    seenRef.current.add(q.id);
    setCurrent(q);
    setCount((c) => c + 1);
    startedAtRef.current = Date.now();
  }, []);

  const advance = useCallback(
    async (optionIds: number[]): Promise<void> => {
      const q = current;
      if (!q || advancing || noMore) return;
      setAdvancing(true);
      try {
        const res = await adaptiveApi.submitQuestion(testId, answerOf(q, optionIds));
        if (res.noMore || !res.next) setNoMore(true);
        else showNext(res.next);
      } catch {
        // 4.5s timeout / error → local fallback bank; exhausted → end.
        const fb = pickFallback(init.data?.bank ?? {}, q, seenRef.current);
        if (fb) showNext(fb);
        else setNoMore(true);
      } finally {
        setAdvancing(false);
      }
    },
    [current, advancing, noMore, testId, answerOf, showNext, init.data],
  );

  const finalSubmit = useCallback(
    async (
      optionIds: number[],
      trigger: AdaptiveSubmitReasonKey,
    ): Promise<AdaptiveSubmitResult> => {
      if (doneRef.current) return { submissionId: '', submittedCount: 0 };
      doneRef.current = true;
      setSubmitting(true);
      const { type, reason } = AdaptiveSubmitReason[trigger];
      try {
        if (!current) return { submissionId: '', submittedCount: 0 };
        const result = await adaptiveApi.submitTestFinal(
          testId,
          answerOf(current, optionIds),
          type,
          reason,
        );
        // Datadog custom action — support/debug signal for adaptive exam submission.
        datadog.rum.addAction('assessment.submit_succeeded', { test_id: testId, adaptive: true });
        return result;
      } catch (e) {
        // Per the handoff: even on a network error the test is done — advance to results.
        if (!isOfflineError(e)) {
          datadog.rum.addAction('assessment.submit_failed', {
            test_id: testId,
            adaptive: true,
            reason: String(e),
          });
        }
        return { submissionId: '', submittedCount: 0 };
      } finally {
        setSubmitting(false);
      }
    },
    [current, testId, answerOf],
  );

  const logTabSwitch = useCallback((): void => {
    void adaptiveApi.logTabSwitch(testId).catch(() => {});
  }, [testId]);

  return {
    init,
    current,
    count,
    noMore,
    advancing,
    submitting,
    advance,
    finalSubmit,
    logTabSwitch,
  };
};
