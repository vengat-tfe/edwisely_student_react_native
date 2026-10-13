// Server state for the Subjective Assessment flow via TanStack Query — same
// pattern as useCourseOverview. The fetch is a useQuery (mapped to the Exam view
// model via `select`); the rest are mutations. Fire-and-forget telemetry calls
// (seen, session, time-spent) opt out of the global error popup with
// meta:{ silent:true }; the user-facing submits surface errors normally.
import { useMutation, useQuery } from '@tanstack/react-query';

import { ApiError, isOfflineError } from '@core/api';
import { datadog } from '@core/datadog';

import { mapApiToExam } from '../data/exam';
import { mapApiToResult } from '../data/results';
import {
  subjectiveApi,
  type SubmitQuestionInput,
  type UploadSheetInput,
} from '../services/subjectiveApi';
import type {
  ApiSubjectiveResultsData,
  ProctorAction,
  ProctorActionResult,
  SubjectiveEnvelope,
  SubjectiveResult,
  SubmissionTypeValue,
} from '../types';

export const subjectiveKeys = {
  all: ['subjective'] as const,
  activities: () => [...subjectiveKeys.all, 'activities'] as const,
  test: (id: number) => [...subjectiveKeys.all, 'test', id] as const,
  results: (id: number) => [...subjectiveKeys.all, 'results', id] as const,
};

/** GET getActivityWallDataByType → the student's subjective tests (activity wall). */
export const useSubjectiveActivities = () =>
  useQuery({
    queryKey: subjectiveKeys.activities(),
    queryFn: () => subjectiveApi.listActivities(),
  });

/** GET getSubjectiveTest → mapped to the Exam view model (see mapApiToExam).
 *  Pass enabled=false to skip the call (e.g. opening straight to results, which
 *  needs only getStudentSubjectiveTestResults). Silent: an in-body 204 means
 *  "attempt over / results generating" (the screen routes to results), and genuine
 *  errors are shown inline via <ErrorState>, so the global popup would be wrong. */
export const useSubjectiveTest = (questionnaireId: number, enabled = true) =>
  useQuery({
    queryKey: subjectiveKeys.test(questionnaireId),
    queryFn: () => subjectiveApi.getTest(questionnaireId),
    enabled: enabled && Boolean(questionnaireId),
    select: mapApiToExam,
    // Load FRESH on every open — never render a cached copy of the test. The flow seeds its state
    // (answers, uploads, the timer) from this response ONCE when it mounts, so a cached copy from
    // a previous visit would start the timer / answers from stale data (issue 15). gcTime 0 drops
    // the cache as soon as the screen closes; staleTime 0 refetches on every mount.
    staleTime: 0,
    gcTime: 0,
    meta: { silent: true },
  });

/** GET getStudentSubjectiveTestResults → mapped to SubjectiveResult (see mapApiToResult).
 *  Silent: a 204 (results not released) is shown via the screen's own alert, and other
 *  errors render inline <ErrorState> — so the global popup would be a duplicate. */
export const useSubjectiveResults = (testId: number, enabled = true) =>
  useQuery<SubjectiveEnvelope<ApiSubjectiveResultsData>, ApiError, SubjectiveResult>({
    queryKey: subjectiveKeys.results(testId),
    queryFn: () => subjectiveApi.getResults(testId),
    enabled: enabled && Boolean(testId),
    select: mapApiToResult,
    meta: { silent: true },
  });

/** POST updateSeenStatus — fire-and-forget. */
export const useUpdateSeen = () =>
  useMutation({
    mutationFn: (questionnaireId: number) => subjectiveApi.updateSeenStatus(questionnaireId),
    meta: { silent: true },
  });

/** POST trackStudentSession — once on entering the test. */
export const useTrackSession = () =>
  useMutation({
    mutationFn: (questionnaireId: number) => subjectiveApi.trackStudentSession(questionnaireId),
    meta: { silent: true },
  });

/** POST updateSubjectiveTimespent — per question. NOT just telemetry: the backend subtracts
 *  this from the duration, so it's what `remaining_seconds` is computed from. A lost push
 *  means the server thinks the student has more time left than they do — so retry ONCE, and
 *  anything that still fails is banked locally by useTimeSpentLedger. Offline (already aborted
 *  at the @core/api chokepoint) and 4xx validation would just fail again → don't retry those. */
export const useUpdateTimeSpent = () =>
  useMutation({
    // questionId omitted (undefined) for one_go → time accrues on the submission, not a question.
    mutationFn: (vars: { questionnaireId: number; questionId?: number; timetaken: number }) =>
      subjectiveApi.updateTimeSpent(vars.questionnaireId, vars.questionId, vars.timetaken),
    retry: (failureCount, error) =>
      failureCount < 1 &&
      !isOfflineError(error) &&
      !(error instanceof ApiError && error.kind === 'validation'),
    retryDelay: 700,
    meta: { silent: true },
  });

/** Retry TRANSIENT failures a couple of times before surfacing the error — covers a flaky
 *  mobile connection momentarily dropping a submit (the "trouble reaching the server" toast).
 *  Mirrors web: 3 attempts total, retrying ONLY network drops, timeouts, 408, 429 and 5xx. NOT
 *  offline (already aborted upstream — would just fail again) and NOT other 4xx — that's the
 *  server's considered answer (expired test, plagiarism conflict, roll-number mismatch, removed
 *  student), and repeating it only delays the message the student needs. Each retry re-runs the
 *  mutationFn → a brand-new request (no shared cancel token). */
const retryTransient = (failureCount: number, error: unknown): boolean =>
  failureCount < 2 &&
  error instanceof ApiError &&
  (error.kind === 'server' ||
    error.kind === 'network' ||
    error.kind === 'timeout' ||
    error.status === 408 ||
    error.status === 429);
// Back off between retries so the connection has a moment to recover: 1 s, then 3 s (web's policy).
const retryTransientDelay = (attempt: number): number => (attempt === 0 ? 1000 : 3000);

/** POST submitSubjectiveTestQuestion — per-Q submit. Silent: the SCREEN owns the failure UX
 *  (400 = similar-answer / conflict detection) so it can title the alert "Alert" and, crucially,
 *  KEEP the student on the conflicting question / BLOCK a manual submit — the global popup would
 *  fire after the fact and can't stop the submission. */
export const useSubmitQuestion = () =>
  useMutation({
    mutationFn: (input: SubmitQuestionInput) => subjectiveApi.submitQuestion(input),
    // The first submit can 500 while the backend warms the eval session, and mobile data can
    // blip — retry transient failures so the student doesn't hit "trouble reaching the server".
    // 204/400 (validation) are NOT retried.
    retry: retryTransient,
    retryDelay: retryTransientDelay,
    meta: { silent: true },
  });

/** POST uploadSubjectiveAnswerSheet — bulk single-file upload. Silent for the same reason as
 *  useSubmitQuestion: the screen shows the failure as an "Alert" and stops before finalizing. */
export const useUploadAnswerSheet = () =>
  useMutation({
    mutationFn: (input: UploadSheetInput) => subjectiveApi.uploadAnswerSheet(input),
    retry: retryTransient,
    retryDelay: retryTransientDelay,
    meta: { silent: true },
    // Datadog custom actions — support/debug signal for answer-sheet uploads. Fire-and-forget
    // (the seam swallows); the screen still owns its own failure Alert.
    onSuccess: (_d, input) =>
      datadog.rum.addAction('upload.succeeded', { questionnaire_id: input.questionnaireId }),
    onError: (e: unknown, input) => {
      if (isOfflineError(e)) return;
      datadog.rum.addAction('upload.failed', {
        questionnaire_id: input.questionnaireId,
        reason: e instanceof ApiError ? e.kind : String(e),
      });
    },
  });

/** POST recordProctorAction — log a tab-switch / full-screen event; returns the
 *  cumulative counts so the screen can enforce the threshold. Silent.
 *  `extraDetails` is the canonical token saying WHICH detection/reason this event was (the
 *  device-integrity family all shares the single `warningIssued` code). */
export const useRecordProctorAction = () =>
  useMutation<
    SubjectiveEnvelope<ProctorActionResult>,
    ApiError,
    {
      questionnaireId: number;
      action: ProctorAction;
      proctorEventId: number;
      extraDetails?: string;
    }
  >({
    mutationFn: (vars) =>
      subjectiveApi.recordProctorAction(
        vars.questionnaireId,
        vars.action,
        vars.proctorEventId,
        vars.extraDetails,
      ),
    meta: { silent: true },
  });

/** POST submitSubjectiveTest — final submit. Silent: the screen handles 204
 *  (expired) → receipt and shows its own alert on genuine failures. */
export const useSubmitTest = () =>
  useMutation({
    mutationFn: (vars: { questionnaireId: number; submissionType: SubmissionTypeValue }) =>
      subjectiveApi.submitTest(vars.questionnaireId, vars.submissionType),
    // Final submit is critical — retry transient network/timeout/5xx so a mobile blip doesn't
    // fail the whole submission with "trouble reaching the server".
    retry: retryTransient,
    retryDelay: retryTransientDelay,
    meta: { silent: true },
    // Datadog custom actions — support/debug signal for subjective exam submission outcomes.
    onSuccess: (_d, vars) =>
      datadog.rum.addAction('subjective.submit_succeeded', {
        questionnaire_id: vars.questionnaireId,
      }),
    onError: (e: unknown, vars) => {
      if (isOfflineError(e)) return;
      datadog.rum.addAction('subjective.submit_failed', {
        questionnaire_id: vars.questionnaireId,
        reason: e instanceof ApiError ? e.kind : String(e),
      });
    },
  });
