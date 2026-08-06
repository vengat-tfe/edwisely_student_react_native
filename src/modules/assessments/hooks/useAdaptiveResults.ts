// Adaptive RESULTS queries — Endpoint 1 (main page) + Endpoint 2 (path review). Both are
// `silent` so the results screen renders its own empty/error state (no global popup).
import { useQuery } from '@tanstack/react-query';

import {
  adaptiveResultsApi,
  type AdaptiveResultsVM,
  type AdaptiveReviewQ,
} from '../services/adaptiveResultsApi';

export const adaptiveResultKeys = {
  results: (testId: number) => ['adaptive', 'results', testId] as const,
  review: (testId: number) => ['adaptive', 'review', testId] as const,
};

/** Endpoint 1 — ability model + per-tab aggregates. */
export const useAdaptiveResults = (testId: number) =>
  useQuery<AdaptiveResultsVM>({
    queryKey: adaptiveResultKeys.results(testId),
    queryFn: () => adaptiveResultsApi.getResults(testId),
    enabled: testId > 0,
    meta: { silent: true },
  });

/** Endpoint 2 — full question review (lazy: only when the Adaptive-Path tab is open). */
export const useAdaptiveReview = (testId: number, enabled: boolean) =>
  useQuery<AdaptiveReviewQ[]>({
    queryKey: adaptiveResultKeys.review(testId),
    queryFn: () => adaptiveResultsApi.getReviewQuestions(testId),
    enabled: enabled && testId > 0,
    meta: { silent: true },
  });
