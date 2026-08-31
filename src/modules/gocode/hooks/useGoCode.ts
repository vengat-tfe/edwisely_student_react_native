// All server state via TanStack Query. The submit mutation caches its one-shot
// judge result in the slice and (for a graded submit) invalidates everything that
// server-side progress touches. FAKE wizard/solution hooks share the same shape.
// Each useQuery passes an explicit data generic so the result type is concrete.
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';

import { isOfflineError, normalizeError } from '@core/api';
import { env } from '@core/config/env';
import { t } from '@core/i18n';
import { showAlert } from '@core/utils';
import { useAppDispatch } from '@store/hooks';

import { gocodeApi } from '../services/gocodeApi';
import { runCodeAndAwaitResult } from '../services/judge0Execution';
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

/**
 * ⚠️ DEPLOY GATE — judge0 execution is STAGING-ONLY until the Flask blueprint ships to prod.
 *
 * `POST /goCode/judge0/submitCode` lives on the Flask `production` branch, which serves the
 * STAGING environment; it is NOT on `master_production` (= real prod), where GoCode still runs
 * on the Sphere Engine lambda — see GOCODE_JUDGE0_HANDOFF.md §0 "Deploy-ordering risk" and §7.
 * Sending a production build down the judge0 path before then would 404 every Run and Submit.
 *
 * When the blueprint lands on `master_production`, delete this constant and call
 * `runCodeAndAwaitResult` unconditionally — the Sphere Engine path is the rollback.
 */
const JUDGE0_EXECUTION = env.appEnv !== 'production';

/** Run (type 1) caches result only; Submit (type 2) records progress everywhere. */
export const useSubmitQuestion = (categoryLevelId: number, questionId: number) => {
  const queryClient = useQueryClient();
  const dispatch = useAppDispatch();
  // GC_022 — detect an app suspension DURING the request. On a real iPhone, backgrounding
  // the app mid-submit lets iOS tear down the socket, so the request fails as a no-response
  // timeout/network error even though the POST may already have reached the server (the
  // submission is often logged anyway). `suspendedMidRequest` flags exactly that window so
  // we can reconcile instead of showing a misleading "server unreachable" alert.
  const inFlight = useRef(false);
  const suspendedMidRequest = useRef(false);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (inFlight.current && (s === 'background' || s === 'inactive')) {
        suspendedMidRequest.current = true;
      }
    });
    return () => sub.remove();
  }, []);
  return useMutation({
    mutationFn: (body: SubmitGoCodeBody) =>
      JUDGE0_EXECUTION ? runCodeAndAwaitResult(body) : gocodeApi.submitQuestion(body),
    // GC_022 — own the message for no-response failures (timeout/network) so an app
    // suspension can be told apart from a real outage. Other kinds (server 5xx, validation)
    // are NOT silenced and still flow through the global error popup.
    meta: { silentKinds: ['timeout', 'network'] },
    onMutate: () => {
      inFlight.current = true;
      suspendedMidRequest.current = false;
    },
    onSuccess: (result, body) => {
      if (body.submission_type === SUBMISSION_TYPE.Run) {
        dispatch(setRunResult({ questionId, result: result as RunResult }));
        // GC_050 — a Run is RECORDED server-side too (getQuestionSubmissionHistory returns it
        // as submission_type 1), and the Submissions panel lists it — so the history has to be
        // refetched or the panel keeps showing whatever it held when the screen mounted, and a
        // run the student just made appears to have vanished.
        //
        // ONLY the history: a run doesn't grade anything, so solved counts, question details,
        // the dashboard, recent activity and the leaderboard are all unchanged — invalidating
        // those on every run would refetch half the module for nothing.
        void queryClient.invalidateQueries({
          queryKey: gocodeKeys.history(categoryLevelId, questionId),
        });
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
    onError: (error) => {
      // Offline is already alerted by the api request layer — don't double-message.
      if (isOfflineError(error)) return;
      const kind = normalizeError(error).kind;
      // Only no-response failures are ours to explain; the rest went to the global popup.
      if (kind !== 'timeout' && kind !== 'network') return;
      if (suspendedMidRequest.current) {
        // Interrupted by backgrounding: reconcile silently (the submit may have landed),
        // then say so plainly instead of blaming the server.
        void queryClient.invalidateQueries({
          queryKey: gocodeKeys.history(categoryLevelId, questionId),
        });
        void queryClient.invalidateQueries({
          queryKey: gocodeKeys.details(categoryLevelId, questionId),
        });
        void queryClient.invalidateQueries({ queryKey: gocodeKeys.recent() });
        showAlert(
          "Your last action didn't finish because the app was minimized. We've refreshed your submissions — check them there, or try again.",
        );
      } else {
        // A genuine no-response failure — show the same message the global popup would.
        showAlert(t('errors.serverUnreachable'));
      }
    },
    onSettled: () => {
      inFlight.current = false;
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
