// Curiosity Assessment data model + navigation params.
// NO API YET — these types are the contract the fake service in
// services/stuCuriosityAssessmentApi.ts implements; a real backend swaps only
// that file's function bodies later (see ADDING_A_FEATURE.md → "No API yet?").

export type CuriosityAssessmentStatus = 'assigned' | 'resultsReady' | 'completed';

/** One tile on the inbox (list) screen. */
export interface CuriosityAssessmentSummary {
  id: string;
  title: string;
  course: string;
  chapter: string;
  kind: string;
  questionsTarget: number;
  estMin: number;
  attempt: number;
  attemptsAllowed: number;
  /** Best score across attempts so far (0-10), null if never attempted. */
  best: number | null;
  /** Display-ready due label, e.g. "Fri, 6 Jun". */
  due: string;
  status: CuriosityAssessmentStatus;
}

/** One inline styled run of passage text — lets a heading/paragraph/code block
 *  mix plain text with an italic tail, an inline `<code>` chip, or (inside a
 *  `code` block) a highlighted placeholder token, matching the prototype. */
export interface PassageRun {
  text: string;
  italic?: boolean;
  /** Inline `<code>` chip inside a paragraph (small mono, muted background). */
  code?: boolean;
  /** Highlighted placeholder token inside a `code` block, e.g. `{input}`. */
  highlight?: boolean;
}

export type PassageBlock =
  | { type: 'heading'; level: 1 | 2; runs: PassageRun[] }
  | { type: 'paragraph'; muted?: boolean; tight?: boolean; runs: PassageRun[] }
  | { type: 'code'; runs: PassageRun[] }
  | { type: 'list'; items: { title: string; body: string }[] };

/** Full detail behind an assignment — summary + the reading passage. */
export interface CuriosityAssessmentDetail extends CuriosityAssessmentSummary {
  passage: PassageBlock[];
}

/** One scored question, returned per-ask and reused (with coaching fields) in results. */
export interface CuriosityQuestionResult {
  id: number;
  text: string;
  score: number;
  /** True for the single highest-scoring question in the attempt. */
  top?: boolean;
  verdict: string;
  relevance: number;
  depth: number;
  /** Bloom's taxonomy level, 1-6. */
  bloom: number;
  /** Coaching hint for the next question — shown only in Results. */
  nudge: string;
  /** A stronger rewrite of this question — shown only in Results. */
  stronger: string;
}

export type CuriosityAttemptReason = 'time' | 'ended' | 'questions';

/** The finished-attempt view model, used by both Submitted and Results. */
export interface CuriosityAttempt {
  assessmentId: string;
  asked: number;
  best: number;
  avgScore: number;
  avgRelevance: number;
  avgDepth: number;
  avgBloom: number;
  timeUsed: number;
  reason: CuriosityAttemptReason;
  questions: CuriosityQuestionResult[];
}

export interface AskQuestionInput {
  assessmentId: string;
  /** 0-based ordinal of this question within the attempt — drives the canned script. */
  index: number;
  text: string;
}

export interface SubmitAttemptInput {
  assessmentId: string;
  asked: number;
  timeUsed: number;
  reason: CuriosityAttemptReason;
}

export type StuCuriosityAssessmentStackParamList = {
  /** Inbox — assigned assessments, results-ready, and completed. */
  StuCuriosityAssessmentList: undefined;
  /** Details + instructions before starting. */
  Intro: { assessmentId: string };
  /** The read + ask flow itself. */
  Assessment: { assessmentId: string };
  /** Acknowledgement shown right after submitting. */
  Submitted: {
    assessmentId: string;
    asked: number;
    best: number;
    timeUsed: number;
    reason: CuriosityAttemptReason;
  };
  /** Scored breakdown + coaching. */
  Results: { assessmentId: string };
};
