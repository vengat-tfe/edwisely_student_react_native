// Adaptive (IRT) assessment endpoints — adaptive-assessment-api-handoff. A SEPARATE
// Lambda host from objective; the stage (test/prod) comes from environments.ts
// (env.environment.appEnvironment), bound via apiFor(...) so the Bearer token + in-body
// error → ApiError + global offline handling all apply. The engine serves ONE question at
// a time (forward-only); the frontend only ever holds the current question + a fallback
// bank. DTO→VM mapping happens here so the runner/screen stay thin.
import { Platform } from 'react-native';
import Constants from 'expo-constants';

import { apiFor } from '@core/api';
import { env } from '@core/config/env';
import { logger } from '@core/utils';

// Adaptive Lambda gateway; stage = env.environment.appEnvironment (test/prod). Fallback
// base in the handoff is `…/test`, which this reproduces for the test stage.
const adaptive = apiFor(
  `https://g5yrbrzz1i.execute-api.ap-south-1.amazonaws.com/${env.environment.appEnvironment}`,
);

const DEVICE = Constants.deviceName ?? Platform.OS;
const DEVICE_DETAILS = `${Platform.OS} ${String(Platform.Version)}; EdwiselyStudent`.slice(0, 120);

// IST "YYYY-MM-DD HH:MM:SS" without Intl (Hermes lacks reliable timeZone support): shift the
// epoch by +5:30 and read the UTC wall-clock, which then equals IST wall-clock.
export const istFmt = (ms: number): string =>
  new Date(ms + 5.5 * 3600_000).toISOString().slice(0, 19).replace('T', ' ');
export const istNow = (): string => istFmt(Date.now());

const safeMap = <T>(label: string, fn: () => T): T => {
  try {
    return fn();
  } catch (err) {
    logger.error(err, { label: `adaptive:${label}` });
    throw err;
  }
};

// ── wire DTOs (handoff shapes) ──
interface AdaOptionDTO {
  id: number;
  name?: string;
  selected_option?: number;
  media?: number;
  option_img?: string;
}
interface AdaQuestionDTO {
  id: number;
  name?: string;
  field_type?: 1 | 2 | 3;
  marks?: number;
  negative_marks?: number;
  topic_code?: string;
  blooms_level?: string;
  test_questions_options?: AdaOptionDTO[];
  media?: number;
  question_img?: string;
  math_type?: 1 | 2;
  section_id?: number;
  index?: number;
  is_ai_picker?: 0 | 1;
}
interface AdaInitDTO {
  status?: number;
  message?: string;
  test_id: number;
  name?: string;
  description?: string;
  timelimit?: number; // SECONDS (same as objective/activity-wall time_limit — NOT minutes)
  subject_name?: string;
  start_time?: string;
  expiry_date?: string;
  doe?: string | null; // end-time cap ("YYYY-MM-DD HH:mm:ss"), like objective
  questions?: AdaQuestionDTO[]; // exactly one — the first question
  default_questions?: Record<string, AdaQuestionDTO[]>;
  // Proctoring config — same shape as objective's getObjectiveTestDetails.proctoring. Optional
  // (the adaptive backend is adding it); until then everything defaults to monitored/unlimited.
  proctoring?: {
    disable_tab_switch?: number | boolean;
    tab_switch_threshold?: number;
    force_fullscreen?: number;
    disable_copy_paste?: number;
    mode?: string;
  };
  proctoring_events?: { event_code: string; id: number }[];
}
interface AdaSubmitQDTO {
  status?: number;
  message?: string;
  questions?: AdaQuestionDTO[]; // next question, or [] when none remain
}
interface AdaSubmitFinalDTO {
  status?: number;
  data?: {
    submission_id?: string;
    submitted_questions_count?: number;
    test_submission_type?: number;
  };
}

// ── view models (what the runner/screen consume) ──
export interface AdaptiveOption {
  id: number;
  name: string;
}
export interface AdaptiveQ {
  id: number;
  name: string;
  fieldType: 1 | 2 | 3; // 1 SCQ · 2 MCQ · 3 Numeric (SCQ handled for now)
  marks: number;
  negativeMarks: number;
  topicCode: string;
  bloomsLevel: string;
  sectionId: number;
  options: AdaptiveOption[];
  isAiPicker: boolean; // true → served from the local fallback bank ("Fallback" badge)
  mathType: number;
  questionImg?: string;
}
export interface AdaptiveInit {
  testId: number;
  name: string;
  subjectName: string;
  durationSec: number; // whole-test time limit, SECONDS
  doe: string | null; // end-time cap (min(remaining, time-until-doe)); null → no cap
  first: AdaptiveQ | null;
  bank: Record<string, AdaptiveQ[]>; // default_questions, keyed by topic_code
  /** Resolved proctoring controls (mirrors objective). Drives the exam-guard + tab-switch. */
  proctoring: {
    tabMonitored: boolean; // !disable_tab_switch
    tabSwitchThreshold: number; // allowed switches (auto-submit on N+1); 0 = unlimited
    forceFullscreen: boolean;
    disableCopyPaste: boolean;
    mode: string;
  };
  /** proctoring_events catalog mapped event_code → id (for a future recordProctorAction). */
  proctorEventIds: Record<string, number>;
}
/** Result of a submit-and-advance: the next question, or null when the engine has none. */
export interface AdaptiveAdvance {
  next: AdaptiveQ | null;
  noMore: boolean;
}
export interface AdaptiveSubmitResult {
  submissionId: string;
  submittedCount: number;
}

/** One answer's structured input — the runner supplies this; the api builds the wire row. */
export interface AdaptiveAnswer {
  questionId: number;
  fieldType: number;
  sectionId: number;
  sectionMarks: number;
  optionIds: number[]; // selected option ids ([] = skipped)
  startedTimeMs: number; // when the question was first shown
  totalTimetaken: number; // seconds spent on this question
  isAiPicker: boolean;
}

const mapQuestion = (q: AdaQuestionDTO): AdaptiveQ => ({
  id: q.id,
  name: q.name ?? '',
  fieldType: (q.field_type ?? 1) as 1 | 2 | 3,
  marks: q.marks ?? 0,
  negativeMarks: q.negative_marks ?? 0,
  topicCode: q.topic_code ?? '',
  bloomsLevel: q.blooms_level ?? '',
  sectionId: q.section_id ?? 0,
  options: (q.test_questions_options ?? []).map((o) => ({ id: o.id, name: o.name ?? '' })),
  isAiPicker: (q.is_ai_picker ?? 0) === 1,
  mathType: q.math_type ?? 1,
  questionImg: q.question_img || undefined,
});

const mapInit = (d: AdaInitDTO): AdaptiveInit => ({
  testId: d.test_id,
  name: d.name ?? '',
  subjectName: d.subject_name ?? '',
  durationSec: d.timelimit ?? 0, // already SECONDS from the API (was wrongly ×60 as if minutes)
  doe: d.doe ?? null,
  first: (d.questions ?? []).map(mapQuestion)[0] ?? null,
  bank: Object.fromEntries(
    Object.entries(d.default_questions ?? {}).map(([k, arr]) => [k, (arr ?? []).map(mapQuestion)]),
  ),
  proctoring: {
    // Defaults to MONITORED / unlimited until the backend sends the config (mirrors objective).
    tabMonitored: !d.proctoring?.disable_tab_switch,
    tabSwitchThreshold: d.proctoring?.tab_switch_threshold ?? 0,
    forceFullscreen: d.proctoring?.force_fullscreen === 1,
    disableCopyPaste: d.proctoring?.disable_copy_paste === 1,
    mode: d.proctoring?.mode ?? '',
  },
  proctorEventIds: (d.proctoring_events ?? []).reduce<Record<string, number>>((acc, e) => {
    if (e?.event_code) acc[e.event_code] = e.id;
    return acc;
  }, {}),
});

// question_answers[0] wire row — shared by advance (next:1) and final (next:0).
const answerRow = (a: AdaptiveAnswer, next: 0 | 1): Record<string, unknown> => ({
  question_id: a.questionId,
  timetaken: istNow(),
  screenshot: 0,
  isBookMarked: false,
  action_type: a.optionIds.length > 0 ? 1 : 0, // 1 answered · 0 skipped
  field_type: a.fieldType,
  question_section_id: a.sectionId,
  question_section_marks: a.sectionMarks,
  started_time: istFmt(a.startedTimeMs),
  option_order: 0,
  total_timetaken: a.totalTimetaken,
  internet_speed: 0,
  question_option_id: a.optionIds,
  is_ai_picker: a.isAiPicker ? 1 : 0,
  next,
});

export const adaptiveApi = {
  /** 1 — init the session: first question + fallback bank + meta. */
  getTest: (testId: number): Promise<AdaptiveInit> =>
    adaptive
      .get<AdaInitDTO>('/adaptiveGetTest', { params: { test_id: testId } })
      .then((res) => safeMap('init', () => mapInit(res))),

  /** 2 — submit the current answer and fetch the next question. 4.5s timeout → caller
   *  falls back to the local bank. `noMore` when the engine returns no questions. */
  submitQuestion: (testId: number, a: AdaptiveAnswer): Promise<AdaptiveAdvance> =>
    adaptive
      .post<AdaSubmitQDTO>(
        '/adaptiveMcqQuestionSubmission',
        {
          questionnaire_id: testId,
          question_answers: [answerRow(a, 1)],
          total_timetaken: a.totalTimetaken,
        },
        { timeout: 4500 },
      )
      .then((res) => {
        const qs = (res.questions ?? []).map(mapQuestion);
        return { next: qs[0] ?? null, noMore: qs.length === 0 };
      }),

  /** 3 — final submission. Returns the submission id + recorded count. */
  submitTestFinal: (
    testId: number,
    a: AdaptiveAnswer,
    submissionType: number, // 1 timeout · 2 back · 3 manual · 4 tab-switch
    reason: string,
  ): Promise<AdaptiveSubmitResult> =>
    adaptive
      .post<AdaSubmitFinalDTO>('/adaptiveMcqTestSubmission', {
        questionnaire_id: testId,
        question_answers: [answerRow(a, 0)],
        test_submission_type: submissionType,
        device: DEVICE,
        device_details: DEVICE_DETAILS,
        reason,
      })
      .then((res) => ({
        submissionId: res.data?.submission_id ?? '',
        submittedCount: res.data?.submitted_questions_count ?? 0,
      })),

  /** 4 — proctoring tab-switch log (fire-and-forget; adaptive host, is_adaptive: 1). */
  logTabSwitch: (testId: number): Promise<unknown> =>
    adaptive.post('/logTabSwitch', { questionnaire_id: testId, is_adaptive: 1 }),
};
