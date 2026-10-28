// Live Survey — the screen-facing model, derived from the Firestore session tree
// (see services/liveSurveyTypes.ts for the raw wire shapes).
import type { RevealResults } from './services/liveSurveyTypes';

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

/** A word in a word-cloud result (`you` marks the student's own word). */
export interface SurveyWord {
  t: string;
  n: number;
  you?: boolean;
}

export interface SurveyOption {
  id: number;
  /** plain text (HTML flattened) — for answer labels, accessibility and plain rows */
  label: string;
  /** the faculty-authored option body as-is (HTML / code / LaTeX / tables / images) */
  html: string;
  /** standalone option image URL, when the option carries one */
  image?: string;
}

export interface SurveyQuestion {
  id: number;
  kind: SurveyKind;
  /** 1-based position; `metadata/info.current_question` indexes against this */
  order: number;
  /** plain text (HTML flattened) */
  prompt: string;
  /** the faculty-authored question body as-is (HTML / code / LaTeX / tables / images) */
  promptHtml: string;
  /** standalone question image URL, when the question carries one */
  image?: string;
  options: SurveyOption[];
  /** rating-5 end labels */
  labelMin?: string;
  labelMax?: string;
  /** short-text input placeholder */
  placeholder?: string;
  /** word cloud: how many words the author asked for. Absent on questions written before the
   *  editor started recording it — those are read as the default the editor always displayed. */
  maxWords?: number;
  /** seconds allowed (0 = none set on the question; the session default applies) */
  timelimit: number;
  /** clock anchor in ms — null = not opened yet */
  publishedAt: number | null;
  isPaused: boolean;
  pausedAt: number | null;
}

/**
 * The student's answer in the same shape the prototype's inputs use:
 * mcq-single / yes-no / likert-5 / emoji → index · rating-5 → stars 1–5 ·
 * nps → 0–10 · mcq-multi → indices · word-cloud / short-text → text.
 * null = nothing picked (or a skipped record).
 */
export type SurveyAnswer = number | number[] | string | null;

/** Class-wide distribution for one question, from everyone else's answer docs. */
export interface SurveyTally {
  /** counts per option / scale bucket */
  dist: number[];
  words: SurveyWord[];
  samples: string[];
  /** distinct students (excluding this one) who actually answered */
  respondents: number;
}

/** Phase machine, 1:1 with the prototype's LiveSurveyPage. */
export type SurveyPhase = 'code' | 'lobby' | 'live' | 'done';

export type LiveSurveyStackParamList = {
  /** `code` auto-joins that session (QR deep link / a wall card carrying the code). */
  LiveSurveyHome: { code?: string } | undefined;
  /** Final results once the faculty has ended the session. */
  /** `anonymous` hides other students' responses on the results. */
  /** `sid` (the Firestore session id) lets the results read back multi-select picks. */
  /** `reveal` = the session's results-visibility; 'never' hides the class results too. */
  LiveSurveyResult: {
    surveyId: number;
    name?: string;
    faculty?: string;
    anonymous?: boolean;
    sid?: string;
    reveal?: RevealResults;
  };
};
