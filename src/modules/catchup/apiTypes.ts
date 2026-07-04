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
export type TrackProgressStatus = 'not_started' | 'in_progress' | 'completed' | 'stuck';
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
}
export interface MyTracks {
  active: TrackSummary[];
  completed: TrackSummary[];
}

// ── Subject list (reused from the v2 dashboard /getActivityWall counts) ──
// The remediation handoff has no getSubjects; the student's subjects-with-csm come
// from the Activity Wall facet counts (the one common source in the app).
export interface Subject {
  /** college_subject_mapping_id — what getWeakTopics / buildTrack need. */
  csm: number;
  name: string;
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
}
export interface StepQuestion {
  ref_id: number;
  text: string;
  options: StepQuestionOption[];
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
