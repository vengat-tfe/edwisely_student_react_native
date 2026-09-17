// GoCode endpoints. These live on the AWS API Gateway host (NOT the auth host),
// so we bind a scoped client to it. Same axios instance ⇒ the existing JWT is
// attached and global error handling (in-body status ≠ 200 → ApiError) applies.
// The auth/app base URL is left untouched.
import { api, apiFor } from '@core/api';
import { env } from '@core/config/env';

import { ASSIGNMENT_TYPE_ID } from '../constants';
import type {
  ApiEnvelope,
  GoCodeCategoryQuestions,
  GoCodeCategoryType,
  GoCodeDashboard,
  GoCodeQuestionDetails,
  GoCodeReferenceSolution,
  Judge0Ticket,
  LeaderboardData,
  RecentActivitiesData,
  SubmissionHistoryItem,
  SubmitGoCodeBody,
  SubmitResponse,
} from '../types';

// GoCode API Gateway — env stage (test/prod) from environments.ts (env.environment.appEnvironment).
const GOCODE_BASE_URL = `https://vkowkw6j4k.execute-api.ap-south-1.amazonaws.com/${env.environment.appEnvironment}`;

const gc = apiFor(GOCODE_BASE_URL);

/** The client returns the raw body; every endpoint wraps payload in {status,message,data}. */
const unwrap = <T>(envelope: ApiEnvelope<T>): T => envelope.data;

export const gocodeApi = {
  /** Home-screen aggregate: stats + currently-learning / recommended / language tracks. */
  getDashboard: (): Promise<GoCodeDashboard> =>
    gc.get<ApiEnvelope<GoCodeDashboard>>('/getGoCodeDashboard').then(unwrap),

  getCategories: (): Promise<GoCodeCategoryType[]> =>
    gc.get<ApiEnvelope<GoCodeCategoryType[]>>('/getGoCodeCategories').then(unwrap),

  getCategoryQuestions: (categoryLevelId: number): Promise<GoCodeCategoryQuestions> =>
    gc
      .get<ApiEnvelope<GoCodeCategoryQuestions>>('/getGoCodeCategoryQuestions', {
        params: { category_level_id: categoryLevelId },
      })
      .then(unwrap),

  getQuestionDetails: (
    categoryLevelId: number,
    questionId: number,
  ): Promise<GoCodeQuestionDetails> =>
    gc
      .get<ApiEnvelope<GoCodeQuestionDetails>>('/getGoCodeQuestionDetails', {
        params: { category_level_id: categoryLevelId, question_id: questionId },
      })
      .then(unwrap),

  /** Sphere Engine execution — SYNCHRONOUS (the lambda polls until done) and still the only
   *  path on production Flask. See `judge0SubmitCode` for the async replacement. */
  submitQuestion: (body: SubmitGoCodeBody): Promise<SubmitResponse> =>
    gc.post<ApiEnvelope<SubmitResponse>>('/submitGoCodeQuestion', body).then(unwrap),

  /** Judge0 §2 — start an execution. Returns IMMEDIATELY (202) with a ticket; the result
   *  arrives on that ticket's realtime channel. Callers should use `runCodeAndAwaitResult`
   *  in judge0Execution.ts rather than calling this directly.
   *
   *  On FLASK, not the GoCode lambda — hence the default `api` client. Only the seven fields
   *  the route documents are sent; `sphere_engine_problem_id` / `language_id` /
   *  `assignment_type_id` are Sphere-Engine-only and were dropped from this payload. */
  //  NOTE: this route answers with an in-body `"status": "202"` — a STRING. The client's
  //  in-body error check (`bodyErrorStatus`) only flags a NUMERIC status ≠ 200, so the 202
  //  passes through as a success. If the backend ever switches it to a number, every Run and
  //  Submit here starts throwing; the same is true of the coding-assessment judge0 routes.
  judge0SubmitCode: async (body: SubmitGoCodeBody): Promise<Judge0Ticket> => {
    const envelope = await api.post<
      ApiEnvelope<{ ticket_id: string; executing: boolean; submission_type: number }>
    >('/goCode/judge0/submitCode', {
      question_id: body.question_id,
      category_level_id: body.category_level_id,
      compiler_id: body.compiler_id,
      source: body.source,
      submission_type: body.submission_type,
      time_spent: body.time_spent,
      input_data: body.input_data,
    });
    const ticketId = envelope.data?.ticket_id;
    if (!ticketId) {
      throw new Error(envelope.message || 'Could not start the run. Please try again.');
    }
    return { ticketId, executing: envelope.data?.executing !== false };
  },

  /** Judge0 §2 — one-shot status read (202 while executing, 200 when done). This is NOT a
   *  poll: it covers the race where the webhook publishes before our subscribe lands, since
   *  Centrifugo replays no history to a fresh subscription. */
  judge0GetSubmissionStatus: async (
    ticketId: string,
  ): Promise<{ executing: boolean; data: SubmitResponse | null }> => {
    const envelope = await api.get<{
      status?: string;
      executing?: boolean;
      message?: string;
      data?: SubmitResponse | null;
    }>(`/goCode/judge0/getSubmissionStatus/${ticketId}`);
    return { executing: envelope.executing !== false, data: envelope.data ?? null };
  },

  getRecentActivities: (): Promise<RecentActivitiesData> =>
    gc.get<ApiEnvelope<RecentActivitiesData>>('/getRecentActivities').then(unwrap),

  getOverallLeaderboard: (): Promise<LeaderboardData> =>
    gc.get<ApiEnvelope<LeaderboardData>>('/getOverallLeaderboard').then(unwrap),

  getQuestionSubmissionHistory: (
    categoryLevelId: number,
    questionId: number,
  ): Promise<SubmissionHistoryItem[]> =>
    gc
      .get<ApiEnvelope<SubmissionHistoryItem[]>>('/getQuestionSubmissionHistory', {
        params: {
          category_level_id: categoryLevelId,
          question_id: questionId,
          assignment_type_id: ASSIGNMENT_TYPE_ID,
        },
      })
      .then(unwrap),

  /** Model solution + the student's own submitted source for a question. */
  getReferenceSolution: (
    categoryLevelId: number,
    questionId: number,
  ): Promise<GoCodeReferenceSolution> =>
    gc
      .get<ApiEnvelope<GoCodeReferenceSolution>>('/getGoCodeReferenceSolution', {
        params: { category_level_id: categoryLevelId, question_id: questionId },
      })
      .then(unwrap),
};
