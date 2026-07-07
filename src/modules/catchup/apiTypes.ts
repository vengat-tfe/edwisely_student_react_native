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
}
export interface MyTracks {
  active: TrackSummary[];
  completed: TrackSummary[];
}

// ── Subject list (v2 dashboard GET /getCourses — the source the web app uses) ──
export interface Subject {
  /** college_subject_mapping_id — what getWeakTopics / buildTrack need. */
  csm: number;
  name: string;
}

// ── getCourseInsights?csm= — the Course insights tab (verified from the web app) ──
export interface InsightAction {
  dest: 'remediation' | (string & {});
  label: string;
  params: BuildTrackBody;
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
}
export interface StepQuestionOption {
  id: number;
  text: string;
  /** 1 on the correct option — powers the per-question "Check answer" reveal (as on web). */
  is_answer?: 0 | 1;
}
export interface StepQuestion {
  ref_id: number;
  text: string;
  options: StepQuestionOption[];
  /** The saved pick after a submit — lets a done step reopen in review mode. */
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
}

export interface BuildTrackBody {
  csm: number;
  topics: TopicRef[];
}

// ── S5 progress a step ──────────────────────────────────────────────
export interface QuestionResponse {
  ref_id: number;
  option_id: number;
}
export interface StepProgress {
  step_id: number;
  score_pct?: number | null;
  done: number;
  total: number;
  /** Only on a `recheck` submit. */
  per_topic?: Record<string, number>;
}

// ── S6 completeTrack ────────────────────────────────────────────────
export interface CompleteResult {
  track_id: number;
  outcome: TrackOutcome;
  lift: number | null;
}
