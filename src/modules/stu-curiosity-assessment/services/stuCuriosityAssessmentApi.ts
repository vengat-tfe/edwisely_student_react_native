// Curiosity Assessment student API. The full student flow — preview, live
// attempt, grading, submit, results — is wired to the real Lambda; the
// student always enters via Activity Wall (feature_id 44), which supplies a
// real assessment id, so there's no local inbox/list of its own.
import { Platform } from 'react-native';

import { ApiError, apiFor } from '@core/api';
import { env } from '@core/config/env';
import { storage } from '@core/storage';

import type {
  CuriosityAttemptLive,
  CuriosityAttemptPreview,
  CuriosityGradedQuestion,
  CuriosityResults,
  CuriositySubmitReason,
  CuriositySubmitResult,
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
  ): Promise<CuriosityAttemptLive> =>
    be
      .get<Envelope<CuriosityAttemptLive>>('/getCuriosityAttempt', {
        params: {
          id,
          mode: 'live',
          device: DEVICE,
          force: force ? 1 : 0,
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
