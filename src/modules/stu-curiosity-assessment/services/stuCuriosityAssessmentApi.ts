// Curiosity Assessment student API. The full student flow — preview, live
// attempt, grading, submit, results — is wired to the real Lambda; the
// student always enters via Activity Wall (feature_id 44), which supplies a
// real assessment id, so there's no local inbox/list of its own.
import { apiFor } from '@core/api';
import { env } from '@core/config/env';

import type {
  CuriosityAttemptLive,
  CuriosityAttemptPreview,
  CuriosityGradedQuestion,
  CuriosityResults,
  CuriositySubmitReason,
  CuriositySubmitResult,
} from '../types';

// This student Lambda lives on a different host than the app's main API (see
// FRONTEND_HANDOFF_FINAL.md §2). Stage must track the build's own environment
// (test/vapt) — hardcoding "test" here sent production builds' tokens to the
// staging stage, which rejected them as unauthorized and logged the student out.
const be = apiFor(
  `https://gyep8eszlj.execute-api.ap-south-1.amazonaws.com/${env.environment.appEnvironment}`,
);

// gradeCuriosityQuestion is AI-scored (~2-6s per the handoff doc, but real grading
// can run well past that — same ECONNABORTED/network-error class of issue the
// case-study module hit with its Bedrock calls). The global apiClient timeout is
// 15s (see @core/api/client.ts); give this one room so a slow grade doesn't
// surface as a false "network error".
const GRADE_TIMEOUT = { timeout: 60_000 };

interface Envelope<T> {
  status: number;
  message: string;
  data: T;
}

export const stuCuriosityAssessmentApi = {
  /** Real call — GET /getCuriosityAttempt?id=<id>&mode=preview. `id` is the real
   *  activity id (e.g. Activity Wall's `activity_id` for feature_id 44). */
  getAttemptPreview: (id: number): Promise<CuriosityAttemptPreview> =>
    be
      .get<Envelope<CuriosityAttemptPreview>>('/getCuriosityAttempt', {
        params: { id, mode: 'preview' },
      })
      .then((res) => res.data),

  /** Real call — GET /getCuriosityAttempt?id=<id>&mode=live. Anchors the timer
   *  and flips the assessment to writing. */
  getAttemptLive: (id: number): Promise<CuriosityAttemptLive> =>
    be
      .get<Envelope<CuriosityAttemptLive>>('/getCuriosityAttempt', {
        params: { id, mode: 'live' },
      })
      .then((res) => res.data),

  /** Real call — POST /gradeCuriosityQuestion. Blocks until scored (~2-6s).
   *  422/409/503 in-body errors surface as a thrown ApiError (see @core/api
   *  client's response interceptor) — the caller switches on `error.status`. */
  gradeQuestion: (id: number, question: string): Promise<CuriosityGradedQuestion> =>
    be
      .post<
        Envelope<CuriosityGradedQuestion>
      >('/gradeCuriosityQuestion', { id, question }, GRADE_TIMEOUT)
      .then((res) => res.data),

  /** Real call — POST /submitCuriosity. Ends the attempt and generates the
   *  coach takeaway server-side; `data.already` is set instead of
   *  `questions_submitted` on a repeat submit. */
  submitCuriosity: (id: number, reason: CuriositySubmitReason): Promise<CuriositySubmitResult> =>
    be
      .post<Envelope<CuriositySubmitResult>>('/submitCuriosity', { id, reason })
      .then((res) => res.data),

  /** Real call — GET /getCuriosityResults?id=<id>. Coaching (`nudge`/
   *  `stronger_rewrite`/`coach_takeaway`) is revealed only here. */
  getResults: (id: number): Promise<CuriosityResults> =>
    be
      .get<Envelope<CuriosityResults>>('/getCuriosityResults', { params: { id } })
      .then((res) => res.data),
};
