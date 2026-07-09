// Live Survey data model (fake — no API yet). Mirrors the prototype's SURVEY shape.

/** The nine question renderers the prototype supports. */
export type SurveyKind =
  | 'mcq-single'
  | 'mcq-multi'
  | 'yes-no'
  | 'rating-5'
  | 'likert-5'
  | 'emoji'
  | 'nps'
  | 'word-cloud'
  | 'short-text';

/** A word in a word-cloud question / result (`you` marks the student's own word). */
export interface SurveyWord {
  t: string;
  n: number;
  you?: boolean;
}

export interface SurveyQuestion {
  id: string;
  kind: SurveyKind;
  prompt: string;
  /** how long this question stays live before it auto-locks + advances */
  seconds: number;
  /** mcq-single / mcq-multi option labels */
  options?: string[];
  /** live class distribution (counts per option/bucket) shown in the results */
  dist?: number[];
  /** word-cloud seed words */
  words?: SurveyWord[];
  /** short-text anonymous sample answers */
  samples?: string[];
  /** word-cloud / short-text input placeholder */
  placeholder?: string;
  /** rating-5 end labels */
  labelMin?: string;
  labelMax?: string;
  /** when true, the student's answer is counted but results stay hidden */
  hideResults?: boolean;
}

export interface Survey {
  id: string;
  title: string;
  course: string;
  faculty: string;
  code: string;
  anonymous: boolean;
  revealResults: boolean;
  joined: number;
  total: number;
  questions: SurveyQuestion[];
}

/** Phase machine, 1:1 with the prototype's LiveSurveyPage. */
export type SurveyPhase = 'code' | 'lobby' | 'live' | 'done';

/** `known` = already joined (straight to lobby); `cold` = join by code first. */
export type SurveyEntry = 'known' | 'cold';

/** A single answer: option index, multi indices, or free text (null = unanswered). */
export type SurveyAnswer = number | number[] | string | null;

export type LiveSurveyStackParamList = {
  LiveSurveyHome: { entry?: SurveyEntry } | undefined;
};
