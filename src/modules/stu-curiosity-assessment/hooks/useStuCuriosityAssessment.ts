// Server state via TanStack Query — reads are useQuery, writes are useMutation.
// Same shape as src/modules/sample/hooks/useSample.ts. Query keys are colocated.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ApiError } from '@core/api';

import { stuCuriosityAssessmentApi } from '../services/stuCuriosityAssessmentApi';
import type {
  CuriosityAttemptLive,
  CuriosityGradedQuestion,
  CuriosityResults,
  CuriositySubmitReason,
  CuriositySubmitResult,
} from '../types';

export const stuCuriosityAssessmentKeys = {
  all: ['stuCuriosityAssessment'] as const,
  inbox: () => [...stuCuriosityAssessmentKeys.all, 'inbox'] as const,
  preview: () => [...stuCuriosityAssessmentKeys.all, 'preview'] as const,
  live: (id: string) => [...stuCuriosityAssessmentKeys.all, 'live', id] as const,
  results: () => [...stuCuriosityAssessmentKeys.all, 'results'] as const,
};

/** Real preview call behind the Intro screen (GET /getCuriosityAttempt?mode=preview). */
export const useCuriosityAttemptPreview = () =>
  useQuery({
    queryKey: stuCuriosityAssessmentKeys.preview(),
    queryFn: stuCuriosityAssessmentApi.getAttemptPreview,
  });

/** Real live call behind the Assessment screen (GET /getCuriosityAttempt?mode=live) —
 *  anchors the timer and flips the assessment to writing. `gcTime: 0` + `retry: false`:
 *  this "enter the attempt" call must never render a stale cached attempt (e.g. a
 *  reopened, already-submitted assessment would otherwise flash the old reading/
 *  timer before the fresh 409 arrives) — every mount re-fetches from empty and fails
 *  fast. `silent`: 403/409 (already submitted / closed / not open / reading not
 *  ready) are shown as a toast and block the screen instead of the global popup. */
export const useCuriosityAttemptLive = (assessmentId: string) =>
  useQuery<CuriosityAttemptLive, ApiError>({
    queryKey: stuCuriosityAssessmentKeys.live(assessmentId),
    queryFn: () => stuCuriosityAssessmentApi.getAttemptLive(Number(assessmentId)),
    enabled: Boolean(assessmentId),
    gcTime: 0,
    retry: false,
    meta: { silent: true },
  });

export const useCuriosityInbox = () =>
  useQuery({
    queryKey: stuCuriosityAssessmentKeys.inbox(),
    queryFn: stuCuriosityAssessmentApi.listInbox,
  });

/** Real call — POST /gradeCuriosityQuestion. `silent`: 422/409/503 are handled
 *  and shown inline by the Assessment screen (see FRONTEND_HANDOFF_FINAL.md §2.2),
 *  so the global error popup would be a duplicate. */
export const useGradeQuestion = () =>
  useMutation<CuriosityGradedQuestion, ApiError, { id: number; question: string }>({
    mutationFn: (input) => stuCuriosityAssessmentApi.gradeQuestion(input.id, input.question),
    meta: { silent: true },
  });

/** Real call — POST /submitCuriosity. Ends the attempt (Submit assessment button
 *  AND End → "Yes, submit" both funnel through the Assessment screen's shared
 *  `finish()`); invalidates the inbox so its "results ready" tile appears. */
export const useSubmitCuriosity = () => {
  const queryClient = useQueryClient();
  return useMutation<
    CuriositySubmitResult,
    ApiError,
    { id: number; reason: CuriositySubmitReason }
  >({
    mutationFn: (input) => stuCuriosityAssessmentApi.submitCuriosity(input.id, input.reason),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: stuCuriosityAssessmentKeys.inbox() });
    },
  });
};

/** Real call — GET /getCuriosityResults. `retry: false` + `silent`: a 409
 *  ("Results are available after you submit.") is shown as a toast and blocks
 *  the screen instead of the global popup — same pattern as the live call. */
export const useCuriosityResults = () =>
  useQuery<CuriosityResults, ApiError>({
    queryKey: stuCuriosityAssessmentKeys.results(),
    queryFn: stuCuriosityAssessmentApi.getResults,
    retry: false,
    meta: { silent: true },
  });
