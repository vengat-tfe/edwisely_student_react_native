// Navigation + API types for the Logs & outcomes module.
export type OutcomesStackParamList = {
  OutcomesHome: undefined;
};

// ── Student remediation API — GET /getImproveLog (shape verified against the
// web app: rows are `track` (catch-ups run) and `insight` (things raised)) ──
/** Every response is wrapped; services unwrap `.data`. Branch on `status`, not HTTP. */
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

export type TrackOutcome =
  | 'improved'
  | 'no-change'
  | 'declined'
  | 'pending'
  /** Under way — the row's linked track has been started but has no measured result yet.
   *  Sent on both track and insight rows; an insight can carry it while `acted` is still
   *  false, so the outcome is the authority on status, not the flag (see statusKeyFor). */
  | 'in_progress'
  /** Round-2 §2.H — a from-faculty insight the student never acted on. */
  | 'not_acted'
  /** Round-2 §2.H — a card-linked practice test the student completed. */
  | 'completed'
  /** Purely informational insight (`dest: 'none'`) — nothing to act on, so it's terminal.
   *  Rendered as Completed, same as web. */
  | 'info'
  /** A from-faculty insight the student explicitly dismissed. */
  | 'dismissed';
export type TrackProgressStatus =
  | 'not_started'
  | 'in_progress'
  | 'completed'
  | 'stuck'
  | (string & {});

/** The API's log tabs — one per source segment on the index (web parity). */
export type LogTab = 'all' | 'from_insights' | 'from_faculty' | 'my_practice';

/**
 * Where a log row originated, driving the source badge + the index tabs:
 *   insights → system-raised insight (badge INSIGHTS)
 *   faculty  → faculty-assigned insight/track (badge FACULTY)
 *   you      → the student's own practice / catch-up (badge YOU)
 */
export type LogSource = 'insights' | 'faculty' | 'you';

/** Minimal GET /getCourses row (Dashboard Lambda) — only the id triple we consume to
 *  open a subject's Course page from a `dest: 'course_study'` insight. */
export interface ApiCourseListItem {
  college_subject_mapping_id: number;
  section_id: number;
  semester_id?: number;
  college_account_details?: { college_account_id?: number }[];
}

/** csm → the (section, account) a `course_study` deep-link needs (the log row only
 *  carries `csm`, but CourseDetail requires the full triple). */
export interface CourseRef {
  csm: number;
  sectionId: number;
  accountId: number | null;
  semesterId: number | null;
}

export interface OutcomeDetail {
  before: number | null;
  after: number | null;
  lift: number | null;
}

/** Round-2 §2.H — practice-test result on a card the student launched practice from. */
export interface PracticeBlock {
  practice_test_id: number;
  /** Score % on the practice test. */
  performance: number;
  correct: number;
  wrong: number;
  total: number;
  completed: boolean;
  /** 'YYYY-MM-DD HH:MM:SS' */
  completed_at?: string | null;
}

export interface ImproveLogRow {
  /** 'track' = a catch-up the student ran; 'insight' = something the system raised. */
  kind: 'track' | 'insight' | (string & {});
  id: number;
  title: string;
  csm?: number;
  /** Subject this row belongs to, e.g. 'CSE105 - Computer Organization'. */
  subject_name?: string | null;
  /**
   * Origin of the row when the server sends it explicitly ('self' | 'faculty' |
   * 'insights'). Absent on older payloads — the screen derives a source from `kind`.
   */
  source?: 'self' | 'faculty' | 'insights' | (string & {}) | null;
  topics: TopicRef[];
  status: TrackProgressStatus;
  outcome: TrackOutcome | null;
  outcome_detail: OutcomeDetail | null;
  acted: boolean;
  improved: boolean;
  /** 'YYYY-MM-DD HH:MM:SS' */
  when: string;
  /** Steps finished / total on the linked track — drives the drawer progress bar. */
  done?: number | null;
  total?: number | null;
  // track rows
  shape?: string;
  // insight rows
  sub?: string;
  type?: string;
  category?: string;
  remediation_id?: number | null;
  // Round-2 §2.H — a card linked to a practice test (see POST /linkCardPractice).
  practice_test_id?: number | null;
  practice?: PracticeBlock | null;
  /** The row's suggested action — `primary.dest` is 'practice' when it offers a set. */
  action?: {
    primary?: {
      dest?: string;
      label?: string;
      payload?: { csm?: number; scope_label?: string; topics?: TopicRef[] } | null;
      mode?: string;
      /** The linked catch-up track's id — more reliably populated here than the row's own
       *  top-level remediation_id (see linkedTrackId in OutcomesScreen). */
      remediation_id?: number | null;
    } | null;
    alternates?: unknown[];
  } | null;
  /** The server flags whether a note exists (the body is fetched separately). */
  has_notes?: boolean;
  /**
   * Inline note the student saved on this row (shown via the "Notes" pill on
   * improved / not-acted rows). Track-linked rows read their note from GET /getNotes
   * instead; this covers rows that carry the note directly.
   */
  note?: string | null;
}

// ── GET /getTrack?track_id= — the drawer's step list ────────────────
// Only the fields the drawer renders; the full runner lives in the catch-up module
// (module boundaries: each module owns its own service calls).
export interface TrackStep {
  id: number;
  order: number;
  kind: 'read' | 'practice' | 'checkpoint' | (string & {});
  title: string;
  state: 'locked' | 'current' | 'done' | 'stuck' | (string & {});
}
export interface TrackDetail {
  id: number;
  title: string;
  steps: TrackStep[];
}

// ── GET /getNotes?track_id= — the student's saved note for a linked track ──
// Same Lambda as the log; the sheet's "Your notes from this track" section reads it.
export interface TrackNote {
  track_id: number;
  /** The note text (empty when nothing has been saved yet). */
  body: string;
  /** 'YYYY-MM-DD HH:MM:SS' — server save timestamp. */
  saved_at?: string;
}

export interface ImproveLogStats {
  raised: number;
  acted_on: number;
  improved: number;
}

export interface ImproveLogData {
  tab: string;
  stats: ImproveLogStats;
  log: ImproveLogRow[];
}
