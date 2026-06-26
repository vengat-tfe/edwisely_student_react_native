// Live Interactive Teaching data model (fake — no API yet). Mirrors the
// prototype's SURVEY (live poll) and LESSON (graded concept check) objects.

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

export type LiveInteractiveTeachingStackParamList = {
  // Code / QR entry (pushed from the dashboard "Join Code" tile).
  JoinSession: undefined;
  // Survey: wait (lobby) → live questions + "done" (all internal to SurveyLive).
  SurveyLobby: undefined;
  SurveyLive: undefined;
  // Lesson: wait (lobby, picks reveal mode) → live questions + results.
  LessonLobby: undefined;
  LessonLive: { reveal?: LessonRevealMode } | undefined;
};
