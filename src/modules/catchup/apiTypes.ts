// Student remediation API types (FRONTEND_HANDOFF — student side §S1–S7).
// Every response is wrapped; services unwrap `.data`. Branch on `status`, not HTTP.

export interface ApiEnvelope<T> {
  status: number;
  message: string;
  data: T;
}

/** Topic reference trio — pass back verbatim, never a bare id. */
export interface TopicRef {
  type: 'GGrandTopic' | 'GTopic' | 'GSubTopic' | (string & {});
  code: string;
  name: string;
}

export type TrackShape =
  | 'relearn'
  | 'relearn-lite'
  | 'reinforce'
  | 'quick-refresh'
  | 'stretch'
  | (string & {});
/** getTrack returns 'active' for a live runner (verified against the web app). */
export type TrackProgressStatus =
  | 'not_started'
  | 'in_progress'
  | 'active'
  | 'completed'
  | 'stuck'
  | (string & {});
export type TrackOutcome = 'improved' | 'no-change' | 'declined' | 'pending';
export type TrackSource = 'self' | 'faculty';

// ── S3 getTracks — my catch-up tracks ───────────────────────────────
export interface TrackSummary {
  id: number;
  title: string;
  shape: TrackShape;
  source: TrackSource;
  status: TrackProgressStatus;
  topics: TopicRef[];
  done: number;
  total: number;
  pct: number;
  lift: number | null;
  /** Urgency chip on the card ('urgent' | 'attention' — web shows URGENT / NEEDS ATTENTION). */
  flag?: 'urgent' | 'attention' | (string & {}) | null;
  /** Round-2 §2.G — the subject this track belongs to (e.g. 'Java Programming'). */
  subject_name?: string | null;
  /** Round-2 §2.G — faculty due date 'YYYY-MM-DD HH:MM:SS'; null on self-practice tracks. */
  due_at?: string | null;
  /** Round-2 §2.G — due date passed and not finished (view-only, attempts blocked). */
  expired?: boolean;
  /** Round-2 §2.G — expired AND never opened. */
  not_attempted?: boolean;
}
export interface MyTracks {
  active: TrackSummary[];
  completed: TrackSummary[];
}

// ── Subject list (v2 dashboard GET /getCourses — the source the Course-insights
//    tab uses; it is the only source that carries sectionId/accountId, which the
//    "Open subject" jump needs). The PICKER uses CatchupSubject below instead. ──
export interface Subject {
  /** college_subject_mapping_id — what getWeakTopics / buildTrack need. */
  csm: number;
  name: string;
  /** For the picker card subtitle (web shows "Semester N"). */
  semesterId: number | null;
  /** Needed to open the subject's course page ("Open subject" — BUG_008). */
  sectionId: number | null;
  /** college_account_id — the course page's overview/tasks endpoints require it. */
  accountId: number | null;
}

// ── GET /getCatchupSubjects — the "Start a catch-up" subject list ────
// One row per subject (server-deduped, elective-aware, current semester), each
// carrying its weak-topic count so the picker can show "N weak topics observed"
// / "On track" without a getWeakTopics call per subject (web parity).
export interface RawCatchupSubject {
  csm: number;
  subject_name: string;
  subject_code?: string | null;
  weak_count?: number | null;
  on_track?: boolean | null;
}
export interface CatchupSubject {
  csm: number;
  name: string;
  /** e.g. 'CSE105' — the picker badge. Null when the endpoint doesn't send one. */
  code: string | null;
  /** null = unknown (the /getCourses fallback has no weak data) → generic subtitle. */
  weakCount: number | null;
  onTrack: boolean | null;
}

// ── getCourseInsights?csm= — the Course insights tab (verified from the web app) ──
export interface InsightAction {
  dest: 'remediation' | (string & {});
  label: string;
  params: BuildTrackBody;
  /**
   * Resume-awareness (close-the-loop contract): the server sets `mode:'resume'` +
   * `remediation_id` when the topic is ALREADY on a live (started, not completed)
   * track. Then open that track instead of calling buildTrack — the label also
   * arrives as "Resume catch-up". Absent → a normal build.
   */
  mode?: 'resume' | (string & {});
  remediation_id?: number;
}
export interface FocusArea {
  unit: string | null;
  level: 'topic' | (string & {});
  topic: TopicRef;
  action?: InsightAction;
  /** 'deep_weak' | 'weak' | 'declining' | 'higher_order' | 'stale' | 'cohort_gap' */
  reason: string;
  evidence?: { mastery?: number; series?: number[] };
  /** e.g. 'Weak - 0%', '95% -> 87% -> 79% over last 3 checks' — the signal line. */
  headline: string;
  severity: number;
}
/** Strengths / opportunities / watch-outs rows (flat mastery, no action). */
export interface InsightHighlight {
  topic: TopicRef;
  /** e.g. 'top_quartile', 'near_threshold' */
  reason: string;
  mastery?: number;
  headline: string;
}
export interface CourseInsightsData {
  csm: number;
  headline: string;
  focus_areas: FocusArea[];
  strengths: InsightHighlight[];
  opportunities: InsightHighlight[];
  watch_outs: InsightHighlight[];
  action_all?: InsightAction;
  computed_at?: string;
}

// ── S1 getWeakTopics — the picker ───────────────────────────────────
export interface WeakTopic extends TopicRef {
  mastery: number;
  state: string;
  unit_id: number;
}
export interface WeakTopicsData {
  topics: WeakTopic[];
}

// ── All-topics picker (GET /common/vr1/getUnitsBasedOnCsmIds — same source the
//    web "All topics" tab uses; lives on the DEFAULT app host, not the remediation
//    Lambda). Topics carry no mastery here — only the id/code/name/type quad. ──
export interface AllTopic {
  topic_id: number;
  topic_code: string;
  topic_name: string;
  /** 'GGrandTopic' | 'GTopic' | 'GSubTopic' — echo into buildTrack's TopicRef.type. */
  topic_type: string;
}
export interface AllTopicsGroup {
  topics?: AllTopic[];
}
export interface AllTopicsUnit {
  unit_id: number;
  unit_name: string;
  syllabus_groups?: AllTopicsGroup[];
}
/** One entry per csm; an entry WITHOUT `units` has no mapped questions. */
export interface CsmUnits {
  csm_id: number;
  units?: AllTopicsUnit[];
}

// ── S2 buildTrack / S4 getTrack — the runner ────────────────────────
export type StepKind = 'read' | 'practice' | 'checkpoint';
export type StepRole = 'baseline_diagnostic' | 'recheck' | 'normal' | (string & {});
export type StepState = 'locked' | 'current' | 'done' | 'stuck';

export interface StepResource {
  type: 'concept_card' | 'simulation' | 'ai_note' | (string & {});
  url?: string;
  label?: string;
  note?: string | null;
  /** Only on ai_note — render inline. */
  body?: string;
  topic?: TopicRef;
  /**
   * Source row this resource came from — e.g. `topic_concept_summary` / 6655. For a
   * concept card that `ref_id` IS the topic_concept_summary_id, which is what the audio
   * lambda takes as `tcs_id` for "Listen" (see tcsIdOf in components/ListenBar).
   */
  ref_table?: string;
  ref_id?: number;
}
export interface StepQuestionOption {
  id: number;
  text: string;
  /**
   * The answer key is GATED: `is_answer` is present ONLY on questions that have
   * already been answered (a done step reopened in review, or a question locked via
   * submitAnswer). For an UNANSWERED question the options omit it — you can't peek the
   * key. So reveal state comes from the submitAnswer response, never assumed here.
   */
  is_answer?: 0 | 1;
}
export interface StepQuestion {
  ref_id: number;
  /** Echo this back to submitAnswer verbatim (the question's source table). */
  ref_table: string;
  text: string;
  options: StepQuestionOption[];
  /** Set once the question is answered — lets a done step reopen in review mode. */
  chosen_option_id?: number | null;
}
export interface RunnerStep {
  id: number;
  order: number;
  kind: StepKind;
  role: StepRole;
  title: string;
  blurb?: string;
  duration_min?: number;
  state: StepState;
  config?: { pass_pct?: number; attempts?: number };
  score_pct?: number | null;
  passed?: boolean | null;
  resources?: StepResource[];
  questions?: StepQuestion[];
}
export interface TrackRunner {
  id: number;
  title: string;
  shape: TrackShape;
  status: TrackProgressStatus;
  topics: TopicRef[];
  steps: RunnerStep[];
  /** Round-2 §3 — faculty due date + whether it has passed (past-due ⇒ view-only). */
  due_at?: string | null;
  expired?: boolean;
}

// ── Per-track notes (student notes API — GET /getNotes, POST /saveNotes) ──
export interface TrackNote {
  track_id: number;
  /** The note text (may be empty when nothing has been saved yet). */
  body: string;
  /** 'YYYY-MM-DD HH:MM:SS' — server save timestamp. */
  saved_at?: string;
}

export interface BuildTrackBody {
  csm: number;
  topics: TopicRef[];
  /**
   * Close-the-loop tag: the id of the Insights & actions card the student started
   * from. Passing it links the card to the created track, so the card leaves the
   * "needs you" deck and its Logs row later reports the track's real lift instead
   * of "not acted on". Omit for a plain self-started build (picker / focus area).
   */
  source_card_id?: number;
}

// ── S5 progress a step ──────────────────────────────────────────────
export interface QuestionResponse {
  ref_id: number;
  option_id: number;
}

// ── POST /submitAnswer — commit + lock ONE answer as it's given ──────
export interface SubmitAnswerBody {
  track_id: number;
  step_id: number;
  ref_id: number;
  /** Echoed from the question (StepQuestion.ref_table). */
  ref_table: string;
  option_id: number;
}
export interface SubmitAnswerResult {
  ref_table: string;
  ref_id: number;
  /** Always true on a 200 — the answer is now immutable (re-submit → 409). */
  locked: boolean;
  correct: boolean;
  /** The key, revealed only now that the student has committed. May be null. */
  correct_option_id: number | null;
}

/** Recheck (checkpoint) finalize summary — drives the end-of-track result card. */
export interface CheckpointSummary {
  attempted: number;
  correct: number;
  total: number;
  score_pct: number;
  before_pct: number | null;
  after_pct: number | null;
  lift_pct: number | null;
}

export interface StepProgress {
  step_id: number;
  score_pct?: number | null;
  done: number;
  total: number;
  /** Only on a `recheck` submit. */
  per_topic?: Record<string, number>;
  /** Only on a `recheck` finalize — show the result card before routing home. */
  summary?: CheckpointSummary;
}

// ── S6 completeTrack ────────────────────────────────────────────────
export interface CompleteResult {
  track_id: number;
  outcome: TrackOutcome;
  lift: number | null;
}
