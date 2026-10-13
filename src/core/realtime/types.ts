// Public types for the realtime (Centrifugo) seam. Modules import these from
// '@core/realtime' — they never touch the `centrifuge` SDK (ESLint-banned in modules).

/**
 * Channel scope — the backend builds the channel string from this + ids.
 *
 * `group` is the case-study scope: `activityId` is the GROUP id (not the assignment id), and
 * the backend authorizes it against `case_study_has_students` — a student who isn't in the
 * group gets a terminal `403 not_in_group`. The sibling `assignment` scope is faculty-only.
 */
export type SubScope = 'activity' | 'student' | 'feature' | 'ticket' | 'group';

/**
 * Subscription INTENT. You never format channel strings — you send this to the
 * backend (`/realtime/subscription-token`) and it returns the channel + a token.
 * `featureId` is the activity type id (e.g. 3 = subjective); the backend maps it
 * to the namespace.
 *
 * `scope: 'ticket'` is the odd one out: it carries NO `featureId` (the namespace is
 * always `judge0`) and identifies a single code-execution result channel by
 * `ticketId`. Those channels are single-use — subscribe when you submit, unsubscribe
 * the moment the result lands. See the code-execution handoff.
 */
export interface SubIntent {
  /** Required for every scope EXCEPT 'ticket' (judge0 has a fixed namespace). */
  // 'mentoring' is a literal namespace, not a numeric features.id row.
  featureId?: number | string;
  scope: SubScope;
  /** Required for scope 'activity' | 'student' | 'group'. A string for UUID-keyed activities (feedback). */
  activityId?: number | string;
  studentId?: number; // required for scope 'student'
  ticketId?: string; // required for scope 'ticket'
}

/** The event envelope every publication carries (handoff §5). */
export interface RealtimeEnvelope<P = unknown> {
  event_id: string; // dedupe key — may be ABSENT on some frames (e.g. `schedule_updated`)
  type: string; // branch your handler on this
  entity_id?: string;
  ts?: number; // unix seconds
  version?: number; // OPTIONAL — only on critical/ordered streams
  epoch?: string; // OPTIONAL — if it changes, full-reconcile from REST
  payload: P;
}

export interface SubscriptionHandlers<P = unknown> {
  /** Apply the event's payload to the UI/cache (the fast nudge). */
  onEvent: (e: RealtimeEnvelope<P>) => void;
  /**
   * A `version`/`epoch` gap (or unrecoverable reconnect) was detected — the stream
   * missed messages. Do a SILENT REST refetch here (REST is the source of truth).
   */
  onGap?: () => void;
  /**
   * The channel is live. Fires on first subscribe AND on every resubscribe.
   * Needed for one-shot "late subscribe" reconciliation: a result can be published
   * BEFORE our subscribe completes, and Centrifugo does not replay history to a fresh
   * subscription — so read the REST status once here. Do NOT poll from this.
   */
  onSubscribed?: () => void;
  /**
   * Live presence on this channel (Centrifugo native presence): the de-duplicated list of `user`
   * ids subscribed RIGHT NOW — one person on two devices counts once. Fires with a fresh snapshot
   * after every (re)subscribe, then again on every join / leave. Being subscribed IS being present
   * (nothing to join/leave explicitly). Optional and additive: only screens that pass it trigger
   * the snapshot call; on a channel without presence enabled the snapshot fails (logged) and this
   * simply never fires.
   */
  onPresence?: (userIds: string[]) => void;
  onError?: (err: unknown) => void;
}

export type Unsubscribe = () => void;
export type RealtimeState = 'connected' | 'connecting' | 'disconnected';

/** The seam surface modules/hooks use. One instance for the whole app session. */
export interface RealtimeClient {
  /** Idempotent — builds + connects the single client if needed. */
  connect: () => void;
  /** Tears down all subscriptions + the socket (logout / long background). */
  disconnect: () => void;
  /** Subscribe by intent; returns an unsubscribe. Ref-counted per channel. */
  subscribe: <P = unknown>(intent: SubIntent, handlers: SubscriptionHandlers<P>) => Unsubscribe;
  /** Register a handler for the auto-subscribed personal `notify:` channel(s). */
  onNotify: (handler: (e: RealtimeEnvelope) => void) => Unsubscribe;
  getState: () => RealtimeState;
}
