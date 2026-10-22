// Curiosity Assessment data model + navigation params. The student always
// enters via Activity Wall (feature_id 44) directly at `Intro` with a real
// assessment id — there's no local inbox/list, so every type here is the
// real API's contract, not a fake fixture's.

/** Raw response from the real `GET /getCuriosityAttempt?mode=preview` endpoint
 *  (FRONTEND_HANDOFF_FINAL.md §2.1) — the student API's Intro/preview call. */
export interface CuriosityAttemptPreview extends CuriosityProctoringPayload {
  id: number;
  name: string;
  description: string;
  question_count: number;
  timelimit: number;
  status: string;
}

// ── Proctoring (PROCTORING_MOBILE handoff) ──────────────────────────────────
// `getCuriosityAttempt` returns these on BOTH mode=preview and mode=live. Flags arrive as
// 0/1 OR true/false, and an older payload names the object `proctoring_config` — both are
// normalised by `curiosityProctoringOf()` in the service, which every screen reads instead of
// touching the raw fields.

/** Raw per-assessment proctoring switches (same shape as objective's `proctoring`). */
export interface CuriosityProctoringDTO {
  /** Preset label only (display/debug) — never gate behaviour on it. */
  mode?: string;
  lock_tab?: number | boolean;
  disable_copy_paste?: number | boolean;
  force_fullscreen?: number | boolean;
  webcam_snapshots?: number | boolean;
  similarity_detection?: number | boolean;
  /** ⛔ IGNORED for curiosity — never auto-submit on app switches (handoff §2 + §5.1): the
   *  student is expected to switch to the attached reading. Kept only for completeness. */
  tab_switch_threshold?: number;
  /** Truthy = app-switch monitoring OFF (don't record tabHidden/tabVisible/window*). */
  disable_tab_switch?: number | boolean;
}

/** One row of the platform proctoring event catalog returned per assessment. The `id` is
 *  environment-specific — resolve it at runtime from this array, NEVER hardcode it. */
export interface CuriosityProctorEventDTO {
  id: number;
  event_code: string;
  severity?: string;
  description?: string;
}

/** The proctoring block both attempt payloads carry. */
export interface CuriosityProctoringPayload {
  /** false/0 = record nothing. MISSING = proctoring is ON (handoff §2 field notes). */
  proctoring_enabled?: boolean | number;
  proctoring?: CuriosityProctoringDTO;
  /** Legacy key for the same object — `proctoring` wins when both are present. */
  proctoring_config?: CuriosityProctoringDTO;
  proctoring_events?: CuriosityProctorEventDTO[];
}

/** Resolved proctoring controls — what screens actually read. */
export interface CuriosityProctoringVM {
  /** Master switch. false ⇒ record nothing, no kiosk, no pre-flight gate. */
  enabled: boolean;
  /** Preset label — display/debug only. */
  mode: string;
  /** false ⇒ app switching is neither monitored nor recorded (`disable_tab_switch`). */
  tabMonitored: boolean;
  /** Block pasting into the question box. Attempts are recorded either way (handoff §2). */
  disableCopyPaste: boolean;
  /** Drives kiosk/app-pinning on Android, Guided Access detection on iOS. */
  forceFullscreen: boolean;
  lockTab: boolean;
  /** ⚠️ NOT IMPLEMENTED on mobile. */
  webcamSnapshots: boolean;
  /** Server-side only; no app behaviour. */
  similarityDetection: boolean;
  /** event_code → catalog id, resolved per environment. Missing code ⇒ send null. */
  eventIds: Record<string, number>;
}

/** The activity names (`action`) recordCuriosityProctorAction accepts — handoff §4, camelCase
 *  exactly as written. `warningIssued` is deliberately absent (web-only UI event; sending it
 *  would double-count), as are the web-only ones (devTools*, sidebar/extensionDetected). */
export type CuriosityProctorAction =
  | 'monitoringStarted'
  | 'tabHidden'
  | 'tabVisible'
  | 'windowBlurred'
  | 'windowFocused'
  | 'copyAttempted'
  | 'pasteAttempted'
  | 'cutAttempted'
  | 'screenCaptureAttempted'
  | 'networkDisconnected'
  | 'networkReconnected'
  | 'navigationAttempted'
  | 'fullscreenExited'
  | 'fullscreenEntered'
  | 'windowResized'
  | 'sessionExpired'
  | 'autoSubmitTriggered'
  | 'rightClickAttempted'
  | 'keyboardShortcutBlocked'
  | 'multiMonitorDetected';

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
export interface CuriosityAttemptLive extends CuriosityProctoringPayload {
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
  /** One-device lease token (handoff §2.2) — send on every later read/write. Optional: the
   *  lease fails open server-side, and an older backend may not send it. */
  attempt_token?: string;
  // ── Timer v2 resume policy (FRONTEND_HANDOFF Timer-v2 §2–3). All optional: an older backend omits
  //    them, and they're only populated on a resume (`resume=1`) read. Allowed = first entry + 2
  //    resumes (3 sessions total). ──
  /** Resumes used so far (0, 1, 2). */
  resume_count?: number;
  /** Resumes still allowed (`MAX_RESUMES − resume_count`, floored 0). Show "Resume" only while > 0. */
  resumes_left?: number;
  /** `true` when the student is out of resumes — the FE must submit, not show the exam. */
  resume_limit_reached?: boolean;
}

/** Response from the Timer-v2 `POST /updateCuriosityTimer` heartbeat. `data.seconds_remaining` is
 *  AUTHORITATIVE — overwrite the local countdown with it on every response. */
export interface UpdateCuriosityTimerResult {
  /** Server-owned remaining time, seconds. Render this. */
  seconds_remaining: number;
  /** `true` when the attempt is already submitted → stop and go to the receipt. */
  submitted?: boolean;
  /** `true` when the student is out of resumes → submit, don't show the exam. */
  resume_limit_reached?: boolean;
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
  /** This question's rank among the whole class's questions (`class_rank`). */
  classRank?: number;
}

/** Why the attempt ended — drives the Submitted screen copy. `facultyEnded` = the faculty
 *  closed the assessment (exam.ended); the app submitted on the student's behalf. */
export type CuriosityAttemptReason = 'time' | 'ended' | 'questions' | 'facultyEnded';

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
    /** `null` when `questions_submitted` is 0 — nothing to average yet. */
    overall_composite: number | null;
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
  /** This question's rank among the whole class's questions. Sent per-question (not just for
   *  the best one, which is all `topic_analytics.highlights.best_question` covers); absent/
   *  `null` until the class has enough submissions to rank against. */
  class_rank?: number | null;
}

/** Raw response from the real `GET /getCuriosityResults` endpoint.
 *  `topic_analytics` is optional/`undefined` until the worker's end-pass runs. */
export interface CuriosityResults {
  name: string;
  description: string;
  reading_url: string;
  questions_submitted: number;
  /** `null` when `questions_submitted` is 0 (e.g. the timer ran out before the
   *  student answered anything) — there's nothing to average. */
  relevance_avg: number | null;
  depth_avg: number | null;
  blooms_avg: number | null;
  total_score: number | null;
  best_submission_id: number | null;
  /** `null` until the worker's end-pass has generated the session takeaway. */
  coach_takeaway: string | null;
  faculty_feedback: string | null;
  time_elapsed_seconds: number;
  questions: CuriosityResultQuestion[];
  topic_analytics?: CuriosityTopicAnalytics;
}

export type StuCuriosityAssessmentStackParamList = {
  /** Details + instructions before starting — the module's entry screen,
   *  always navigated in from Activity Wall with a real assessment id.
   *  `attempted` mirrors Activity Wall's own `attempted` flag (true once the
   *  student has entered `mode=live` at least once) — the preview endpoint
   *  itself has no notion of this, so Activity Wall hands it over directly
   *  rather than Intro re-deriving it. */
  Intro: { assessmentId: string; attempted?: boolean };
  /** The read + ask flow itself. `resume` is true ONLY on a real re-entry (the
   *  Intro "Resume" button) → the live ENTER sends `?resume=1` so the server counts
   *  the resume and returns `resume_count`/`resumes_left`/`resume_limit_reached`.
   *  A fresh first entry omits it (Timer-v2 §2). */
  Assessment: { assessmentId: string; resume?: boolean };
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
