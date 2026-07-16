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

export type TrackOutcome = 'improved' | 'no-change' | 'declined' | 'pending';
export type TrackProgressStatus =
  | 'not_started'
  | 'in_progress'
  | 'completed'
  | 'stuck'
  | (string & {});

/** The API's log tabs — the web maps its All / From faculty / Self filters onto these. */
export type LogTab = 'all' | 'from_insights' | 'my_practice';

export interface OutcomeDetail {
  before: number | null;
  after: number | null;
  lift: number | null;
}

export interface ImproveLogRow {
  /** 'track' = a catch-up the student ran; 'insight' = something the system raised. */
  kind: 'track' | 'insight' | (string & {});
  id: number;
  title: string;
  csm?: number;
  topics: TopicRef[];
  status: TrackProgressStatus;
  outcome: TrackOutcome | null;
  outcome_detail: OutcomeDetail | null;
  acted: boolean;
  improved: boolean;
  /** 'YYYY-MM-DD HH:MM:SS' */
  when: string;
  // track rows
  shape?: string;
  // insight rows
  sub?: string;
  type?: string;
  category?: string;
  remediation_id?: number | null;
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
