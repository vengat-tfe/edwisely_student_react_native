// Adaptive Practice Test endpoints (ADAPTIVE_PRACTICE_TEST_HANDOFF_V2.md).
//
// Three hosts:
//  · Practice API (/adaptive/* and /common/*) — the app's DEFAULT host
//    (environments.ts already points at https://studenthackathon.edwisely.com), so
//    these calls use the shared `api` client: JWT + multipart FormData + the
//    {status,message,data} envelope (body.status ≠ 200 → ApiError) are all handled there.
//  · Dashboard Lambda — GET /getCourses only (subject list + names).
//  · CatchUp Lambda — GET /getWeakTopics only (post-results recommendations).
import { api, apiFor } from '@core/api';
import { env } from '@core/config/env';

import type {
  ApiEnvelope,
  CsmUnits,
  EndTestData,
  LogResponseData,
  NextQuestionData,
  PracticeSubject,
  ProctorEventCode,
  QuizAnalysis,
  QuizzesData,
  StartTestData,
  SubmissionType,
  TestCountData,
  TopicObj,
  WeakTopic,
} from '../types';

// Dashboard Lambda (same host the dashboard/catchup modules read /getCourses from). Env stage
// (test/prod) is the single source in environments.ts (env.environment.appEnvironment).
const DASH_BASE_URL = `https://4c5ie0ug5h.execute-api.ap-south-1.amazonaws.com/${env.environment.appEnvironment}`;
const dash = apiFor(DASH_BASE_URL);

// CatchUp STUDENT Lambda (same host catchupApi uses for /getWeakTopics).
const CATCHUP_BASE_URL = `https://qtvwob5970.execute-api.ap-south-1.amazonaws.com/${env.environment.appEnvironment}`;
const catchup = apiFor(CATCHUP_BASE_URL);

const unwrap = <T>(envelope: ApiEnvelope<T>): T => envelope.data;

// The adaptive engine (startTest / getNextQuestion / logResponse / endTest) recomputes the
// IRT model server-side and can take noticeably longer than a plain read — the shared
// client's 15s default was aborting getNextQuestion (ECONNABORTED). Give just these
// test-flow calls a longer per-request timeout so a slow-but-valid response isn't dropped.
const ADAPTIVE_TIMEOUT_MS = 30_000;

/** multipart/form-data body — the POSTs on this backend are form-encoded, not JSON.
 *  The shared client detects FormData and lets RN set the boundary header. */
const toForm = (fields: Record<string, string | number | undefined>): FormData => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) fd.append(k, String(v));
  return fd;
};

interface CoursesEnvelope {
  data: {
    courses?: {
      college_subject_mapping_id: number;
      subject_name: string;
      semester_id?: number;
    }[];
  };
}

export const practiceTestsApi = {
  /** GET /getCourses (Dashboard Lambda) — subjects with csm ids + names. */
  getCourses: (): Promise<PracticeSubject[]> =>
    dash.get<CoursesEnvelope>('/getCourses').then((r) =>
      (r.data.courses ?? []).map((c) => ({
        csm: c.college_subject_mapping_id,
        name: c.subject_name,
        semesterId: c.semester_id ?? null,
      })),
    ),

  /** GET /common/vr1/getUnitsBasedOnCsmIds?csm_ids= — units → syllabus_groups → topics.
   *  ⚠️ Response is a BARE ARRAY (no envelope) per the handoff — normalize both shapes. */
  getUnitsBasedOnCsmIds: (csmIds: number[]): Promise<CsmUnits[]> =>
    api
      .get<CsmUnits[] | ApiEnvelope<CsmUnits[]>>('/common/vr1/getUnitsBasedOnCsmIds', {
        params: { csm_ids: csmIds.join(',') },
      })
      .then((r) => (Array.isArray(r) ? r : (r.data ?? []))),

  /** GET /adaptive/getTestCount — per-subject taken/in-progress counts (JWT only). */
  getTestCount: (): Promise<TestCountData> =>
    api.get<ApiEnvelope<TestCountData>>('/adaptive/getTestCount').then(unwrap),

  /** GET /adaptive/getQuizzes?page=&limit= — one page of the student's history. The feed
   *  loads more on scroll (useQuizzes infinite query) and filters the accumulated rows
   *  client-side. `total_count` in the response drives when to stop paging. */
  getQuizzes: (page = 1, limit = 20): Promise<QuizzesData> =>
    api
      .get<ApiEnvelope<QuizzesData>>('/adaptive/getQuizzes', { params: { page, limit } })
      .then(unwrap),

  /** POST /adaptive/startTest — create a session → practice_id. */
  startTest: (csm: number, topics: TopicObj[]): Promise<StartTestData> =>
    api
      .post<ApiEnvelope<StartTestData>>(
        '/adaptive/startTest',
        toForm({
          college_subject_mapping_id: csm,
          topic_ids: JSON.stringify(topics),
        }),
        { timeout: ADAPTIVE_TIMEOUT_MS },
      )
      .then(unwrap),

  /** GET /adaptive/getNextQuestion?practice_id= — next IRT question; also the full
   *  resume restore (history, elapsed time, violation counts). */
  getNextQuestion: (practiceId: number): Promise<NextQuestionData> =>
    api
      .get<ApiEnvelope<NextQuestionData>>('/adaptive/getNextQuestion', {
        params: { practice_id: practiceId },
        timeout: ADAPTIVE_TIMEOUT_MS,
      })
      .then(unwrap),

  /** POST /adaptive/logResponse — submit the current answer (BEFORE fetching the next).
   *  selectedOptionId: option id for single · JSON array string for multi · entered
   *  text for numeric · undefined to skip. */
  logResponse: (body: {
    practiceId: number;
    questionId: number;
    selectedOptionId?: string | number;
    timeSpent: number;
  }): Promise<LogResponseData> =>
    api
      .post<ApiEnvelope<LogResponseData>>(
        '/adaptive/logResponse',
        toForm({
          practice_id: body.practiceId,
          question_id: body.questionId,
          selected_option_id: body.selectedOptionId,
          time_spent: body.timeSpent,
        }),
        { timeout: ADAPTIVE_TIMEOUT_MS },
      )
      .then(unwrap),

  /** POST /adaptive/proctorExam — log one proctoring event (callers fire-and-forget). */
  proctorExam: (body: {
    practiceId: number;
    eventCode: ProctorEventCode;
    metadata?: Record<string, unknown>;
    timestamp?: string;
  }): Promise<unknown> =>
    api.post<ApiEnvelope<unknown>>(
      '/adaptive/proctorExam',
      toForm({
        practice_id: body.practiceId,
        event_code: body.eventCode,
        metadata: body.metadata ? JSON.stringify(body.metadata) : undefined,
        timestamp: body.timestamp,
      }),
    ),

  /** POST /adaptive/endTest — finalize → performance stats. */
  endTest: (practiceId: number, submissionType: SubmissionType): Promise<EndTestData> =>
    api
      .post<
        ApiEnvelope<EndTestData>
      >('/adaptive/endTest', toForm({ practice_id: practiceId, submission_type: submissionType }), { timeout: ADAPTIVE_TIMEOUT_MS })
      .then(unwrap),

  /** GET /adaptive/getQuizAnalysis?practice_id= — the 5 results tabs. */
  getQuizAnalysis: (practiceId: number): Promise<QuizAnalysis> =>
    api
      .get<ApiEnvelope<QuizAnalysis>>('/adaptive/getQuizAnalysis', {
        params: { practice_id: practiceId },
      })
      .then(unwrap),

  /** GET /getWeakTopics?csm= (CatchUp Lambda) — post-results catch-up hint. */
  getWeakTopics: (csm: number): Promise<WeakTopic[]> =>
    catchup
      .get<ApiEnvelope<{ topics?: WeakTopic[] }>>('/getWeakTopics', { params: { csm } })
      .then((r) => r.data.topics ?? []),
};
