// Curiosity Assessment student API. The full student flow — preview, live
// attempt, grading, submit, results — is wired to the real Lambda; the
// student always enters via Activity Wall (feature_id 44), which supplies a
// real assessment id, so there's no local inbox/list of its own.
import { Platform } from 'react-native';

import { ApiError, apiFor } from '@core/api';
import { env } from '@core/config/env';
import { storage } from '@core/storage';
import { isOnline } from '@core/utils';

import type {
  CuriosityAttemptLive,
  CuriosityAttemptPreview,
  CuriosityProctorAction,
  CuriosityProctoringPayload,
  CuriosityProctoringVM,
  CuriosityGradedQuestion,
  CuriosityResults,
  CuriositySubmitReason,
  CuriositySubmitResult,
  UpdateCuriosityTimerResult,
} from '../types';

// This student Lambda lives on a different host than the app's main API (see
// FRONTEND_HANDOFF_FINAL.md §2). Stage must track the build's own environment
// (test/vapt) — hardcoding "test" here sent production builds' tokens to the
// staging stage, which rejected them as unauthorized and logged the student out.
const be = apiFor(
  `https://gyep8eszlj.execute-api.ap-south-1.amazonaws.com/${env.environment.appEnvironment}`,
);

// gradeCuriosityQuestion is AI-scored (~2-6s per the handoff doc, but real grading
// can run well past that — same ECONNABORTED/network-error class of issue the
// case-study module hit with its Bedrock calls). The global apiClient timeout is
// 15s (see @core/api/client.ts); give this one room so a slow grade doesn't
// surface as a false "network error".
const GRADE_TIMEOUT = { timeout: 60_000 };

// ── Attempt lease (one writing device at a time) ────────────────────────────
// `mode=live` hands back an `attempt_token`; every later read/write sends it so the server can
// tell THIS device from another one writing the same assessment. Persisted in MMKV (not just
// memory) keyed per (student, assessment): a normal app restart or logout/login must reuse it
// with no "already writing elsewhere" prompt, while a genuinely different device has none.
// MMKV is not cleared on logout, so the key survives that too.
const leaseKey = (userId: number, assessmentId: number): string =>
  `curiosity.attemptToken.${userId}.${assessmentId}`;

export const attemptTokenStore = {
  get: (userId: number, assessmentId: number): string | undefined =>
    storage.getString(leaseKey(userId, assessmentId)) || undefined,
  set: (userId: number, assessmentId: number, token: string): void =>
    storage.setString(leaseKey(userId, assessmentId), token),
  clear: (userId: number, assessmentId: number): void =>
    storage.remove(leaseKey(userId, assessmentId)),
};

/** The machine-readable lease 409 codes (handoff §2.2). Anything else on a 409 is a
 *  closure / limit and must be branched on separately — never mapped to a lease lockout. */
export type CuriosityLeaseCode = 'ATTEMPT_IN_PROGRESS_ELSEWHERE' | 'ATTEMPT_TAKEN_OVER';

/** Read `{ code, owner_device }` off a curiosity error. The lease fields travel beside
 *  `message` in the envelope (`ApiError.body`); read both the top level and `data`, since the
 *  handoff doesn't pin which one the backend fills. */
export const leaseErrorOf = (
  error: unknown,
): { code: CuriosityLeaseCode; ownerDevice?: string } | null => {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  const body = error.body as
    | { code?: unknown; owner_device?: unknown; data?: { code?: unknown; owner_device?: unknown } }
    | undefined;
  const code = body?.code ?? body?.data?.code;
  if (code !== 'ATTEMPT_IN_PROGRESS_ELSEWHERE' && code !== 'ATTEMPT_TAKEN_OVER') return null;
  const owner = body?.owner_device ?? body?.data?.owner_device;
  return { code, ownerDevice: typeof owner === 'string' ? owner : undefined };
};

const DEVICE = Platform.OS === 'ios' ? 'ios' : 'android';

// ── Proctoring (PROCTORING_MOBILE handoff) ──────────────────────────────────

/** 0/1 or true/false → boolean, with an explicit default when the key is absent. */
const flag = (v: number | boolean | undefined, fallback: boolean): boolean =>
  v === undefined || v === null ? fallback : v === true || v === 1;

/**
 * Normalise the proctoring block of either attempt payload into the flags screens read.
 *
 * Defaults when the backend sends nothing (an older stage, or a payload without the block)
 * keep TODAY's behaviour — every attempt monitored, kiosk on, paste blocked — so a missing
 * field can never silently drop supervision (handoff §2: a MISSING `proctoring_enabled`
 * means proctoring is ON).
 */
export const curiosityProctoringOf = (
  data: CuriosityProctoringPayload | undefined,
): CuriosityProctoringVM => {
  // `proctoring` wins over the legacy `proctoring_config` when both are present.
  const p = data?.proctoring ?? data?.proctoring_config;
  const eventIds: Record<string, number> = {};
  for (const e of data?.proctoring_events ?? []) {
    if (e && typeof e.event_code === 'string' && typeof e.id === 'number') {
      eventIds[e.event_code] = e.id;
    }
  }
  return {
    enabled: flag(data?.proctoring_enabled, true),
    mode: p?.mode ?? '',
    tabMonitored: !flag(p?.disable_tab_switch, false),
    disableCopyPaste: flag(p?.disable_copy_paste, true),
    forceFullscreen: flag(p?.force_fullscreen, true),
    lockTab: flag(p?.lock_tab, true),
    webcamSnapshots: flag(p?.webcam_snapshots, false),
    similarityDetection: flag(p?.similarity_detection, false),
    eventIds,
  };
};

/** `YYYY-MM-DD HH:MM:SS` in IST, which is the ONLY format the endpoint takes (it doesn't
 *  validate, so a wrong one would be stored verbatim). Built from the UTC clock + 5:30 so a
 *  device set to any timezone still logs IST. */
export const proctorTimestampIST = (at: Date = new Date()): string => {
  const ist = new Date(at.getTime() + 5.5 * 60 * 60 * 1000);
  const p2 = (n: number): string => String(n).padStart(2, '0');
  return (
    `${ist.getUTCFullYear()}-${p2(ist.getUTCMonth() + 1)}-${p2(ist.getUTCDate())} ` +
    `${p2(ist.getUTCHours())}:${p2(ist.getUTCMinutes())}:${p2(ist.getUTCSeconds())}`
  );
};

interface QueuedProctorAction {
  id: number;
  action: CuriosityProctorAction;
  proctorEventId: number | null;
  timeStamp: string;
}

/** Activities recorded while the device was offline, flushed ~2 s after it reconnects (handoff
 *  §3) — each keeps its ORIGINAL timestamp so the faculty log shows when it really happened.
 *  Memory-only and bounded: this is best-effort telemetry, never worth persisting or growing
 *  without limit. */
const proctorQueue: QueuedProctorAction[] = [];
const PROCTOR_QUEUE_CAP = 50;

export const curiosityProctor = {
  /**
   * POST /recordCuriosityProctorAction — ONE activity. FIRE AND FORGET: never awaited by the
   * UI, never surfaces an error to the student, never blocks the attempt (handoff §3).
   *  - `skipAuthLogout`: a persistent 401 on background telemetry must not end a live attempt.
   *  - `silentOffline`: offline must not raise the shared "No internet" alert mid-attempt —
   *    the call is queued instead (see `record`).
   *  - No `attempt_token` here (handoff §5.5) — just `id` + the auth header.
   */
  send: (
    id: number,
    action: CuriosityProctorAction,
    proctorEventId: number | null,
    timeStamp: string,
  ): Promise<unknown> =>
    be.post(
      '/recordCuriosityProctorAction',
      // `proctor_event_id` is sent only when the catalog HAS this event_code: a row with an id
      // counts as an integrity flag, null still stores it on the timeline (handoff §3).
      { id, action, proctor_event_id: proctorEventId, time_stamp: timeStamp },
      { skipAuthLogout: true, silentOffline: true },
    ),

  /** Record one activity now, or queue it while offline. Swallows every failure. */
  record: (
    id: number,
    action: CuriosityProctorAction,
    proctorEventId: number | null,
    at: Date = new Date(),
  ): void => {
    const timeStamp = proctorTimestampIST(at);
    if (!isOnline()) {
      if (proctorQueue.length < PROCTOR_QUEUE_CAP) {
        proctorQueue.push({ id, action, proctorEventId, timeStamp });
      }
      return;
    }
    void curiosityProctor.send(id, action, proctorEventId, timeStamp).catch(() => {});
  },

  /** Send everything queued while offline, oldest first. Called ~2 s after reconnecting. */
  flush: (): void => {
    const pending = proctorQueue.splice(0, proctorQueue.length);
    for (const q of pending) {
      void curiosityProctor.send(q.id, q.action, q.proctorEventId, q.timeStamp).catch(() => {});
    }
  },

  /** Drop anything still queued — called when the attempt ends, so a later attempt can't
   *  flush stale rows. */
  clear: (): void => {
    proctorQueue.length = 0;
  },
};

interface Envelope<T> {
  status: number;
  message: string;
  data: T;
}

export const stuCuriosityAssessmentApi = {
  /** Real call — GET /getCuriosityAttempt?id=<id>&mode=preview. `id` is the real
   *  activity id (e.g. Activity Wall's `activity_id` for feature_id 44). */
  getAttemptPreview: (id: number): Promise<CuriosityAttemptPreview> =>
    be
      .get<Envelope<CuriosityAttemptPreview>>('/getCuriosityAttempt', {
        params: { id, mode: 'preview' },
      })
      .then((res) => res.data),

  /** ENTER the attempt — GET /getCuriosityAttempt?mode=live WITH `device`. Sending `device` is
   *  what marks this as an entry: it claims the lease (and can 409
   *  ATTEMPT_IN_PROGRESS_ELSEWHERE). `force: true` = the student chose "Continue here". Call it
   *  ONCE per entry — never for a refresh (see `readAttemptLive`). */
  enterAttemptLive: (
    id: number,
    attemptToken: string | undefined,
    force: boolean,
    resume = false,
  ): Promise<CuriosityAttemptLive> =>
    be
      .get<Envelope<CuriosityAttemptLive>>('/getCuriosityAttempt', {
        params: {
          id,
          mode: 'live',
          device: DEVICE,
          force: force ? 1 : 0,
          // Timer v2 §2: send resume=1 ONLY on a real re-entry after an exit (the Resume button) —
          // it re-anchors the clock + bumps resume_count. A plain live read / reconnect / refresh
          // must NOT send it (those go through readAttemptLive).
          ...(resume ? { resume: 1 } : {}),
          ...(attemptToken ? { attempt_token: attemptToken } : {}),
        },
      })
      .then((res) => res.data),

  /** Plain READ of the live attempt — same endpoint WITHOUT `device`, WITH the token. Changes
   *  nothing server-side; used for Retry, reconnect and foreground re-checks. Omitting the token
   *  here makes the server see a new device (the web bug the handoff warns about). */
  readAttemptLive: (id: number, attemptToken: string | undefined): Promise<CuriosityAttemptLive> =>
    be
      .get<Envelope<CuriosityAttemptLive>>('/getCuriosityAttempt', {
        params: { id, mode: 'live', ...(attemptToken ? { attempt_token: attemptToken } : {}) },
      })
      .then((res) => res.data),

  /** Real call — POST /gradeCuriosityQuestion. Blocks until scored (~2-6s).
   *  422/409/503 in-body errors surface as a thrown ApiError (see @core/api
   *  client's response interceptor) — the caller switches on `error.status`. */
  gradeQuestion: (
    id: number,
    question: string,
    attemptToken?: string,
  ): Promise<CuriosityGradedQuestion> =>
    be
      .post<
        Envelope<CuriosityGradedQuestion>
      >('/gradeCuriosityQuestion', { id, question, ...(attemptToken ? { attempt_token: attemptToken } : {}) }, GRADE_TIMEOUT)
      .then((res) => res.data),

  /** Timer-v2 heartbeat — POST /updateCuriosityTimer. The server owns the clock; it decrements only
   *  when a beat arrives, so `data.seconds_remaining` is AUTHORITATIVE (overwrite the local countdown
   *  with it). `remaining_seconds` sent here is audit-only (server ignores it). Call it every 2 min
   *  on the exam screen, on each proctor violation, and ONE final beat on exit — and PAUSE while the
   *  student is away (see AssessmentScreen). A lost lease 409s (ATTEMPT_TAKEN_OVER), same as other
   *  writes; a submitted attempt returns `{ seconds_remaining: 0, submitted: true }`. */
  updateTimer: (
    id: number,
    attemptToken: string | undefined,
    remainingSeconds: number | null,
  ): Promise<UpdateCuriosityTimerResult> =>
    be
      .post<Envelope<UpdateCuriosityTimerResult>>('/updateCuriosityTimer', {
        id,
        remaining_seconds: remainingSeconds,
        ...(attemptToken ? { attempt_token: attemptToken } : {}),
      })
      .then((res) => res.data),

  /** Real call — POST /submitCuriosity. Ends the attempt and generates the
   *  coach takeaway server-side; `data.already` is set instead of
   *  `questions_submitted` on a repeat submit. */
  submitCuriosity: (
    id: number,
    reason: CuriositySubmitReason,
    attemptToken?: string,
  ): Promise<CuriositySubmitResult> =>
    be
      .post<Envelope<CuriositySubmitResult>>('/submitCuriosity', {
        id,
        reason,
        ...(attemptToken ? { attempt_token: attemptToken } : {}),
      })
      .then((res) => res.data),

  /** Real call — GET /getCuriosityResults?id=<id>. Coaching (`nudge`/
   *  `stronger_rewrite`/`coach_takeaway`) is revealed only here. */
  getResults: (id: number): Promise<CuriosityResults> =>
    be
      .get<Envelope<CuriosityResults>>('/getCuriosityResults', { params: { id } })
      .then((res) => res.data),
};
