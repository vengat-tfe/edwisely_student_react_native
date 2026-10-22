// Server state via TanStack Query — reads are useQuery, writes are useMutation.
// Same shape as src/modules/sample/hooks/useSample.ts. Query keys are colocated.
import { useMutation, useQuery } from '@tanstack/react-query';

import type { ApiError } from '@core/api';

import {
  attemptTokenStore,
  stuCuriosityAssessmentApi,
} from '../services/stuCuriosityAssessmentApi';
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
  live: (id: string, force: boolean, resume: boolean) =>
    [
      ...stuCuriosityAssessmentKeys.all,
      'live',
      id,
      force ? 'force' : 'enter',
      resume ? 'resume' : 'fresh',
    ] as const,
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

/** ENTERS the attempt behind the Assessment screen (GET /getCuriosityAttempt?mode=live WITH
 *  `device` — claims the one-device lease, anchors the timer, flips to writing). The stored
 *  `attempt_token` is sent so a restart on the SAME device re-enters silently; the fresh token in
 *  the response is stored for every later read/write. `force` = the student confirmed "Continue
 *  here" on the ATTEMPT_IN_PROGRESS_ELSEWHERE prompt — it's part of the key, so flipping it runs
 *  exactly one forced entry. Refreshes must NOT refetch this query (that would be a re-entry):
 *  they go through `readAttemptLive` and write the result into this key with setQueryData.
 *  `gcTime: 0` + `retry: false`: never render a stale cached attempt; fail fast. `silent`: every
 *  403/409 is handled by the screen (removal / lease prompt / closed), not the global popup. */
export const useCuriosityAttemptLive = (
  assessmentId: string,
  userId: number | undefined,
  force: boolean,
  resume: boolean,
) =>
  useQuery<CuriosityAttemptLive, ApiError>({
    queryKey: stuCuriosityAssessmentKeys.live(assessmentId, force, resume),
    queryFn: async () => {
      const id = Number(assessmentId);
      const stored = userId != null ? attemptTokenStore.get(userId, id) : undefined;
      const attempt = await stuCuriosityAssessmentApi.enterAttemptLive(id, stored, force, resume);
      if (userId != null && attempt.attempt_token) {
        attemptTokenStore.set(userId, id, attempt.attempt_token);
      }
      return attempt;
    },
    enabled: Boolean(assessmentId) && userId != null,
    gcTime: 0,
    retry: false,
    meta: { silent: true },
  });

/** Real call — POST /gradeCuriosityQuestion. `silent`: 422/409/503 are handled
 *  and shown inline by the Assessment screen (see FRONTEND_HANDOFF_FINAL.md §2.2),
 *  so the global error popup would be a duplicate. */
export const useGradeQuestion = () =>
  useMutation<
    CuriosityGradedQuestion,
    ApiError,
    { id: number; question: string; attemptToken?: string }
  >({
    mutationFn: (input) =>
      stuCuriosityAssessmentApi.gradeQuestion(input.id, input.question, input.attemptToken),
    meta: { silent: true },
  });

/** Real call — POST /submitCuriosity. Ends the attempt (Submit assessment button
 *  AND End → "Yes, submit" both funnel through the Assessment screen's shared
 *  `finish()`), carrying the lease `attempt_token`. */
export const useSubmitCuriosity = () =>
  useMutation<
    CuriositySubmitResult,
    ApiError,
    { id: number; reason: CuriositySubmitReason; attemptToken?: string }
  >({
    mutationFn: (input) =>
      stuCuriosityAssessmentApi.submitCuriosity(input.id, input.reason, input.attemptToken),
    // Fully silent: the screen owns every outcome. 403 (removed) and the lease 409
    // (ATTEMPT_TAKEN_OVER) tear the attempt down with their own message; any OTHER failure is
    // shown by the screen via showAlert (a 409 is kind 'unknown', so `silentKinds` can't
    // separate the lease 409 from a genuine one).
    meta: { silent: true },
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
