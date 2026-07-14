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

/** Raw response from the real `GET /getCuriosityAttempt?mode=preview` endpoint
 *  (FRONTEND_HANDOFF_FINAL.md §2.1) — the student API's Intro/preview call. */
export interface CuriosityAttemptPreview {
  id: number;
  name: string;
  description: string;
  question_count: number;
  timelimit: number;
  status: string;
}

/** One already-scored question returned by `mode=live` on refresh — no
 *  `nudge`/`stronger` here (coaching is results-only). */
export interface CuriosityLiveCard {
  question_number: number;
  question_text: string;
  relevance_score: number;
  depth_score: number;
  blooms_score: number;
  score: number;
  verdict: string;
}

/** Raw response from the real `GET /getCuriosityAttempt?mode=live` endpoint
 *  (FRONTEND_HANDOFF_FINAL.md §2.1) — anchors the timer and enters the attempt. */
export interface CuriosityAttemptLive {
  id: number;
  name: string;
  description: string;
  question_count: number;
  timelimit: number;
  questions_submitted: number;
  seconds_remaining: number;
  reading_url: string;
  reading_text: string;
  cards: CuriosityLiveCard[];
}

/** Raw response from the real `POST /gradeCuriosityQuestion` endpoint
 *  (FRONTEND_HANDOFF_FINAL.md §2.2) — one question, synchronously AI-scored.
 *  No `nudge`/`stronger` here (coaching is results-only). */
export interface CuriosityGradedQuestion extends CuriosityLiveCard {
  blooms_label: string;
}

/** `reason` for the real `POST /submitCuriosity` endpoint — `flag` is a
 *  proctoring auto-submit (not used by this screen yet). */
export type CuriositySubmitReason = 'button' | 'timer' | 'flag';

/** Raw response from the real `POST /submitCuriosity` endpoint
 *  (FRONTEND_HANDOFF_FINAL.md §2.3) — `already` is set instead of
 *  `questions_submitted` on a repeat/idempotent submit. */
export interface CuriositySubmitResult {
  questions_submitted?: number;
  already?: boolean;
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
  /** Coaching hint for the next question — shown only in Results. `null`
   *  until the worker's end-pass has generated it. */
  nudge: string | null;
  /** A stronger rewrite of this question — shown only in Results. `null`
   *  until the worker's end-pass has generated it. */
  stronger: string | null;
  /** Topic tag — results-only, and only once the worker's end-pass has tagged
   *  the question (absent/blank until then). */
  topicName?: string;
  /** This question's rank among the whole class's questions — only set on the
   *  single question `topic_analytics.highlights.best_question` names. */
  classRank?: number;
}

export type CuriosityAttemptReason = 'time' | 'ended' | 'questions';

// Observed values include GTopic/GSubTopic/GGrandTopic (and possibly more) —
// not a closed set, so keep this a plain string rather than a strict union.
export type CuriosityTopicType = string;

interface CuriosityTopicRef {
  topic_id: number;
  topic_type: CuriosityTopicType;
  topic_name: string;
}

/** A topic compared between this student and the class, e.g. the results
 *  head's `strongest_topic` / `needs_work_topic` highlight. */
export interface CuriosityTopicDelta extends CuriosityTopicRef {
  my_avg: number;
  class_avg: number;
  delta: number;
}

export interface CuriosityTopicBestQuestion {
  question_id: number;
  topic_name: string | null;
  score: number;
  text: string;
  class_rank: number;
}

/** One topic this student explored, with a class comparison — the
 *  `topic_analytics.topics[]` rows on `GET /getCuriosityResults`. `class_avg_composite`/
 *  `delta_vs_class` can be `null` when the class doesn't have enough data yet
 *  (seen on `me.class_avg_composite` in real responses — guard the same way here). */
export interface CuriosityTopicStat extends CuriosityTopicRef {
  explored: boolean;
  my_questions_count: number;
  my_avg_composite: number;
  my_avg_relevance: number;
  my_avg_depth: number;
  my_highest_bloom: number;
  class_avg_composite: number | null;
  delta_vs_class: number | null;
  my_best_question: { question_id: number; score: number; text: string } | null;
}

/** A topic this student never asked about. The id/type/name triple is the only
 *  part the API doc guarantees — `class_asked_count`/`class_avg` are optional
 *  extras the prototype shows but aren't in the documented schema; guard for
 *  their absence rather than assuming the backend always sends them. */
export interface CuriosityUnexploredTopic extends CuriosityTopicRef {
  class_asked_count?: number;
  class_avg?: number | null;
}

/** Self-view topic analytics folded into `GET /getCuriosityResults` (own
 *  questions by topic + class comparison + unexplored topics). `topics` is
 *  empty until the worker's end-pass tags the questions — same readiness gate
 *  as `coach_takeaway`/`nudge`/`stronger_rewrite`. */
export interface CuriosityTopicAnalytics {
  me: {
    questions_submitted: number;
    questions_cap: number;
    overall_composite: number;
    /** `null` when the class doesn't have enough submissions yet to average. */
    class_avg_composite: number | null;
    topics_explored: number;
    topics_covered: number;
  };
  highlights: {
    strongest_topic: CuriosityTopicDelta | null;
    needs_work_topic: CuriosityTopicDelta | null;
    best_question: CuriosityTopicBestQuestion | null;
  };
  topics: CuriosityTopicStat[];
  unexplored_topics: CuriosityUnexploredTopic[];
}

/** One scored question WITH coaching, from the real `GET /getCuriosityResults`
 *  endpoint (FRONTEND_HANDOFF_FINAL.md §2.4) — the only place `nudge` +
 *  `stronger_rewrite` are returned. `top_question` is unreliable (always 0 in
 *  practice) — use `best_submission_id` on `CuriosityResults` instead.
 *  `topic_id`/`topic_type`/`topic_name` arrive together with the coaching
 *  fields (worker end-pass) — may be absent before that. */
export interface CuriosityResultQuestion {
  id: number;
  question_number: number;
  question_text: string;
  relevance_score: number;
  depth_score: number;
  blooms_score: number;
  score: number;
  verdict: string;
  /** `null` until the worker's end-pass has generated coaching for this question. */
  nudge: string | null;
  /** `null` until the worker's end-pass has generated coaching for this question. */
  stronger_rewrite: string | null;
  top_question: number;
  topic_id?: number;
  topic_type?: CuriosityTopicType;
  topic_name?: string;
}

/** Raw response from the real `GET /getCuriosityResults` endpoint.
 *  `topic_analytics` is optional/`undefined` until the worker's end-pass runs. */
export interface CuriosityResults {
  name: string;
  description: string;
  reading_url: string;
  questions_submitted: number;
  relevance_avg: number;
  depth_avg: number;
  blooms_avg: number;
  total_score: number;
  best_submission_id: number;
  /** `null` until the worker's end-pass has generated the session takeaway. */
  coach_takeaway: string | null;
  faculty_feedback: string | null;
  time_elapsed_seconds: number;
  questions: CuriosityResultQuestion[];
  topic_analytics?: CuriosityTopicAnalytics;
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
