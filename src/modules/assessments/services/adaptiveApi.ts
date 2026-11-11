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

// Handoff §2.3: `device` is the platform CLASS ('web' | 'mobile'); the model + OS go in details.
const DEVICE = 'mobile';
const DEVICE_DETAILS =
  `${Constants.deviceName ?? 'device'}; ${Platform.OS} ${String(Platform.Version)}; EdwiselyStudent`.slice(
    0,
    200,
  );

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
  date_of_expiry?: string; // the adaptive host's name for the end-time cap (used when doe is absent)
  // Fresh start → exactly one (the first question). RESUME → every already-served question IN ORDER,
  // each option carrying selected_option (1 = the student's saved choice); the trailing unanswered
  // one is the current frontier.
  questions?: AdaQuestionDTO[];
  resume_test?: number; // 1 = an in-progress attempt is being resumed
  remaining_test_duration?: number; // SECONDS left on a resumed attempt (vs the full `timelimit`)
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
  tab_switches_allowed?: number; // top-level limit — fallback when `proctoring` is null
}
interface AdaSubmitQDTO {
  status?: number;
  message?: string;
  // Response shapes observed:
  //   • array   → { questions: [q] }                          (q carries its own options)
  //   • singular→ { question: {...}, options: [...] }         (options split out at top level)
  //   • no-change→ { question: null, options: [], message: "Same option selected again … no theta change" }
  // A re-submit of an already-answered question with the SAME option yields the no-change form —
  // question is null, so NO new question is generated (not an end-of-test signal).
  questions?: AdaQuestionDTO[];
  question?: AdaQuestionDTO | null;
  options?: AdaOptionDTO[];
}
interface AdaSubmitFinalDTO {
  status?: number;
  // The handoff returns these at the TOP level; `data` is the older nested shape (kept as fallback).
  submission_id?: string;
  submitted_questions_count?: number;
  test_submission_type?: number;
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
  img?: string; // option_img URL ('' → undefined)
}
export interface AdaptiveQ {
  id: number;
  name: string;
  fieldType: 1 | 2 | 3; // 1 SCQ · 2 MSQ (multi-select) · 3 Numeric (not handled yet)
  marks: number;
  negativeMarks: number;
  topicCode: string;
  bloomsLevel: string;
  sectionId: number;
  options: AdaptiveOption[];
  /** Option ids the student already chose for this question (from selected_option === 1). Populated
   *  on resume so a previously-answered question shows its selection; [] for a fresh question. */
  selectedOptionIds: number[];
  isAiPicker: boolean; // true → served from the local fallback bank ("Fallback" badge)
  mathType: number;
  questionImg?: string;
}
export interface AdaptiveInit {
  testId: number;
  name: string;
  subjectName: string;
  durationSec: number; // time remaining, SECONDS (remaining_test_duration on resume, else timelimit)
  doe: string | null; // end-time cap (min(remaining, time-until-doe)); null → no cap
  first: AdaptiveQ | null;
  /** Every already-served question IN ORDER — one on a fresh start, the full answered set on resume.
   *  Each carries its restored `selectedOptionIds`; the last element is the current frontier. */
  questions: AdaptiveQ[];
  resume: boolean; // true when the backend returned an in-progress attempt (resume_test === 1)
  /** Server message — shown when `questions` is empty (200 "No questions available yet"). */
  message: string;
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

/** Handoff §6 `action_type`: 1 Next · 2 final submission · 3 save / jump (no new question) ·
 *  4 Previous. `next` is derived: 1 only for action_type 1 — the backend serves a new question
 *  only then. (4 is defined but not sent: the handoff notes it can make the backend append an
 *  extra question, so Previous/jump save an edited answer with 3 instead.) */
export type AdaptiveActionType = 1 | 2 | 3 | 4;

/** One answer's structured input — the runner supplies this; the api builds the wire row. */
export interface AdaptiveAnswer {
  actionType: AdaptiveActionType;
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
  options: (q.test_questions_options ?? []).map((o) => ({
    id: o.id,
    name: o.name ?? '',
    img: o.option_img || undefined,
  })),
  selectedOptionIds: (q.test_questions_options ?? [])
    .filter((o) => o.selected_option === 1)
    .map((o) => o.id),
  isAiPicker: (q.is_ai_picker ?? 0) === 1,
  mathType: q.math_type ?? 1,
  questionImg: q.question_img || undefined,
});

const mapInit = (d: AdaInitDTO): AdaptiveInit => {
  // All served questions, in order (fresh start → 1; resume → the full answered set + the current).
  const questions = (d.questions ?? []).map(mapQuestion);
  return {
    testId: d.test_id,
    name: d.name ?? '',
    subjectName: d.subject_name ?? '',
    // Resume sends the time LEFT; fresh start uses the full timelimit. Both already SECONDS.
    durationSec: d.remaining_test_duration ?? d.timelimit ?? 0,
    doe: d.doe ?? d.date_of_expiry ?? null,
    first: questions[0] ?? null,
    questions,
    resume: (d.resume_test ?? 0) === 1,
    message: d.message ?? '',
    bank: Object.fromEntries(
      Object.entries(d.default_questions ?? {}).map(([k, arr]) => [
        k,
        (arr ?? []).map(mapQuestion),
      ]),
    ),
    proctoring: {
      // Defaults to MONITORED / unlimited until the backend sends the config (mirrors objective).
      tabMonitored: !d.proctoring?.disable_tab_switch,
      // Top-level tab_switches_allowed is the fallback when `proctoring` is absent (handoff §4).
      tabSwitchThreshold: Math.max(
        0,
        d.proctoring?.tab_switch_threshold ?? d.tab_switches_allowed ?? 0,
      ),
      forceFullscreen: d.proctoring?.force_fullscreen === 1,
      disableCopyPaste: d.proctoring?.disable_copy_paste === 1,
      mode: d.proctoring?.mode ?? '',
    },
    proctorEventIds: (d.proctoring_events ?? []).reduce<Record<string, number>>((acc, e) => {
      if (e?.event_code) acc[e.event_code] = e.id;
      return acc;
    }, {}),
  };
};

// question_answers[0] wire row — shared by Next / save / final. `next` follows action_type.
// timetaken is a JSON string [[start, end, secs]] (handoff §5d), timestamps in IST.
const answerRow = (a: AdaptiveAnswer): Record<string, unknown> => ({
  question_id: a.questionId,
  timetaken: JSON.stringify([[istFmt(a.startedTimeMs), istNow(), a.totalTimetaken]]),
  screenshot: 0,
  isBookMarked: false,
  action_type: a.actionType,
  field_type: a.fieldType,
  question_section_id: a.sectionId,
  question_section_marks: a.sectionMarks,
  started_time: istFmt(a.startedTimeMs),
  option_order: 0,
  total_timetaken: a.totalTimetaken,
  internet_speed: 0,
  question_option_id: a.optionIds,
  is_ai_picker: a.isAiPicker ? 1 : 0,
  next: a.actionType === 1 ? 1 : 0,
});

export const adaptiveApi = {
  /** 1 — init the session: first question + fallback bank + meta. */
  getTest: (testId: number): Promise<AdaptiveInit> =>
    adaptive
      .get<AdaInitDTO>('/adaptiveGetTest', { params: { test_id: testId } })
      .then((res) => safeMap('init', () => mapInit(res))),

  /** 2 — submit the current answer (action_type 1 = Next) and fetch the next question. 4.5s
   *  timeout → caller falls back to the local bank. `noMore` when the engine returns no questions.
   *  `silentOffline`: an offline/transport failure must reach the runner's fallback catch (which
   *  serves a local bank question, like the webapp) WITHOUT the shared "No internet" alert — the
   *  fallback is the user-facing response here, not a popup. */
  submitQuestion: (testId: number, a: AdaptiveAnswer): Promise<AdaptiveAdvance> =>
    adaptive
      .post<AdaSubmitQDTO>(
        '/adaptiveMcqQuestionSubmission',
        {
          questionnaire_id: testId,
          question_answers: [answerRow({ ...a, actionType: 1 })],
          total_timetaken: a.totalTimetaken,
        },
        { timeout: 4500, silentOffline: true },
      )
      .then((res) => {
        // Accept both the array shape and the singular { question, options } shape. For the singular
        // form, fold the split-out `options` into the question's `test_questions_options` (unless the
        // question already carries them) so mapQuestion sees a normal question. `question: null`
        // (no-theta-change re-submit) yields no next question — the runner continues from the cache.
        const fromArray = (res.questions ?? [])[0] ?? null;
        const singular = res.question
          ? {
              ...res.question,
              test_questions_options: res.question.test_questions_options ?? res.options,
            }
          : null;
        const dto = fromArray ?? singular;
        return { next: dto ? mapQuestion(dto) : null, noMore: dto == null };
      }),

  /** 2b — save an answer WITHOUT advancing (action_type 3, next 0): an edited earlier question the
   *  student is leaving via Previous / a jump (handoff Flows 6 + 18). The backend records it (theta
   *  re-computed on a changed option) and returns `question: null` — nothing to map. */
  saveAnswer: (testId: number, a: AdaptiveAnswer): Promise<void> =>
    adaptive
      .post<AdaSubmitQDTO>('/adaptiveMcqQuestionSubmission', {
        questionnaire_id: testId,
        question_answers: [answerRow({ ...a, actionType: 3 })],
        total_timetaken: a.totalTimetaken,
      })
      .then(() => undefined),

  /** 3 — final submission. `a` is the last answer not yet sent via Next (action_type 2) or null —
   *  `question_answers` is optional (handoff §2.3). Returns the submission id + recorded count. */
  submitTestFinal: (
    testId: number,
    a: AdaptiveAnswer | null,
    submissionType: number, // 1 timeout · 2 interruption · 3 manual · 4 tab-switch · 5 faculty
    reason: string,
  ): Promise<AdaptiveSubmitResult> =>
    adaptive
      .post<AdaSubmitFinalDTO>('/adaptiveMcqTestSubmission', {
        questionnaire_id: testId,
        ...(a ? { question_answers: [answerRow({ ...a, actionType: 2 })] } : {}),
        test_submission_type: submissionType,
        device: DEVICE,
        device_details: DEVICE_DETAILS,
        reason,
      })
      .then((res) => ({
        submissionId: res.submission_id ?? res.data?.submission_id ?? '',
        submittedCount: res.submitted_questions_count ?? res.data?.submitted_questions_count ?? 0,
      })),

  /** 4 — proctoring tab-switch log (fire-and-forget; adaptive host, is_adaptive: 1). */
  logTabSwitch: (testId: number): Promise<unknown> =>
    adaptive.post('/logTabSwitch', { questionnaire_id: testId, is_adaptive: 1 }),
};
