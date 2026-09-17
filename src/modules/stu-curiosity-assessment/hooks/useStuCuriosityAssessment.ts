// Server state via TanStack Query — reads are useQuery, writes are useMutation.
// Same shape as src/modules/sample/hooks/useSample.ts. Query keys are colocated.
import { useMutation, useQuery } from '@tanstack/react-query';

import type { ApiError } from '@core/api';

import { stuCuriosityAssessmentApi } from '../services/stuCuriosityAssessmentApi';
import type {
  CuriosityAttemptLive,
  CuriosityAttemptPreview,
  CuriosityGradedQuestion,
  CuriosityResults,
  CuriositySubmitReason,
  CuriositySubmitResult,
} from '../types';

export const stuCuriosityAssessmentKeys = {
  all: ['stuCuriosityAssessment'] as const,
  preview: (id: string) => [...stuCuriosityAssessmentKeys.all, 'preview', id] as const,
  live: (id: string) => [...stuCuriosityAssessmentKeys.all, 'live', id] as const,
  results: (id: string) => [...stuCuriosityAssessmentKeys.all, 'results', id] as const,
};

/** Real preview call behind the Intro screen (GET /getCuriosityAttempt?mode=preview).
 *  `assessmentId` is the real activity id the caller navigated in with (e.g.
 *  Activity Wall's `activity_id`). `silent` + `retry:false`: an invalid/expired
 *  id (403/404/409) is handled inline by the Intro screen instead of the global
 *  error popup — same pattern as the live/results calls. */
export const useCuriosityAttemptPreview = (assessmentId: string) =>
  useQuery<CuriosityAttemptPreview, ApiError>({
    queryKey: stuCuriosityAssessmentKeys.preview(assessmentId),
    queryFn: () => stuCuriosityAssessmentApi.getAttemptPreview(Number(assessmentId)),
    enabled: Boolean(assessmentId),
    retry: false,
    meta: { silent: true },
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
 *  `finish()`).
 *
 *  `silentKinds: ['forbidden']` — a 403 here means the faculty REMOVED this student
 *  mid-attempt. The screen handles that itself: it leaves the assessment and toasts the
 *  reason (same as the realtime `exam.student_removed` path), so the global popup would be a
 *  second, blunter copy of the same sentence ("Something went wrong. You are not assigned to
 *  this assessment."). Every OTHER failure still raises the popup, because a genuine
 *  network/server error must not swallow a submit. */
export const useSubmitCuriosity = () =>
  useMutation<CuriositySubmitResult, ApiError, { id: number; reason: CuriositySubmitReason }>({
    mutationFn: (input) => stuCuriosityAssessmentApi.submitCuriosity(input.id, input.reason),
    meta: { silentKinds: ['forbidden'] },
  });

/** Real call — GET /getCuriosityResults. `retry: false` + `silent`: a 409
 *  ("Results are available after you submit.") is shown as a toast and blocks
 *  the screen instead of the global popup — same pattern as the live call.
 *  Also used by the Submitted screen to poll-once for early results — same
 *  queryKey means a successful fetch there is already cached when the student
 *  lands on the Results screen right after. */
export const useCuriosityResults = (assessmentId: string) =>
  useQuery<CuriosityResults, ApiError>({
    queryKey: stuCuriosityAssessmentKeys.results(assessmentId),
    queryFn: () => stuCuriosityAssessmentApi.getResults(Number(assessmentId)),
    enabled: Boolean(assessmentId),
    retry: false,
    meta: { silent: true },
  });
