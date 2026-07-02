// All server state via TanStack Query. The submit mutation caches its one-shot
// judge result in the slice and (for a graded submit) invalidates everything that
// server-side progress touches. FAKE wizard/solution hooks share the same shape.
// Each useQuery passes an explicit data generic so the result type is concrete.
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';

import { useAppDispatch } from '@store/hooks';

import { gocodeApi } from '../services/gocodeApi';
import { fakeGoCode } from '../services/fakeData';
import { setRunResult, setSubmitResult } from '../store/slice';
import { SUBMISSION_TYPE } from '../constants';
import type {
  GoCodeCategoryQuestions,
  GoCodeCategoryType,
  GoCodeDashboard,
  GoCodeQuestionDetails,
  GoCodeReferenceSolution,
  LeaderboardData,
  RecentActivitiesData,
  RunResult,
  SubmissionHistoryItem,
  SubmitGoCodeBody,
  SubmitResult,
  WizardGoal,
  WizardTopic,
} from '../types';

export const gocodeKeys = {
  all: ['gocode'] as const,
  dashboard: () => [...gocodeKeys.all, 'dashboard'] as const,
  categories: () => [...gocodeKeys.all, 'categories'] as const,
  questions: (clid: number) => [...gocodeKeys.all, 'questions', clid] as const,
  details: (clid: number, qid: number) => [...gocodeKeys.all, 'details', clid, qid] as const,
  history: (clid: number, qid: number) => [...gocodeKeys.all, 'history', clid, qid] as const,
  recent: () => [...gocodeKeys.all, 'recent'] as const,
  leaderboard: () => [...gocodeKeys.all, 'leaderboard'] as const,
  wizardGoals: () => [...gocodeKeys.all, 'wizard', 'goals'] as const,
  wizardTopics: () => [...gocodeKeys.all, 'wizard', 'topics'] as const,
  solution: (clid: number, qid: number) => [...gocodeKeys.all, 'solution', clid, qid] as const,
};

export const useDashboard = (): UseQueryResult<GoCodeDashboard, Error> =>
  useQuery({ queryKey: gocodeKeys.dashboard(), queryFn: gocodeApi.getDashboard });

export const useCategories = (): UseQueryResult<GoCodeCategoryType[], Error> =>
  useQuery({ queryKey: gocodeKeys.categories(), queryFn: gocodeApi.getCategories });

export const useCategoryQuestions = (
  categoryLevelId: number,
): UseQueryResult<GoCodeCategoryQuestions, Error> =>
  useQuery({
    queryKey: gocodeKeys.questions(categoryLevelId),
    queryFn: () => gocodeApi.getCategoryQuestions(categoryLevelId),
    enabled: Number.isFinite(categoryLevelId) && categoryLevelId > 0,
  });

export const useQuestionDetails = (
  categoryLevelId: number,
  questionId: number,
): UseQueryResult<GoCodeQuestionDetails, Error> =>
  useQuery({
    queryKey: gocodeKeys.details(categoryLevelId, questionId),
    queryFn: () => gocodeApi.getQuestionDetails(categoryLevelId, questionId),
    enabled: Boolean(categoryLevelId) && Boolean(questionId),
  });

export const useSubmissionHistory = (
  categoryLevelId: number,
  questionId: number,
): UseQueryResult<SubmissionHistoryItem[], Error> =>
  useQuery({
    queryKey: gocodeKeys.history(categoryLevelId, questionId),
    queryFn: () => gocodeApi.getQuestionSubmissionHistory(categoryLevelId, questionId),
    enabled: Boolean(categoryLevelId) && Boolean(questionId),
  });

export const useRecentActivities = (): UseQueryResult<RecentActivitiesData, Error> =>
  useQuery({ queryKey: gocodeKeys.recent(), queryFn: gocodeApi.getRecentActivities });

export const useOverallLeaderboard = (): UseQueryResult<LeaderboardData, Error> =>
  useQuery({ queryKey: gocodeKeys.leaderboard(), queryFn: gocodeApi.getOverallLeaderboard });

/** Run (type 1) caches result only; Submit (type 2) records progress everywhere. */
export const useSubmitQuestion = (categoryLevelId: number, questionId: number) => {
  const queryClient = useQueryClient();
  const dispatch = useAppDispatch();
  return useMutation({
    mutationFn: (body: SubmitGoCodeBody) => gocodeApi.submitQuestion(body),
    onSuccess: (result, body) => {
      if (body.submission_type === SUBMISSION_TYPE.Run) {
        dispatch(setRunResult({ questionId, result: result as RunResult }));
        return;
      }
      dispatch(setSubmitResult({ questionId, result: result as SubmitResult }));
      void queryClient.invalidateQueries({
        queryKey: gocodeKeys.history(categoryLevelId, questionId),
      });
      void queryClient.invalidateQueries({
        queryKey: gocodeKeys.details(categoryLevelId, questionId),
      });
      void queryClient.invalidateQueries({ queryKey: gocodeKeys.questions(categoryLevelId) });
      void queryClient.invalidateQueries({ queryKey: gocodeKeys.categories() });
      void queryClient.invalidateQueries({ queryKey: gocodeKeys.dashboard() });
      void queryClient.invalidateQueries({ queryKey: gocodeKeys.recent() });
      void queryClient.invalidateQueries({ queryKey: gocodeKeys.leaderboard() });
    },
  });
};

// ── FAKE (no API) ───────────────────────────────────────────────────
export const useWizardGoals = (): UseQueryResult<WizardGoal[], Error> =>
  useQuery({ queryKey: gocodeKeys.wizardGoals(), queryFn: fakeGoCode.getWizardGoals });

export const useWizardTopics = (): UseQueryResult<WizardTopic[], Error> =>
  useQuery({ queryKey: gocodeKeys.wizardTopics(), queryFn: fakeGoCode.getWizardTopics });

export const useReferenceSolution = (
  categoryLevelId: number,
  questionId: number,
): UseQueryResult<GoCodeReferenceSolution, Error> =>
  useQuery({
    queryKey: gocodeKeys.solution(categoryLevelId, questionId),
    queryFn: () => gocodeApi.getReferenceSolution(categoryLevelId, questionId),
    enabled: Boolean(categoryLevelId && questionId),
  });
