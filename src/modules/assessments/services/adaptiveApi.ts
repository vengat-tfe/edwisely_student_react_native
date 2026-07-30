// Adaptive assessment RESULTS (MOB_012). Mirrors the web app, which routes adaptive
// "View Results" to `/assessment/adaptive/{test_id}` and calls `GET /adaptiveGetTest?test_id=`
// on this gateway host. Same `apiFor` seam as objectiveApi → Bearer token + offline/error
// handling still apply.
//
// ⚠️ The rich AdaptiveResultsScreen (ability model / topics / bloom's / …) is NOT wired to
// this response yet: it needs a COMPLETED adaptive test to map the success shape against, and
// none exist in the current account (every adaptive test returns "Test not found" on the web
// too). So for now the flow fetches the real endpoint and shows the real title + a graceful
// "Test not found" / "not available" state — exactly what the web shows for these empty tests.
// Wiring the full breakdown is a follow-up once a real adaptiveGetTest success payload is known.
import { apiFor } from '@core/api';
import { env } from '@core/config/env';

const adaptiveHost = apiFor(
  `https://g5yrbrzz1i.execute-api.ap-south-1.amazonaws.com/${env.environment.appEnvironment}`,
);

/** What the screen consumes: whether the backend has a result for this test, and its title. */
export interface AdaptiveResultInfo {
  found: boolean;
  title: string;
  raw: unknown;
}

interface AdaptiveEnvelope {
  status?: number;
  message?: string;
  data?: Record<string, unknown> | null;
}

// ── Taking a real adaptive assessment (feature_id 32). Traced from the web app, which
// routes "Start Test" to /assessment/adaptive/{test_id} and drives the flow with two
// endpoints on THIS host. Both responses are UNWRAPPED (fields at the top level, not
// under `data`) — same shape as getObjectiveTestQuestions. ──

/** One MCQ option as the backend returns it (`is_answer` is present but NOT used to grade
 *  during the test — the server scores each submission). */
export interface AdaptiveOptionDTO {
  id: number;
  name: string;
  option_img?: string;
}

/** One adaptive question. `field_type`/`blooms_level` echoed back on submit. */
export interface AdaptiveQuestionDTO {
  id: number;
  name: string;
  field_type?: number;
  blooms_level?: string;
  question_img?: string;
  test_questions_options: AdaptiveOptionDTO[];
}

/** GET /adaptiveGetTest?test_id= — the test metadata + the FIRST question. */
interface AdaptiveTestDTO {
  status?: number;
  message?: string;
  test_id?: number;
  name?: string;
  /** seconds. */
  timelimit?: number;
  questions?: AdaptiveQuestionDTO[];
}

/** POST /adaptiveMcqQuestionSubmission — the server returns the NEXT question(s) (adaptive),
 *  or an empty list once the test is complete. */
interface AdaptiveSubmitDTO {
  status?: number;
  questions?: AdaptiveQuestionDTO[];
}

/** Loaded test the runner drives off. */
export interface AdaptiveTestLoad {
  testId: number;
  name: string;
  /** seconds; 0 when the backend omits a limit. */
  timelimit: number;
  questions: AdaptiveQuestionDTO[];
}

export interface SubmitAdaptiveMcqInput {
  testId: number;
  questionId: number;
  /** the picked option id(s); empty = skipped. */
  optionIds: number[];
  /** ISO-ish "YYYY-MM-DD HH:MM:SS" — when this question was shown. */
  startedTime: string;
  /** ISO-ish "YYYY-MM-DD HH:MM:SS" — now. */
  answeredTime: string;
  fieldType: number;
  /** whole-test seconds so far. */
  totalTimeTaken: number;
}

export const adaptiveApi = {
  /** GET /adaptiveGetTest?test_id= — the web's adaptive-results endpoint. Returns
   *  `found:false` (mirroring the web's "Test not found") when the backend has no data. */
  getTest: (testId: number): Promise<AdaptiveResultInfo> =>
    adaptiveHost
      .get<AdaptiveEnvelope>('/adaptiveGetTest', { params: { test_id: testId } })
      .then((res) => {
        const data = res?.data ?? null;
        const msg = (res?.message ?? '').toLowerCase();
        const found = !!data && Object.keys(data).length > 0 && !msg.includes('not found');
        const title =
          (data?.name as string) || (data?.test_name as string) || (data?.title as string) || '';
        return { found, title, raw: data };
      }),

  /** GET /adaptiveGetTest?test_id= — load a real adaptive assessment for TAKING (metadata
   *  + the first question). Unwrapped payload (fields at the top level). */
  loadTest: (testId: number): Promise<AdaptiveTestLoad> =>
    adaptiveHost
      .get<AdaptiveTestDTO>('/adaptiveGetTest', { params: { test_id: testId } })
      .then((res) => ({
        testId: res?.test_id ?? testId,
        name: res?.name ?? '',
        timelimit: res?.timelimit ?? 0,
        questions: res?.questions ?? [],
      })),

  /** POST /adaptiveMcqQuestionSubmission — submit the current answer; the response carries
   *  the next adaptive question (empty `questions` ⇒ the test is complete). */
  submitMcq: (input: SubmitAdaptiveMcqInput): Promise<AdaptiveQuestionDTO[]> =>
    adaptiveHost
      .post<AdaptiveSubmitDTO>('/adaptiveMcqQuestionSubmission', {
        questionnaire_id: input.testId,
        total_timetaken: input.totalTimeTaken,
        question_answers: [
          {
            question_id: input.questionId,
            question_option_id: input.optionIds,
            started_time: input.startedTime,
            timetaken: input.answeredTime,
            total_timetaken: input.totalTimeTaken,
            action_type: 1,
            field_type: input.fieldType,
            option_order: 0,
            screenshot: 0,
            internet_speed: 0,
            is_ai_picker: 0,
            isBookMarked: false,
            next: 1,
          },
        ],
      })
      .then((res) => res?.questions ?? []),
};
