// Server state for the post-session results screen (getLiveSurveyResult).
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { liveSurveyApi } from '../services/liveSurveyApi';
import type { SurveyResultData } from '../services/liveSurveyTypes';

export const liveSurveyKeys = {
  all: ['live-survey'] as const,
  result: (surveyId: number) => [...liveSurveyKeys.all, 'result', surveyId] as const,
};

export const useLiveSurveyResult = (surveyId: number): UseQueryResult<SurveyResultData> =>
  useQuery({
    queryKey: liveSurveyKeys.result(surveyId),
    queryFn: () => liveSurveyApi.getResult(surveyId),
    enabled: surveyId > 0,
    // Opened right after the faculty ends the session — always read the final counts.
    refetchOnMount: 'always',
  });
