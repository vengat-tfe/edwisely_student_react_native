// Real Video Assessment v2 API (student side). Lives on its own Lambda, so we bind a
// scoped client with apiFor(); token injection + the in-body status-200 chokepoint come
// from @core/api for free. Raw responses are mapped to the prototype view-model in
// ./adapters.ts — screens keep consuming Assessment/Question unchanged.
//
// ⚠️ Field-name gotcha (per the handoff): the id field is named differently per route —
// `test_id` for GET/read routes, `questionnaire_id` for the submit/proctor routes. Sent
// exactly as the doc's table requires.
import { apiFor } from '@core/api';
import { env } from '@core/config/env';

import type {
  ApiEnvelope,
  FacialFeaturesResult,
  FileRef,
  GetTestResponse,
  InitiateUploadResult,
  MultipartResult,
  QuestionSubmissionResult,
  StudentAssessmentResults,
  TestSubmissionResult,
  VideoAiEval,
} from '../apiTypes';

const BASE_URL = `https://hlqs52vekd.execute-api.ap-south-1.amazonaws.com/${env.environment.appEnvironment}`;
const vc = apiFor(BASE_URL);

const unwrap = <T>(envelope: ApiEnvelope<T>): T => envelope.data;

export const videoassessmentRemote = {
  // ── §1 landing + system check ──────────────────────────────────────────
  /** GET /videoAssess/getTest?test_id= — landing tiles + question list + proctoring.
   *  FLAT response (fields at the top level, NOT under `data`) — no unwrap. */
  getTest: (testId: number): Promise<GetTestResponse> =>
    vc.get<GetTestResponse>('/videoAssess/getTest', { params: { test_id: testId } }),

  /** GET /videoAssess/getRegistrationDetails?test_id= — registration status. */
  getRegistrationDetails: (testId: number): Promise<unknown> =>
    vc.get('/videoAssess/getRegistrationDetails', { params: { test_id: testId } }),

  // ── §5 results (released tests only; 403 until results_release_time) ─────
  /** GET /videoAssess/getStudentAssessmentResults?test_id= — overview + per-question. */
  getResults: (testId: number): Promise<StudentAssessmentResults> =>
    vc
      .get<ApiEnvelope<StudentAssessmentResults>>('/videoAssess/getStudentAssessmentResults', {
        params: { test_id: testId },
      })
      .then(unwrap),

  /** GET /videoAssess/getStudentVideoAiEval?test_id=&question_id= — per-question AI blob.
   *  Pilot-gated: `status: 'not_generated'` → hide the AI-insights tab. */
  getVideoAiEval: (testId: number, questionId: number): Promise<VideoAiEval> =>
    vc
      .get<ApiEnvelope<VideoAiEval>>('/videoAssess/getStudentVideoAiEval', {
        params: { test_id: testId, question_id: questionId },
      })
      .then(unwrap),

  // ── §1 system-check face enrollment (multipart) ────────────────────────
  /** POST /videoAssess/uploadFacialFeaturesV2 (multipart) — in-app face enroll (pending→verified).
   *  All three fields required; `facial_features` + `captured_image` MUST be file parts. */
  uploadFacialFeatures: (
    testId: number,
    facialFeatures: FileRef,
    capturedImage: FileRef,
  ): Promise<MultipartResult> => {
    const fd = new FormData();
    fd.append('test_id', String(testId));
    fd.append('facial_features', facialFeatures as unknown as Blob);
    fd.append('captured_image', capturedImage as unknown as Blob);
    return vc.post<MultipartResult>('/videoAssess/uploadFacialFeaturesV2', fd);
  },

  /** GET /videoAssess/getFacialFeatures?test_id= — read back the stored enrolled face. Rejects
   *  (a thrown ApiError, kind 'notFound') when nothing's been captured yet — that's an expected
   *  outcome for a student who hasn't reached postFacialFeatures yet, not a real failure. */
  getFacialFeatures: (testId: number): Promise<FacialFeaturesResult> =>
    vc
      .get<ApiEnvelope<FacialFeaturesResult>>('/videoAssess/getFacialFeatures', {
        params: { test_id: testId },
      })
      .then(unwrap),

  /** POST /videoAssess/postFacialFeatures (multipart) — live in-exam face capture. The
   *  POST-EXAM AWS Rekognition match + impersonation penalty both read from this — without
   *  it, that integrity check silently does nothing. Call at system-check and periodically
   *  while recording, using a webcam frame already being captured.
   *  ⚠️ Backend contract still unresolved for `facial_features`: omitting it is rejected
   *  ("The facial_features parameter is required"); sending the same JPEG under that field
   *  (to satisfy the required check) instead 500s ("Failed to process request") — the
   *  backend appears to actually parse/use that field's content, not just check presence,
   *  and a raw image isn't the format it expects. We have no separate face descriptor to
   *  compute client-side. Left omitted (the clean, non-crashing failure) until backend
   *  specifies the real expected shape/content for this field. */
  postFacialFeatures: (testId: number, screenshot: FileRef): Promise<MultipartResult> => {
    const fd = new FormData();
    fd.append('test_id', String(testId));
    fd.append('screenshot', screenshot as unknown as Blob);
    return vc.post<MultipartResult>('/videoAssess/postFacialFeatures', fd);
  },

  // ── §2 take the exam (Phase 2 — record/upload) ─────────────────────────
  /** POST /videoAssess/recordPrepTime — accrue prep time for a question. */
  recordPrepTime: (body: {
    test_id: number;
    question_id: number;
    prep_timetaken: [number, number, number][];
  }): Promise<unknown> => vc.post('/videoAssess/recordPrepTime', body),

  /** POST /videoAssess/initiateUploadV2 — start the multipart S3 upload. */
  initiateUpload: (body: {
    questionnaire_id: number;
    question_id: number;
    attempt_number: number;
  }): Promise<InitiateUploadResult> =>
    vc.post<ApiEnvelope<InitiateUploadResult>>('/videoAssess/initiateUploadV2', body).then(unwrap),

  /** POST /videoAssess/getMorePartUrls — 20 more presigned URLs past `from_part_number`. */
  getMorePartUrls: (body: {
    upload_id: string;
    video_s3_key: string;
    from_part_number: number;
  }): Promise<InitiateUploadResult> =>
    vc.post<ApiEnvelope<InitiateUploadResult>>('/videoAssess/getMorePartUrls', body).then(unwrap),

  /** POST /videoAssess/abortUpload — cancel a mid-record multipart upload (idempotent). */
  abortUpload: (body: { upload_id: string; video_s3_key: string }): Promise<unknown> =>
    vc.post('/videoAssess/abortUpload', body),

  /** POST /videoAssess/recordQuestionTimer — accrue answer time (optional). */
  recordQuestionTimer: (body: {
    test_id: number;
    question_id: number;
    timetaken: [number, number, number][];
  }): Promise<unknown> => vc.post('/videoAssess/recordQuestionTimer', body),

  /** POST /videoAssess/updateSeenStatus — mark a question opened (optional). */
  updateSeenStatus: (body: { test_id: number; question_id: number }): Promise<unknown> =>
    vc.post('/videoAssess/updateSeenStatus', body),

  /** POST /videoAssess/questionSubmissionV2 — finalize a take after the clip PUT. */
  submitQuestion: (body: {
    questionnaire_id: number;
    question_id: number;
    attempt_number: number;
    duration: number;
    is_selected: number;
    total_time: number;
    timetaken: string;
    upload_id: string;
    video_s3_key: string;
    thumbnail_s3_key: string;
  }): Promise<QuestionSubmissionResult> =>
    vc
      .post<ApiEnvelope<QuestionSubmissionResult>>('/videoAssess/questionSubmissionV2', body)
      .then(unwrap),

  // ── §3 proctoring ──────────────────────────────────────────────────────
  /** POST /videoAssess/recordProctorAction — log one integrity event. */
  recordProctorAction: (body: {
    questionnaire_id: number;
    question_id: number;
    action: string;
    proctoring_event_id: number | null;
    recording_submission_id?: string;
    recording_offset_seconds?: number;
  }): Promise<unknown> => vc.post('/videoAssess/recordProctorAction', body),

  /** POST /videoAssess/trackViolations (multipart) — attach violation screenshots to the
   *  already-created violation rows (`violation_<eventId>` file parts). 404 if none exist. */
  trackViolations: (
    questionnaireSubmissionId: string,
    recordingSubmissionId: string,
    violations: { eventId: number; file: FileRef }[],
  ): Promise<MultipartResult> => {
    const fd = new FormData();
    fd.append('questionnaire_submission_id', questionnaireSubmissionId);
    fd.append('recording_submission_id', recordingSubmissionId);
    violations.forEach(({ eventId, file }) =>
      fd.append(`violation_${eventId}`, file as unknown as Blob),
    );
    return vc.post<MultipartResult>('/videoAssess/trackViolations', fd);
  },

  // ── §4 submit ──────────────────────────────────────────────────────────
  /** POST /videoAssess/testSubmission — finalize the whole test. */
  submitTest: (body: {
    questionnaire_id: number;
    test_submission_type: number;
  }): Promise<TestSubmissionResult> =>
    vc.post<ApiEnvelope<TestSubmissionResult>>('/videoAssess/testSubmission', body).then(unwrap),
};

/* ── S3 upload (browser → S3 directly, NOT the API) ─────────────────────────── */

/**
 * PUT recorded video bytes straight to a presigned S3 URL. No auth header / no envelope — a
 * plain PUT. ETags are read server-side on submit, so we don't track them.
 */
export const putToS3 = async (uploadUrl: string, body: Blob): Promise<void> => {
  const res = await fetch(uploadUrl, { method: 'PUT', body });
  if (!res.ok) throw new Error(`S3 upload failed (${res.status})`);
};

/**
 * Upload one take end-to-end: initiate the multipart upload, PUT the whole clip as a single
 * part (a part may be any size — it's the last part), and return the keys questionSubmissionV2
 * needs. `videoUri` is the recorded file's local URI (from the camera — Phase 2).
 */
export const uploadTakeVideo = async (args: {
  questionnaireId: number;
  questionId: number;
  attemptNumber: number;
  videoUri: string;
  /** Fired as soon as the multipart upload is INITIATED (before the PUT completes), so a
   *  caller can track {upload_id, video_s3_key} and abortUpload it if a newer take supersedes
   *  this one before the PUT finishes (e.g. a fast retake on a slow connection). */
  onInitiated?: (keys: { upload_id: string; video_s3_key: string }) => void;
}): Promise<{ upload_id: string; video_s3_key: string; thumbnail_s3_key: string }> => {
  const init = await videoassessmentRemote.initiateUpload({
    questionnaire_id: args.questionnaireId,
    question_id: args.questionId,
    attempt_number: args.attemptNumber,
  });
  args.onInitiated?.({ upload_id: init.upload_id, video_s3_key: init.video_s3_key });
  const url = init.parts[0]?.upload_url;
  if (!url) throw new Error('initiateUploadV2 returned no upload URL');
  const clip = await (await fetch(args.videoUri)).blob();
  await putToS3(url, clip);
  return {
    upload_id: init.upload_id,
    video_s3_key: init.video_s3_key,
    thumbnail_s3_key: init.thumbnail_s3_key,
  };
};
