// Adaptive practice player — the self-paced practice flow, on the DEFAULT app host
// (studenthackathon.edwisely.com/adaptive/*), so it uses the base `api` client (bearer
// token + envelope handling come for free). Traced from the web app; not in any handoff.
//   startTest(csm, topics) → practice_id
//   getNextQuestion(practice_id) → question | test_complete
//   logResponse({practice_id, question_id, selected_option_id, time_spent})
//   endTest(practice_id) → score summary
import { api } from '@core/api';

import type {
  AdaptiveNext,
  AdaptiveResult,
  AdaptiveStart,
  AdaptiveTopic,
  ApiEnvelope,
} from '../types';

const FORM_HEADERS = { 'Content-Type': 'multipart/form-data' };

const form = (fields: Record<string, string | number>): FormData => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, String(v));
  return fd;
};

export interface LogResponseInput {
  practiceId: number;
  questionId: number;
  /** null / '' = skipped. */
  selectedOptionId: number | string | null;
  timeSpent: number;
}

export const adaptiveApi = {
  start: (csmId: number, topics: AdaptiveTopic[]): Promise<AdaptiveStart> =>
    api
      .post<
        ApiEnvelope<AdaptiveStart>
      >('/adaptive/startTest', form({ college_subject_mapping_id: csmId, topic_ids: JSON.stringify(topics) }), { headers: FORM_HEADERS })
      .then((res) => res.data),

  next: (practiceId: number): Promise<AdaptiveNext> =>
    api
      .get<ApiEnvelope<AdaptiveNext>>('/adaptive/getNextQuestion', {
        params: { practice_id: practiceId },
      })
      .then((res) => res.data),

  logResponse: (input: LogResponseInput): Promise<unknown> =>
    api
      .post<ApiEnvelope<unknown>>(
        '/adaptive/logResponse',
        form({
          practice_id: input.practiceId,
          question_id: input.questionId,
          selected_option_id: input.selectedOptionId ?? '',
          time_spent: input.timeSpent,
        }),
        { headers: FORM_HEADERS },
      )
      .then((res) => res.data),

  end: (practiceId: number): Promise<AdaptiveResult> =>
    api
      .post<ApiEnvelope<AdaptiveResult>>('/adaptive/endTest', form({ practice_id: practiceId }), {
        headers: FORM_HEADERS,
      })
      .then((res) => res.data),
};
