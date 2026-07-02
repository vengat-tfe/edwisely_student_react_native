// Objective test endpoints (OBJECTIVE_TEST_API_HANDOFF). Three separate API-gateway
// hosts, each with /test (staging) + /prod (production) stages — bound via
// apiFor(pickByEnv(...)) so the Bearer token + in-body-error → ApiError + global
// offline/error handling still apply (modules never touch raw axios). DTO→VM mapping
// happens here so screens stay thin; mappers are null-safe (they run inside the
// query promise chain — a raw throw would surface as a confusing "unknown" error).
import { Platform } from 'react-native';
import Constants from 'expo-constants';

import { apiFor } from '@core/api';
import { pickByEnv } from '@core/config/env';

import type {
  ObjAnswerPayload,
  ObjDetailsDTO,
  ObjEnvelope,
  ObjQuestionDTO,
  ObjQuestionsDTO,
  ObjQuestionsVM,
  ObjSubmitResponseDTO,
  ObjTabSwitchDTO,
  ObjTestVM,
} from '../types';

// One gateway host, both stages. Endpoint paths are relative to this base.
const host = (id: string) =>
  apiFor(
    pickByEnv({
      staging: `https://${id}.execute-api.ap-south-1.amazonaws.com/test`,
      production: `https://${id}.execute-api.ap-south-1.amazonaws.com/prod`,
    }),
  );

const core = host('3zvffaau81'); // details · questions · per-answer save
const submissionHost = host('q6wjgn02f4'); // final submission
const tabswitchHost = host('w6roc55k78'); // tab-switch log

// Mobile device values sent to the session/submission endpoints (web uses '2'/browser).
const DEVICE = Constants.deviceName ?? Platform.OS;
const DEVICE_DETAILS = `${Platform.OS} ${String(Platform.Version)}; EdwiselyStudent`;

/** Runs a mapper; if it throws, log WHICH mapper + the raw error before rethrowing —
 *  otherwise a mapper TypeError surfaces only as "errors.unknown". */
const safeMap = <T>(label: string, fn: () => T): T => {
  try {
    return fn();
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error(`[objective:${label}] mapping failed`, e);
    throw e;
  }
};

// ── mappers (null-safe) ──────────────────────────────────────────────────────
const mapDetails = (d: ObjDetailsDTO): ObjTestVM => ({
  testId: d?.test_id ?? 0,
  title: d?.name ?? '',
  subject: d?.subject_name ?? '',
  faculty: d?.faculty_name ?? '',
  description: d?.description ?? '',
  durationSec: d?.effective_timelimit ?? d?.timelimit ?? 0,
  remainingSec: d?.remaining_test_duration ?? d?.effective_timelimit ?? 0,
  totalMarks: d?.total_marks ?? 0,
  totalQuestions: d?.total_questions ?? 0,
  attempts: Number(d?.attempts ?? 1) || 1,
  testStatus: d?.test_status ?? '',
  studentStatus: d?.student_status ?? '',
  resume: d?.resume_test === 1,
  alreadySubmitted: d?.already_submitted === true,
  startTime: d?.start_time ?? null,
  doe: d?.doe ?? '',
  sections: (d?.sections ?? []).map((s) => ({
    id: s?.id ?? 0,
    name: s?.name ?? '',
    marks: s?.marks ?? 0,
    negativeMarks: s?.negative_marks ?? 0,
    questionCount: s?.question_count ?? s?.total_questions ?? 0,
  })),
  proctoring: {
    lockTab: d?.proctoring?.lock_tab === 1,
    forceFullscreen: d?.proctoring?.force_fullscreen === 1,
    tabSwitchThreshold: d?.proctoring?.tab_switch_threshold ?? 0,
  },
});

const mapQuestion = (q: ObjQuestionDTO): ObjQuestionsVM['questions'][number] => {
  const options = (q?.test_questions_options ?? []).map((o) => ({
    id: o?.id ?? 0,
    text: o?.name ?? '',
    image: o?.option_img || null,
  }));
  // Restore prior selection (resume): first option flagged selected_option === 1.
  const selIdx = (q?.test_questions_options ?? []).findIndex((o) => o?.selected_option === 1);
  return {
    id: q?.id ?? 0,
    text: q?.name ?? '',
    image: q?.question_img || null,
    fieldType: q?.field_type ?? 1,
    sectionId: q?.section_id ?? 0,
    sectionName: q?.section_name ?? '',
    marks: q?.marks ?? 0,
    negativeMarks: q?.negative_marks ?? 0,
    options,
    selectedIndex: selIdx >= 0 ? selIdx : null,
  };
};

const mapQuestions = (d: ObjQuestionsDTO): ObjQuestionsVM => ({
  testId: d?.test_id ?? 0,
  resume: d?.resume_test === 1,
  remainingSec: d?.remaining_test_duration ?? 0,
  totalQuestions: d?.total_questions ?? (d?.questions ?? []).length,
  // Keep the server order (already ordered by `order`).
  questions: (d?.questions ?? []).map(mapQuestion),
});

export const objectiveApi = {
  /** API 1 — pre-test overview / session state. */
  getDetails: (testId: number): Promise<ObjTestVM> =>
    core
      .get<ObjEnvelope<ObjDetailsDTO>>('/getObjectiveTestDetails', { params: { test_id: testId } })
      .then((res) => safeMap('details', () => mapDetails(res.data))),

  /** API 2 — opens the session (mints/reuses UUID) and returns questions + resume state. */
  getQuestions: (testId: number): Promise<ObjQuestionsVM> =>
    core
      .get<ObjQuestionsDTO>('/getObjectiveTestQuestions', {
        params: { test_id: testId, device_type: 1, device: DEVICE, deviceInfo: DEVICE_DETAILS },
      })
      .then((res) => safeMap('questions', () => mapQuestions(res))),

  /** API 3 — save/update a single question's answer (called on every select/change). */
  saveAnswer: (questionnaireId: number, answer: ObjAnswerPayload): Promise<unknown> =>
    core.post('/submitObjectiveQuestionAnswer', {
      questionnaire_id: questionnaireId,
      question_answers: [answer],
    }),

  /** API 4 — final submission. Adds device fields + `device: 2` per answer (frontend contract). */
  submitTest: (input: {
    questionnaireId: number;
    submissionType: number; // 1 timer · 2 interruption · 3 manual · 4 tab-switch
    answers: ObjAnswerPayload[];
    reason?: string;
  }): Promise<ObjSubmitResponseDTO> =>
    submissionHost.post<ObjSubmitResponseDTO>('/testsubmission', {
      questionnaire_id: input.questionnaireId,
      test_submission_type: input.submissionType,
      question_answers: input.answers.map((a) => ({ ...a, device: 2 })),
      device: DEVICE,
      device_details: DEVICE_DETAILS,
      reason: input.reason ?? '',
    }),

  /** API 5 — increment tab-switch counter; `allow_test === 0` ⇒ frontend force-submits. */
  logTabSwitch: (questionnaireId: number): Promise<ObjTabSwitchDTO> =>
    tabswitchHost
      .post<ObjEnvelope<ObjTabSwitchDTO>>('/logTabSwitch', {
        questionnaire_id: questionnaireId,
        is_adaptive: 0,
      })
      .then((res) => res.data),
};
