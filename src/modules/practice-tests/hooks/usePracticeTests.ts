// Server state for the practice-tests module via TanStack Query. The exam loop
// itself (getNextQuestion/logResponse/endTest) is a stateful server CURSOR and is
// driven imperatively in useTestRunner — only idempotent reads live here.
//
// MODULE POLICY — no cached data anywhere: every read below sets staleTime 0 + gcTime 0,
// so nothing is ever retained or reused across mounts. Each screen also refetches its
// queries on focus and shows a loader/shimmer while fetching, so a view only ever renders
// freshly-fetched values — never the previously-shown ones.
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  type InfiniteData,
  type UseInfiniteQueryResult,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { ApiError } from '@core/api';

import { practiceTestsApi } from '../services/practiceTestsApi';
import type {
  CsmUnits,
  PracticeSubject,
  QuizAnalysis,
  QuizzesData,
  StartTestData,
  TestCountData,
  TopicObj,
  WeakTopic,
} from '../types';

export const practiceKeys = {
  all: ['practiceTests'] as const,
  courses: () => [...practiceKeys.all, 'courses'] as const,
  /** Prefix that matches every units(csmIds) query — for invalidating units without quizzes. */
  unitsRoot: () => [...practiceKeys.all, 'units'] as const,
  units: (csmIds: number[]) => [...practiceKeys.all, 'units', csmIds.join(',')] as const,
  quizzes: () => [...practiceKeys.all, 'quizzes'] as const,
  testCount: () => [...practiceKeys.all, 'testCount'] as const,
  analysis: (practiceId: number) => [...practiceKeys.all, 'analysis', practiceId] as const,
  weakTopics: (csm: number) => [...practiceKeys.all, 'weakTopics', csm] as const,
};

/** GET /getCourses — subject list (names join the csm-only payloads everywhere). */
export const useCourses = (): UseQueryResult<PracticeSubject[], Error> =>
  useQuery({
    queryKey: practiceKeys.courses(),
    queryFn: practiceTestsApi.getCourses,
    staleTime: 0,
    gcTime: 0,
  });

/** GET /getUnitsBasedOnCsmIds — units+topics for the picker screens. */
export const useUnits = (csmIds: number[], enabled = true): UseQueryResult<CsmUnits[], Error> =>
  useQuery({
    queryKey: practiceKeys.units(csmIds),
    queryFn: () => practiceTestsApi.getUnitsBasedOnCsmIds(csmIds),
    enabled: enabled && csmIds.length > 0,
    staleTime: 0,
    gcTime: 0,
  });

/** Page size for the getQuizzes feed (matches the API's default `limit`). */
export const QUIZZES_PAGE_SIZE = 20;

/** GET /adaptive/getQuizzes — infinite paged history. `getNextPageParam` stops when the
 *  accumulated rows reach `total_count` (or a short/empty page), so it works whether the
 *  backend truly paginates OR returns everything in page 1. The feed flattens the pages
 *  and filters them client-side; it fetches the next page on scroll. */
export const useQuizzes = (): UseInfiniteQueryResult<InfiniteData<QuizzesData>, Error> =>
  useInfiniteQuery({
    queryKey: practiceKeys.quizzes(),
    queryFn: ({ pageParam }) => practiceTestsApi.getQuizzes(pageParam, QUIZZES_PAGE_SIZE),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => {
      const loaded = allPages.reduce((n, p) => n + p.quizzes.length, 0);
      const more = lastPage.quizzes.length > 0 && loaded < lastPage.total_count;
      return more ? allPages.length + 1 : undefined;
    },
    staleTime: 0,
    gcTime: 0,
  });

/** GET /adaptive/getTestCount — per-subject taken counts. */
export const useTestCount = (): UseQueryResult<TestCountData, Error> =>
  useQuery({
    queryKey: practiceKeys.testCount(),
    queryFn: practiceTestsApi.getTestCount,
    staleTime: 0,
    gcTime: 0,
  });

/** GET /adaptive/getQuizAnalysis — the 5 results tabs. silent: the results phase renders
 *  its own ErrorState. (Immutable per practice_id, but per module policy it is not cached
 *  — a fresh session/retake always refetches.) */
export const useQuizAnalysis = (
  practiceId: number,
  enabled: boolean,
): UseQueryResult<QuizAnalysis, Error> =>
  useQuery({
    queryKey: practiceKeys.analysis(practiceId),
    queryFn: () => practiceTestsApi.getQuizAnalysis(practiceId),
    enabled,
    staleTime: 0,
    gcTime: 0,
    meta: { silent: true },
  });

/** GET /getWeakTopics?csm= — catch-up hint under the Topics tab. Silent: a purely
 *  decorative recommendation must never popup-fail the results screen. */
export const useWeakTopics = (csm: number, enabled: boolean): UseQueryResult<WeakTopic[], Error> =>
  useQuery({
    queryKey: practiceKeys.weakTopics(csm),
    queryFn: () => practiceTestsApi.getWeakTopics(csm),
    enabled,
    staleTime: 0,
    gcTime: 0,
    meta: { silent: true },
  });

/** POST /adaptive/startTest — shared by the topic-picker confirm and the results Retake.
 *  No cache invalidation here on purpose: the feed and counts refetch when their screen next
 *  gains focus, so getQuizzes is only ever called from the landing screen (never in the
 *  background from the picker/runner). Callers wrap it in the global loader. */
export const useStartTest = (): UseMutationResult<
  StartTestData,
  Error,
  { csm: number; topics: TopicObj[] }
> =>
  useMutation({
    mutationFn: ({ csm, topics }) => practiceTestsApi.startTest(csm, topics),
  });

/** User-facing message for an imperative ApiError (server copy when present). */
export const errorMessage = (error: unknown, fallback: string): string => {
  if (error instanceof ApiError && typeof error.details === 'string' && error.details.trim()) {
    return error.details;
  }
  return fallback;
};

/** True for in-body 400/422 ("not found / already completed / already answered"). */
export const isValidationError = (error: unknown): boolean =>
  error instanceof ApiError && error.kind === 'validation';
