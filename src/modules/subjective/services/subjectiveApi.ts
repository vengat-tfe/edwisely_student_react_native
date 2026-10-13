// Subjective Assessment endpoints (Edwisely_Student_V2_SubjectiveAssessment).
//
// All calls go through @core/api — the ONE axios instance — so the Bearer token,
// X-CSRF, in-body-error → ApiError conversion, and global error popup all apply
// (modules never touch raw axios). The main host is the env apiBaseUrl
// (studenthackathon.edwisely.com); some endpoints (graded results, the activity-wall
// gateway) live on SEPARATE Lambda hosts, bound with apiFor(...) exactly like courseApi
// (stage from env.environment.appEnvironment).
//
// Bodies are multipart/form-data (the documented contract). For plain fields we use
// a real FormData; for uploads we append RN file objects ({ uri, name, type }). We
// set Content-Type: multipart/form-data and let the native layer add the boundary
// (do NOT hardcode a boundary here — that's only for the auth RSA string-builder).
//
// Per-endpoint timeouts: telemetry stays short (session 5s); file uploads get a window
// scaled to the payload (uploadTimeoutMs: 120 s + 20 s/MB, max 600 s — mirrors web), since
// photos/PDFs over mobile data are slow. Everything else uses the client default (15s).
import { Platform } from 'react-native';
import Constants from 'expo-constants';

import { ApiError, api, apiFor } from '@core/api';
import { env } from '@core/config/env';

import { toUrlList } from '../data/exam';
import type { PickedFile } from '../pickers';
import type {
  ApiSubjectiveResultsData,
  ApiSubjectiveTest,
  ProctorAction,
  ProctorActionResult,
  SubjectiveActivity,
  SubjectiveEnvelope,
  SubmissionTypeValue,
} from '../types';

// Separate Lambda host for graded results (the /v2 path is part of the base).
const RESULTS_LAMBDA = 'https://533031frr1.execute-api.ap-south-1.amazonaws.com';
const resultsApi = apiFor(`${RESULTS_LAMBDA}/${env.environment.appEnvironment}/v2`);

// Activity-wall gateway (shared with other activity types, e.g. case study).
const WALL = 'https://rma2yovfd6.execute-api.ap-south-1.amazonaws.com';
const wall = apiFor(`${WALL}/${env.environment.appEnvironment}`);

// This is the mobile app → send mobile device values (the collection's 'web'/'2'
// are web-only). device_details stands in for navigator.userAgent.
const DEVICE = 'mobile';
const deviceDetails = (): string =>
  `${Constants.deviceName ?? 'Device'}; ${Platform.OS} ${String(Platform.Version)}; EdwiselyStudent`;

const FORM_HEADERS = { 'Content-Type': 'multipart/form-data' };

/** Upload timeout scaled to the payload — mirrors web: 120 s floor + 20 s per MB, 600 s ceiling.
 *  A fixed short timeout cancelled multi-MB uploads mid-flight on mobile data (the student saved,
 *  the request died, nothing reached the server). Unknown sizes count as 0 → the 120 s floor. */
const uploadTimeoutMs = (bytes: number): number =>
  Math.min(600_000, 120_000 + Math.ceil(bytes / (1024 * 1024)) * 20_000);

/** Guess a MIME type from a filename so the multipart part is well-formed. */
const mimeOf = (name: string): string => {
  const ext = name.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'pdf':
      return 'application/pdf';
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'doc':
      return 'application/msword';
    case 'docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    default:
      return 'application/octet-stream';
  }
};

type FormFields = Record<string, string | number | undefined>;

/** Build a multipart FormData from plain fields + optional files (RN file objects). */
const toForm = (fields: FormFields, files: { key: string; file: PickedFile }[] = []): FormData => {
  const fd = new FormData();
  Object.entries(fields).forEach(([k, v]) => {
    if (v !== undefined) fd.append(k, String(v));
  });
  files.forEach(({ key, file }) => {
    // RN FormData file shape — cast since the DOM lib types expect a Blob.
    fd.append(key, { uri: file.uri, name: file.name, type: mimeOf(file.name) } as unknown as Blob);
  });
  return fd;
};

export interface SubmitQuestionInput {
  questionnaireId: number;
  questionId: number;
  answer: string;
  files?: PickedFile[];
  /** Previously-uploaded files to KEEP, sent as the SEPARATE `existing_s3_urls` field (NOT
   *  answer_url — that carries new uploads only). The backend keeps these and appends the new
   *  answer_url files after them. Tri-state (see the submit handoff):
   *   • undefined → field omitted → legacy REPLACE (correct for a question with no prior files:
   *                 the new uploads become the whole set).
   *   • []        → field sent present-but-empty → clears every previously-uploaded file.
   *   • [url,…]   → keep exactly these. Re-send the presigned URLs the API gave us verbatim —
   *                 the backend matches them canonically by bucket+key, so the query string /
   *                 expiry / regional-vs-global host don't matter. */
  keepUrls?: string[];
}

export interface UploadSheetInput {
  questionnaireId: number;
  file: PickedFile;
}

/** Submit result. `expired: true` = the backend returned in-body 204 (test already
 *  over / submitted) — a normal outcome the screen routes to the receipt, NOT an
 *  error (so it doesn't log to the console or pop the global error dialog). */
export interface SubmitOutcome {
  expired: boolean;
  /** Per-question save only: the question's COMPLETE file list now on the server (kept files
   *  first, new uploads after, as presigned URLs) — the submit handoff's "new source of truth for
   *  the question, feed it back into the next save's existing_s3_urls". Undefined when expired
   *  or when the backend didn't return a list (then the screen keeps its previous behaviour). */
  answerUrls?: string[];
}

/** Run a submit POST; map an in-body 204 to an `expired` outcome instead of throwing. */
const submitOrExpired = async (run: () => Promise<unknown>): Promise<SubmitOutcome> => {
  try {
    await run();
    return { expired: false };
  } catch (e) {
    if (e instanceof ApiError && e.status === 204) return { expired: true };
    throw e;
  }
};

export const subjectiveApi = {
  // 1. GET getSubjectiveTest → full test (questions, sections, metadata). The body
  //    is FLAT (no { data } wrapper) — see ApiSubjectiveTest.
  getTest: (questionnaireId: number): Promise<ApiSubjectiveTest> =>
    api.get<ApiSubjectiveTest>('/questionnaireSubjective/getSubjectiveTest', {
      params: { questionnaire_id: questionnaireId },
    }),

  // 2. POST updateSeenStatus → mark test opened. Fire-and-forget. type=2 (subjective).
  updateSeenStatus: (questionnaireId: number): Promise<unknown> =>
    api.post(
      '/questionnaire/v3/updateSeenStatus',
      toForm({ test_id: questionnaireId, type: 2, device: 2 }),
      {
        headers: FORM_HEADERS,
      },
    ),

  // 3. POST trackStudentSession → once on entering the test. 5s timeout.
  trackStudentSession: (questionnaireId: number, ip = '0.0.0.0'): Promise<unknown> =>
    api.post(
      '/questionnaireSubjective/trackStudentSession',
      toForm({
        questionnaire_subjective_id: questionnaireId,
        device: DEVICE,
        device_details: deviceDetails(),
        ip,
      }),
      { headers: FORM_HEADERS, timeout: 5000 },
    ),

  // 4. POST updateSubjectiveTimespent → seconds elapsed since the last call (a DELTA — the backend
  //    accumulates). per_question: pass the question id (time accrues on that answer row).
  //    one_go: pass `undefined` → question_id is OMITTED and time accrues on the submission, which
  //    is what the server's countdown (timelimit − recorded) is computed from.
  updateTimeSpent: (
    questionnaireId: number,
    questionId: number | undefined,
    timetaken: number,
  ): Promise<unknown> =>
    api.post(
      '/questionnaireSubjective/updateSubjectiveTimespent',
      toForm({ questionnaire_id: questionnaireId, question_id: questionId, timetaken }),
      // Fire-and-forget telemetry — never let its 401 log the student out mid-exam.
      { headers: FORM_HEADERS, skipAuthLogout: true },
    ),

  // 6. POST submitSubjectiveTestQuestion → per-Q answer + optional files (timeout scaled to the
  //    upload size). 200 ok · 204 expired · 400 conflict. The backend now keeps the filename the
  //    student picked (no timestamp suffix) — uniqueness comes from the S3 path.
  submitQuestion: async ({
    questionnaireId,
    questionId,
    answer,
    files,
    keepUrls,
  }: SubmitQuestionInput): Promise<SubmitOutcome> => {
    const fd = toForm(
      { questionnaire_id: questionnaireId, question_id: questionId, answer },
      // answer_url carries the NEW uploads only (one part per file).
      (files ?? []).map((file) => ({ key: 'answer_url', file })),
    );
    // Files to KEEP go in a SEPARATE field, existing_s3_urls — the backend keeps them and
    // appends the new answer_url files after. undefined → omit (legacy replace); [] → clear.
    if (keepUrls !== undefined) {
      if (keepUrls.length === 0) {
        // A repeated field can't express "present but empty" (zero appends omits the field
        // entirely), so send the JSON-array shape the backend also accepts to explicitly clear.
        fd.append('existing_s3_urls', '[]');
      } else {
        // Repeated field — the backend's preferred, delimiter-safe form (a URL may contain a comma).
        keepUrls.forEach((url) => fd.append('existing_s3_urls', url));
      }
    }
    // Timeout scaled to the NEW files being uploaded (kept URLs aren't re-uploaded).
    const bytes = (files ?? []).reduce((n, f) => n + (f.sizeBytes ?? 0), 0);
    let answerUrls: string[] | undefined;
    const outcome = await submitOrExpired(async () => {
      const res = await api.post<{ answer_url?: string[] | string | null }>(
        '/questionnaireSubjective/submitSubjectiveTestQuestion',
        fd,
        { headers: FORM_HEADERS, timeout: uploadTimeoutMs(bytes) },
      );
      // Adopt the server's file list ONLY when it actually sent one (array — incl. [] after a
      // clear — or a single/joined string). Absent/null → leave undefined so an older backend
      // that doesn't return it can't make the screen drop files it is still showing.
      const raw = res?.answer_url;
      if (Array.isArray(raw) || typeof raw === 'string') answerUrls = toUrlList(raw);
    });
    return outcome.expired ? outcome : { expired: false, answerUrls };
  },

  // 7. POST uploadSubjectiveAnswerSheet → single combined file (bulk mode). Timeout scaled to
  //    the file size (one_go allows up to 25 MB).
  uploadAnswerSheet: ({ questionnaireId, file }: UploadSheetInput): Promise<unknown> =>
    api.post(
      '/questionnaireSubjective/uploadSubjectiveAnswerSheet',
      toForm({ questionnaire_id: questionnaireId }, [{ key: 'file', file }]),
      { headers: FORM_HEADERS, timeout: uploadTimeoutMs(file.sizeBytes ?? 0) },
    ),

  // 8. POST submitSubjectiveTest → final submit. 200 ok · 204 already expired.
  submitTest: (
    questionnaireId: number,
    submissionType: SubmissionTypeValue,
  ): Promise<SubmitOutcome> =>
    submitOrExpired(() =>
      api.post(
        '/questionnaireSubjective/submitSubjectiveTest',
        toForm({
          questionnaire_id: questionnaireId,
          test_submission_type: submissionType,
          device: DEVICE,
          device_details: deviceDetails(),
        }),
        { headers: FORM_HEADERS },
      ),
    ),

  // 9. GET getStudentSubjectiveTestResults (results Lambda) → graded/submitted
  //    answers. Enveloped ({ status, message, data }).
  getResults: (testId: number): Promise<SubjectiveEnvelope<ApiSubjectiveResultsData>> =>
    resultsApi.get<SubjectiveEnvelope<ApiSubjectiveResultsData>>(
      '/getStudentSubjectiveTestResults',
      { params: { test_id: testId } },
    ),

  // 10. POST recordProctorAction → log one proctoring event (tab_switch / full_screen),
  //     linked to its canonical proctoring_events row via proctor_event_id (now REQUIRED —
  //     resolved from the getSubjectiveTest catalog by event_code, never hardcoded). The
  //     body returns cumulative counts (vs tab_switch_threshold).
  //     `extraDetails` carries WHICH detection/reason this event was — the device-integrity
  //     family all shares the single `warningIssued` code, so without it the server log can't
  //     tell a VPN from an emulator. Always sent (empty when there's nothing to add) and
  //     MATCHED server-side, so only canonical tokens go in it.
  recordProctorAction: (
    questionnaireId: number,
    action: ProctorAction,
    proctorEventId: number,
    extraDetails = '',
  ): Promise<SubjectiveEnvelope<ProctorActionResult>> =>
    api.post<SubjectiveEnvelope<ProctorActionResult>>(
      '/questionnaireSubjective/recordProctorAction',
      toForm({
        questionnaire_id: questionnaireId,
        action,
        proctor_event_id: proctorEventId,
        extra_details: extraDetails,
      }),
      // Background telemetry — a persistent 401 fails this call only; it must never run the
      // global logout seam and end the student's exam session.
      { headers: FORM_HEADERS, skipAuthLogout: true },
    ),

  // 11. GET getActivityWallDataByType → the student's subjective tests (activity
  //     wall). activity_type_filter 3 = Subjective. Each activity_id is a test id.
  listActivities: async (): Promise<SubjectiveActivity[]> => {
    const res = await wall.get<SubjectiveEnvelope<SubjectiveActivity[]>>(
      '/getActivityWallDataByType',
      { params: { retrieval_type: -1, view_count: 1, activity_type_filter: 3, search_text: '' } },
    );
    return res.data;
  },
};
