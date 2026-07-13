// Server state via TanStack Query (NEVER Redux). Query keys are colocated.
// Data is currently faked in services/ — swapping to a real API won't touch these.
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { fetchAssessment, fetchResults } from '../services/videoassessmentApi';
import type { Assessment } from '../types';

export const videoassessmentKeys = {
  all: ['videoassessment'] as const,
  assessment: () => [...videoassessmentKeys.all, 'assessment'] as const,
  results: () => [...videoassessmentKeys.all, 'results'] as const,
};

/** The assessment config + questions (drives the recording flow). */
export const useAssessment = (): UseQueryResult<Assessment> =>
  useQuery({ queryKey: videoassessmentKeys.assessment(), queryFn: fetchAssessment });

/** The graded results (drives the results list + per-question detail). */
export const useResults = (): UseQueryResult<Assessment> =>
  useQuery({ queryKey: videoassessmentKeys.results(), queryFn: fetchResults });
