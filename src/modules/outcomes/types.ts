// Navigation + API types for the Logs & outcomes module.
export type OutcomesStackParamList = {
  OutcomesHome: undefined;
};

// ── Student remediation API (FRONTEND_HANDOFF §S7 getImproveLog) ─────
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

export type TrackOutcome = 'improved' | 'no-change' | 'declined' | 'pending';
export type TrackProgressStatus =
  | 'not_started'
  | 'in_progress'
  | 'completed'
  | 'stuck'
  | (string & {});
export type LogSource = 'self' | 'faculty';

export interface ImproveLogRow {
  track_id: number;
  title: string;
  status: TrackProgressStatus;
  shape: string;
  outcome: TrackOutcome;
  topics: TopicRef[];
  /** Mastery before/after the track; null until the recheck lands. */
  before: number | null;
  after: number | null;
  lift: number | null;
  /** NOT sent by getImproveLog yet — backend adding later (drives the source filter). */
  source?: LogSource;
}

export interface ImproveLogData {
  stats: { tracks: number; completed: number; improved: number };
  log: ImproveLogRow[];
}
