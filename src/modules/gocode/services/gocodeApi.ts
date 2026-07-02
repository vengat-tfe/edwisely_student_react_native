// GoCode endpoints. These live on the AWS API Gateway host (NOT the auth host),
// so we bind a scoped client to it. Same axios instance ⇒ the existing JWT is
// attached and global error handling (in-body status ≠ 200 → ApiError) applies.
// The auth/app base URL is left untouched.
import { apiFor } from '@core/api';
import { pickByEnv } from '@core/config/env';

import { ASSIGNMENT_TYPE_ID } from '../constants';
import type {
  ApiEnvelope,
  GoCodeCategoryQuestions,
  GoCodeCategoryType,
  GoCodeDashboard,
  GoCodeQuestionDetails,
  GoCodeReferenceSolution,
  LeaderboardData,
  RecentActivitiesData,
  SubmissionHistoryItem,
  SubmitGoCodeBody,
  SubmitResponse,
} from '../types';

// GoCode API Gateway, `test` stage (same host both envs for now — per decision).
const GOCODE_BASE_URL = pickByEnv({
  staging: 'https://vkowkw6j4k.execute-api.ap-south-1.amazonaws.com/test',
  production: 'https://vkowkw6j4k.execute-api.ap-south-1.amazonaws.com/test',
});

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

  submitQuestion: (body: SubmitGoCodeBody): Promise<SubmitResponse> =>
    gc.post<ApiEnvelope<SubmitResponse>>('/submitGoCodeQuestion', body).then(unwrap),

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
