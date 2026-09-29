// Live Interactive Teaching data model. The SURVEY/LESSON prototype types below back the UI;
// the real backend (Firestore + REST) contracts live in ./services/liveTypes.ts.
import type { LiveStudentDoc } from './services/liveTypes';

/* ── Live survey (anonymous poll) ── */
export type SurveyQuestionKind =
  | 'mcq-single'
  | 'mcq-multi'
  | 'yes-no'
  | 'rating-5'
  | 'likert-5'
  | 'emoji'
  | 'nps'
  | 'word-cloud'
  | 'short-text';

export interface WordCloudWord {
  t: string;
  n: number;
  /** true when this entry is the student's own contribution */
  you?: boolean;
}

export interface SurveyQuestion {
  id: string;
  kind: SurveyQuestionKind;
  prompt: string;
  /** host-driven countdown for this question, in seconds */
  seconds: number;
  /** option labels (mcq-single / mcq-multi) */
  options?: string[];
  /** class response distribution (one bucket per option / scale point) */
  dist?: number[];
  /** rating-5 endpoint labels */
  labelMin?: string;
  labelMax?: string;
  /** word-cloud seed words */
  words?: WordCloudWord[];
  /** short-text placeholder */
  placeholder?: string;
  /** short-text sample peer answers shown after submit */
  samples?: string[];
  /** when true, results stay hidden for this question even if the survey reveals */
  hideResults?: boolean;
}

export interface SurveySession {
  id: string;
  title: string;
  course: string;
  faculty: string;
  code: string;
  anonymous: boolean;
  /** whether class results are shown to students live after each lock */
  revealResults: boolean;
  joined: number;
  total: number;
  questions: SurveyQuestion[];
}

/** A student's answer to a survey question. */
export type SurveyAnswer = number | number[] | string | null;

/* ── Live graded lesson (concept check) ── */
export type LessonQuestionKind = 'mcq-single' | 'true-false' | 'mcq-multi' | 'numeric';
/** 'immediate' = reveal right/wrong after each question; 'end' = only on results. */
export type LessonRevealMode = 'immediate' | 'end';

export interface LessonQuestion {
  id: string;
  kind: LessonQuestionKind;
  topic: string;
  bloom: string;
  prompt: string;
  points: number;
  seconds: number;
  explain: string;
  /** option labels (mcq-single / mcq-multi) */
  options?: string[];
  /** correct index (mcq-single / true-false) or indices (mcq-multi) */
  correct?: number | number[];
  /** correct value (numeric) */
  answer?: string;
  /** class response distribution, or null when not shown */
  dist?: number[] | null;
}

export interface LessonSession {
  id: string;
  title: string;
  course: string;
  faculty: string;
  code: string;
  revealMode: LessonRevealMode;
  participants: number;
  questions: LessonQuestion[];
}

/** A student's answer to a lesson question. */
export type LessonAnswer = number | number[] | string | null;

/**
 * Validated live session carried from JoinSession into the lobby/live screens (built from the
 * `validateCode` REST response). `student` seeds the Firestore participation + status writes.
 */
export interface LiveJoinParams {
  testId: number;
  code: string;
  studentId: number;
  title: string;
  testType: number; // 1 = assessment · 2 = survey
  /** `reveal_correct` from validateCode ('each-question' | 'on-end' | …). Enables the per-question
   *  reveal when 'each-question' (OR when metadata `auto_result === 1`). */
  revealCorrect: string;
  /** `pacing_mode` from validateCode ('faculty-paced' | 'auto-paced'). 'auto-paced' = questions
   *  advance automatically (no human faculty), so the between-questions copy must not say "waiting
   *  for your faculty". Advancement is still Firestore-driven — the student stays a listener. */
  pacingMode: string;
  /** `audience_mode` from validateCode ('roster' | 'open' | 'hybrid'). The lobby "N joined" count is
   *  now shown in every mode (LIT-S-004). */
  audienceMode: string;
  /** Faculty-authored session description from validateCode (LIT-S-006). Shown in the lobby when the
   *  backend returns it; optional/empty otherwise. */
  description?: string;
  student: LiveStudentDoc;
}

export type LiveInteractiveTeachingStackParamList = {
  // Code / QR entry (pushed from the dashboard "Join Code" tile). An optional `code` (e.g. deep-
  // linked from a Live task in the Activity Wall / Course) auto-joins that session on mount.
  JoinSession: { code?: string } | undefined;
  // Survey: wait (lobby) → live questions + "done".
  SurveyLobby: LiveJoinParams;
  SurveyLive: LiveJoinParams;
  // Lesson (assessment): wait (lobby) → live questions → results.
  LessonLobby: LiveJoinParams;
  LessonLive: LiveJoinParams;
  // Completed-session results, deep-linked from the Activity Wall "View Results" (feature 2).
  // Standalone — fetches getLiveAssessmentResult by test_id (= the wall's activity_id); no live
  // code / lobby / Firestore needed since the session is already over.
  LessonResult: { testId: number; title: string };
};
