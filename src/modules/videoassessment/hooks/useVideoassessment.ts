// Server state via TanStack Query (NEVER Redux). Query keys are colocated.
// With a real `testId` the hooks hit the Video Assessment v2 API and map the raw response
// to the Assessment view-model (services/adapters). Without one (e.g. the nav-drawer demo
// entry) they fall back to the design-only fake data — so the screens work either way while
// the record/upload/proctoring flow is still being built.
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { assessmentFromResults, assessmentFromTest } from '../services/adapters';
import { fetchAssessment, fetchResults } from '../services/videoassessmentApi';
import { videoassessmentRemote } from '../services/videoassessmentRemote';
import type { Assessment } from '../types';

export const videoassessmentKeys = {
  all: ['videoassessment'] as const,
  assessment: (testId?: number) =>
    [...videoassessmentKeys.all, 'assessment', testId ?? 'demo'] as const,
  results: (testId?: number) => [...videoassessmentKeys.all, 'results', testId ?? 'demo'] as const,
};

/** The assessment config + questions (drives the recording flow). */
export const useAssessment = (testId?: number): UseQueryResult<Assessment> =>
  useQuery({
    queryKey: videoassessmentKeys.assessment(testId),
    queryFn: () =>
      testId != null
        ? videoassessmentRemote.getTest(testId).then(assessmentFromTest)
        : fetchAssessment(),
  });

/** The graded results (drives the results list + per-question detail). */
export const useResults = (testId?: number): UseQueryResult<Assessment> =>
  useQuery({
    queryKey: videoassessmentKeys.results(testId),
    queryFn: () =>
      testId != null
        ? videoassessmentRemote.getResults(testId).then(assessmentFromResults)
        : fetchResults(),
  });
