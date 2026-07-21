// Server state for the Subjective Assessment flow via TanStack Query — same
// pattern as useCourseOverview. The fetch is a useQuery (mapped to the Exam view
// model via `select`); the rest are mutations. Fire-and-forget telemetry calls
// (seen, session, time-spent) opt out of the global error popup with
// meta:{ silent:true }; the user-facing submits surface errors normally.
import { useMutation, useQuery } from '@tanstack/react-query';

import { ApiError, isOfflineError } from '@core/api';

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
    meta: { silent: true },
  });

/** GET getStudentSubjectiveTestResults → mapped to SubjectiveResult (see mapApiToResult).
 *  Silent: a 204 (results not released) is shown via the screen's own alert, and other
 *  errors render inline <ErrorState> — so the global popup would be a duplicate. */
export const useSubjectiveResults = (testId: number) =>
  useQuery<SubjectiveEnvelope<ApiSubjectiveResultsData>, ApiError, SubjectiveResult>({
    queryKey: subjectiveKeys.results(testId),
    queryFn: () => subjectiveApi.getResults(testId),
    enabled: Boolean(testId),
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
    mutationFn: (vars: { questionnaireId: number; questionId: number; timetaken: number }) =>
      subjectiveApi.updateTimeSpent(vars.questionnaireId, vars.questionId, vars.timetaken),
    retry: (failureCount, error) =>
      failureCount < 1 &&
      !isOfflineError(error) &&
      !(error instanceof ApiError && error.kind === 'validation'),
    retryDelay: 700,
    meta: { silent: true },
  });

/** POST submitSubjectiveTestQuestion — per-Q submit (surfaces errors). */
export const useSubmitQuestion = () =>
  useMutation({
    mutationFn: (input: SubmitQuestionInput) => subjectiveApi.submitQuestion(input),
    // The first submit for a question can 500 while the backend warms the eval
    // session — retry once on a server error so the student doesn't have to tap
    // twice. 204/400 (validation) are NOT retried.
    retry: (failureCount, error) =>
      failureCount < 1 && error instanceof ApiError && error.kind === 'server',
    retryDelay: 700,
  });

/** POST uploadSubjectiveAnswerSheet — bulk single-file upload (surfaces errors). */
export const useUploadAnswerSheet = () =>
  useMutation({
    mutationFn: (input: UploadSheetInput) => subjectiveApi.uploadAnswerSheet(input),
    retry: (failureCount, error) =>
      failureCount < 1 && error instanceof ApiError && error.kind === 'server',
    retryDelay: 700,
  });

/** POST recordProctorAction — log a tab-switch / full-screen event; returns the
 *  cumulative counts so the screen can enforce the threshold. Silent. */
export const useRecordProctorAction = () =>
  useMutation<
    SubjectiveEnvelope<ProctorActionResult>,
    ApiError,
    { questionnaireId: number; action: ProctorAction; proctorEventId: number }
  >({
    mutationFn: (vars) =>
      subjectiveApi.recordProctorAction(vars.questionnaireId, vars.action, vars.proctorEventId),
    meta: { silent: true },
  });

/** POST submitSubjectiveTest — final submit. Silent: the screen handles 204
 *  (expired) → receipt and shows its own alert on genuine failures. */
export const useSubmitTest = () =>
  useMutation({
    mutationFn: (vars: { questionnaireId: number; submissionType: SubmissionTypeValue }) =>
      subjectiveApi.submitTest(vars.questionnaireId, vars.submissionType),
    meta: { silent: true },
  });
