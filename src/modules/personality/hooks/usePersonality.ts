// Server state for the Personality flow (cache-first, all `silent` so the screen renders its
// own loading/empty/error). Scoring is server-side: submit answers → poll the async report.
import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';

import { ApiError } from '@core/api';
import { ensureOnline, showToast } from '@core/utils';
import { selectAuthProfile } from '@modules/auth';

import {
  personalityApi,
  type PersonalityQuestions,
  type PersonalityReport,
} from '../services/personalityApi';

export const personalityKeys = {
  all: ['personality'] as const,
  questions: () => [...personalityKeys.all, 'questions'] as const,
  report: (semId: number) => [...personalityKeys.all, 'report', semId] as const,
};

/** Current semester id from the login profile (getProfile ran at login). */
export const useCurrentSemester = (): number => useSelector(selectAuthProfile)?.semester ?? 0;

/** Ep 1 — all questions (to_be_done / done). */
export const useQuestions = () =>
  useQuery<PersonalityQuestions>({
    queryKey: personalityKeys.questions(),
    queryFn: personalityApi.getQuestions,
    meta: { silent: true },
  });

/** Ep 2 — submit ONE answer immediately, optimistically moving it to `done`. Guarded with
 *  ensureOnline because it's a write-over-GET (the offline chokepoint treats a GET as a silent
 *  read, so without this a mid-quiz answer would drop with no feedback). */
export const useSubmitAnswer = () => {
  const qc = useQueryClient();
  return useMutation<void, ApiError, { questionId: number; optionId: number }>({
    mutationFn: ({ questionId, optionId }) => {
      if (!ensureOnline()) return Promise.reject(new Error('offline'));
      return personalityApi.submitAnswer(questionId, optionId);
    },
    // PER-012 — a transient network/5xx blip on this write-over-GET dropped the answer with a scary
    // "couldn't save" toast. Retry a couple of times before surfacing the error. Offline never
    // retries (the chokepoint already alerted and mutationFn rejects with 'offline').
    retry: (count, err) => (err as { message?: string })?.message !== 'offline' && count < 2,
    retryDelay: (count) => 400 * (count + 1),
    onSuccess: (_data, { questionId, optionId }) => {
      // Move the question to `done` (or update its option) in the cached questions.
      qc.setQueryData<PersonalityQuestions>(
        personalityKeys.questions(),
        (prev: PersonalityQuestions | undefined) => {
          if (!prev) return prev;
          const fromToBe = prev.toBeDone.find((q) => q.id === questionId);
          const already = prev.done.find((q) => q.id === questionId);
          const toBeDone = prev.toBeDone.filter((q) => q.id !== questionId);
          const done = already
            ? prev.done.map((q) => (q.id === questionId ? { ...q, optionId } : q))
            : [...prev.done, { id: questionId, name: fromToBe?.name ?? '', optionId }];
          return { ...prev, toBeDone, done };
        },
      );
    },
    onError: (err) => {
      if (err.message !== 'offline') showToast("Couldn't save that answer — try again.");
    },
    meta: { silent: true },
  });
};

const isNotFound = (err: unknown): boolean => err instanceof ApiError && err.status === 404;

/** Ep 3 — one semester's report. `poll` drives the async-generation wait: after the last
 *  answer, poll every 3s until all-5 scores are non-zero (the screen caps the total time). */
export const useReport = (semId: number, poll = false) => {
  const myId = useSelector(selectAuthProfile)?.user_id ?? 0;
  return useQuery<PersonalityReport>({
    queryKey: personalityKeys.report(semId),
    queryFn: () => personalityApi.getReport(semId, myId),
    enabled: semId > 0,
    meta: { silent: true },
    // Keep trying while generating (a missing report 404s early on); the screen bounds it.
    retry: (count, err) => poll && !isNotFound(err) && count < 1,
    refetchInterval: (query) => (poll && !query.state.data?.generated ? 3000 : false),
  });
};

/** Multi-semester history: reports for sem 1..current, keeping only generated ones. */
export const useReportHistory = (currentSem: number) => {
  const myId = useSelector(selectAuthProfile)?.user_id ?? 0;
  const semIds = useMemo(
    () => Array.from({ length: Math.max(0, currentSem) }, (_, i) => i + 1),
    [currentSem],
  );
  const results = useQueries({
    queries: semIds.map((sem) => ({
      queryKey: personalityKeys.report(sem),
      queryFn: () => personalityApi.getReport(sem, myId),
      enabled: currentSem > 0,
      // A semester with no report simply 404s — don't retry, just skip it.
      retry: (count: number, err: unknown) => !isNotFound(err) && count < 1,
      meta: { silent: true },
    })),
  });
  return useMemo(() => {
    const entries = results
      .map((r, i) => ({ sem: semIds[i]!, report: r.data }))
      .filter((e): e is { sem: number; report: PersonalityReport } => !!e.report?.generated);
    return { entries, isLoading: results.some((r) => r.isLoading) };
  }, [results, semIds]);
};
