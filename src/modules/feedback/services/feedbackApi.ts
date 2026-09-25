// Student Feedback API (/college_feedback/*) — the SAME endpoints the student web app
// uses. Common base URL via the shared @core/api client (Bearer token, in-body error
// statuses and the global error popup are handled by its interceptors).
//
// Body encoding: the backend reads POST bodies with Flask's request.form, never JSON —
// every write is application/x-www-form-urlencoded, with the answers array as a JSON
// string inside the `data` field (Student_Feedback_Module_API.md §2).
import { api, ApiError } from '@core/api';

import type {
  FeedbackAnswerPayload,
  FeedbackFormData,
  FeedbackListData,
  SaveResult,
  SemesterHubData,
  SubjectSubmitResult,
  SubmitResult,
} from '../types';

const BASE = '/college_feedback';

interface Envelope<T> {
  status?: number;
  message?: string;
  data: T;
}

const FORM_HEADERS = { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } };

const formBody = (fields: Record<string, string | undefined>): string =>
  Object.entries(fields)
    .filter((e): e is [string, string] => e[1] !== undefined)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');

/** Thrown by submit on the backend's 422 incomplete-submit refusal, carrying the
 *  feedback_question_ids the form must highlight. */
export class FeedbackValidationError extends Error {
  readonly missing: string[];
  constructor(missing: string[]) {
    super('Please answer the required questions highlighted below.');
    this.name = 'FeedbackValidationError';
    this.missing = missing;
  }
}

/** A 422 whose envelope carries `data.missing` → FeedbackValidationError; else rethrow. */
const toValidationError = (err: unknown): unknown => {
  if (err instanceof ApiError && err.status === 422) {
    const missing = (err.body as { data?: { missing?: unknown } } | undefined)?.data?.missing;
    if (Array.isArray(missing)) return new FeedbackValidationError(missing.map(String));
  }
  return err;
};

export const feedbackApi = {
  // ── A. Feedback list ──
  getMyFeedbacks: async (
    page: number,
    limit: number,
    search?: string,
  ): Promise<FeedbackListData> => {
    const res = await api.get<Envelope<FeedbackListData>>(`${BASE}/getMyFeedbacks`, {
      params: { page, limit, search: search?.trim() || undefined },
    });
    return res.data;
  },

  getMySubjectsToAnswer: async (feedbackId: string): Promise<SemesterHubData> => {
    const res = await api.get<Envelope<SemesterHubData>>(`${BASE}/getMySubjectsToAnswer`, {
      params: { feedback_id: feedbackId },
    });
    return res.data;
  },

  // ── B/C. Question rendering (General / Unit / Amenities, and one Subject) ──
  getFeedbackToAnswer: async (feedbackId: string): Promise<FeedbackFormData> => {
    const res = await api.get<Envelope<FeedbackFormData>>(`${BASE}/getFeedbackToAnswer`, {
      params: { feedback_id: feedbackId },
    });
    return res.data;
  },

  getSubjectQuestionsToAnswer: async (
    feedbackId: string,
    csmId: number,
  ): Promise<FeedbackFormData> => {
    const res = await api.get<Envelope<FeedbackFormData>>(`${BASE}/getSubjectQuestionsToAnswer`, {
      params: { feedback_id: feedbackId, college_subject_mapping_id: csmId },
    });
    return res.data;
  },

  // ── D. Draft save ──
  saveAnswers: async (
    feedbackId: string,
    csmId: number | null,
    answers: FeedbackAnswerPayload[],
  ): Promise<SaveResult> => {
    const subject = csmId != null;
    const res = await api.post<Envelope<SaveResult>>(
      `${BASE}/${subject ? 'saveSubjectFeedbackAnswers' : 'saveFeedbackAnswers'}`,
      formBody({
        feedback_id: feedbackId,
        college_subject_mapping_id: subject ? String(csmId) : undefined,
        data: JSON.stringify(answers),
      }),
      FORM_HEADERS,
    );
    return res.data;
  },

  // ── E/F. Submit & lock ──
  submit: async (
    feedbackId: string,
    csmId: number | null,
    answers: FeedbackAnswerPayload[],
  ): Promise<SubmitResult | SubjectSubmitResult> => {
    const subject = csmId != null;
    try {
      const res = await api.post<Envelope<SubmitResult | SubjectSubmitResult>>(
        `${BASE}/${subject ? 'submitSubjectFeedback' : 'submitFeedback'}`,
        formBody({
          feedback_id: feedbackId,
          college_subject_mapping_id: subject ? String(csmId) : undefined,
          data: JSON.stringify(answers),
        }),
        FORM_HEADERS,
      );
      return res.data;
    } catch (err) {
      throw toValidationError(err);
    }
  },
};
