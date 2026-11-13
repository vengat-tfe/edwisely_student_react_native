// Self-learning (Personalized Learning) API — MOBILE_HANDOFF_self_learning.md §16.
// One API-gateway host; the stage tracks the build (test / vapt — the same stages the web uses)
// via env.environment.appEnvironment. Bound with apiFor(...) so the Bearer token, the
// in-body-error → ApiError conversion (this API answers HTTP 200 with `{status: 409, code}`
// for errors) and the global offline handling all apply. Thin wrappers — no logic here.
import { ApiError, apiFor } from '@core/api';
import { env } from '@core/config/env';
import { storage } from '@core/storage';

import type {
  SLAdaptiveAnswerResult,
  SLAdaptiveStep,
  SLAttemptPayload,
  SLCaseChatResult,
  SLCodeRunStatus,
  SLContentPayload,
  SLCuriosityAskResult,
  SLFileView,
  SLPath,
  SLProctorEvent,
  SLResponse,
  SLResult,
  SLSubmitResult,
  SLSummary,
  SLUploadInit,
} from '../selflearn/types';

const pl = apiFor(
  `https://55ljekih3j.execute-api.ap-south-1.amazonaws.com/${env.environment.appEnvironment}/pl`,
);

// The web uses 45 s for every call, 10 s for the adaptive pair (so the test can fall back to
// its local bank). The shared client default is 15 s.
const LONG = { timeout: 45_000 };
const ADAPTIVE = { timeout: 10_000 };
// Background writes (heartbeat, autosave, proctor events, card time) — never the offline alert
// and never a logout on a stray 401 mid-attempt (see client.ts flags).
const BACKGROUND = { silentOffline: true, skipAuthLogout: true };
// Foreground writes inside an attempt: no global "No internet" dialog either (it stays up until
// tapped, even once the connection is back — ISS_040). The players show the error inline and the
// frame shows an offline banner that clears by itself.
const IN_ATTEMPT = { ...LONG, silentOffline: true };

interface Envelope<T> {
  status: number;
  message?: string;
  data: T;
}
const unwrap = <T>(p: Promise<Envelope<T>>): Promise<T> => p.then((r) => r.data);

// ── device_id ── one per app install (handoff open question 4: decided per install), so another
// phone or the web counts as "elsewhere" for the attempt lease. MMKV survives logout.
const DEVICE_KEY = 'course.selfLearn.deviceId';
export const slDeviceId = (): string => {
  let id = storage.getString(DEVICE_KEY);
  if (!id) {
    id = `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    storage.setString(DEVICE_KEY, id);
  }
  return id;
};

/** The machine-readable `code` of a self-learning error (handoff §17), if any. */
export const slErrorCode = (e: unknown): string | undefined => {
  if (!(e instanceof ApiError)) return undefined;
  const body = e.body as { code?: unknown } | undefined;
  return typeof body?.code === 'string' ? body.code : undefined;
};
/** The server's user-facing message for a self-learning error. */
export const slErrorMessage = (
  e: unknown,
  fallback = 'Something went wrong. Please try again.',
): string => {
  if (e instanceof ApiError && typeof e.details === 'string' && e.details.trim()) return e.details;
  return fallback;
};
/** A transport failure or 5xx (the adaptive test falls back to its local bank on these only). */
export const slIsTransient = (e: unknown): boolean =>
  e instanceof ApiError && ['network', 'timeout', 'server', 'offline'].includes(e.kind);

/** Seconds until a `cooldown` start error lifts (`details.retry_after_sec`), if given. */
export const slRetryAfter = (e: unknown): number | null => {
  if (!(e instanceof ApiError)) return null;
  const d = (e.body as { details?: { retry_after_sec?: unknown } } | undefined)?.details;
  const n = Number(d?.retry_after_sec);
  return Number.isFinite(n) && n > 0 ? Math.ceil(n) : null;
};

export interface SLAttemptRef {
  attempt_id: number;
  lease_token: string;
}

export const selfLearnApi = {
  // ── path + content ──
  getSummary: (csmId: number): Promise<SLSummary> =>
    unwrap(
      pl.get<Envelope<{ summary: SLSummary }>>('/getPath', {
        ...LONG,
        params: { college_subject_mapping_id: csmId, view: 'summary' },
      }),
    ).then((d) => d.summary ?? { has_path: false }),

  getPath: (csmId: number): Promise<SLPath | null> =>
    unwrap(
      pl.get<Envelope<{ path: SLPath | null }>>('/getPath', {
        ...LONG,
        params: { college_subject_mapping_id: csmId },
      }),
    ).then((d) => d.path ?? null),

  getContent: (blockId: number): Promise<SLContentPayload> =>
    unwrap(
      pl.get<Envelope<SLContentPayload>>('/getContent', { ...LONG, params: { block_id: blockId } }),
    ),

  markContentProgress: (body: {
    block_id: number;
    card_id?: number;
    time_spent_sec: number;
    mark_complete?: boolean;
    /** The student moved past this card with Next — what `all_cards` completion counts. */
    read?: boolean;
  }): Promise<{ completed: boolean; time_spent_sec: number }> =>
    unwrap(
      pl.post<Envelope<{ completed: boolean; time_spent_sec: number }>>(
        '/markContentProgress',
        body,
        body.mark_complete ? LONG : { ...LONG, ...BACKGROUND },
      ),
    ),

  // ── attempts ──
  startAttempt: (blockId: number, force = false): Promise<SLAttemptPayload> =>
    unwrap(
      pl.post<Envelope<SLAttemptPayload>>(
        '/startAttempt',
        { block_id: blockId, device_id: slDeviceId(), ...(force ? { force: true } : {}) },
        IN_ATTEMPT,
      ),
    ),

  saveAnswer: (
    ref: SLAttemptRef,
    body: {
      pl_question_id?: number;
      response?: SLResponse;
      marked_for_review?: boolean;
      time_spent_sec: number;
    },
  ): Promise<{ saved: boolean }> =>
    unwrap(
      pl.post<Envelope<{ saved: boolean }>>(
        '/saveAnswer',
        { ...ref, ...body },
        { ...LONG, ...BACKGROUND },
      ),
    ),

  /** Re-read an attempt without counting an open — for fresh presigned links (§20 #18). The
   *  lease is echoed only while it is still this device's. */
  getAttempt: (ref: SLAttemptRef): Promise<SLAttemptPayload> =>
    unwrap(
      pl.get<Envelope<SLAttemptPayload>>('/getAttempt', {
        ...LONG,
        ...BACKGROUND,
        params: { attempt_id: ref.attempt_id, lease_token: ref.lease_token },
      }),
    ),
  heartbeat: (
    ref: SLAttemptRef,
    begin = false,
  ): Promise<{ remaining_sec: number | null; status: string }> =>
    unwrap(
      pl.post<Envelope<{ remaining_sec: number | null; status: string }>>(
        '/heartbeat',
        { ...ref, ...(begin ? { begin: true } : {}) },
        { ...LONG, ...BACKGROUND },
      ),
    ),

  proctorEvents: (ref: SLAttemptRef, events: SLProctorEvent[]): Promise<{ recorded: number }> =>
    unwrap(
      pl.post<Envelope<{ recorded: number }>>(
        '/proctorEvents',
        { ...ref, events: events.slice(0, 50) },
        { ...LONG, ...BACKGROUND },
      ),
    ),

  adaptiveNext: (ref: SLAttemptRef): Promise<SLAdaptiveStep> =>
    unwrap(pl.post<Envelope<SLAdaptiveStep>>('/adaptiveNext', ref, { ...ADAPTIVE, ...BACKGROUND })),

  adaptiveAnswer: (
    ref: SLAttemptRef,
    body: {
      pl_question_id: number;
      response: SLResponse;
      time_spent_sec: number;
      serve_next?: boolean;
      from_default?: boolean;
    },
  ): Promise<SLAdaptiveAnswerResult> =>
    unwrap(
      pl.post<Envelope<SLAdaptiveAnswerResult>>(
        '/adaptiveAnswer',
        { ...ref, ...body },
        { ...ADAPTIVE, ...BACKGROUND },
      ),
    ),

  submitAttempt: (
    ref: SLAttemptRef,
    body: {
      submit_type?: 'proctor';
      reason?: 'tab_limit' | 'fullscreen_limit';
      time_spent_sec?: number;
      pl_question_id?: number;
    } = {},
  ): Promise<SLSubmitResult> =>
    unwrap(pl.post<Envelope<SLSubmitResult>>('/submitAttempt', { ...ref, ...body }, IN_ATTEMPT)),

  getResult: (attemptId: number): Promise<SLResult> =>
    unwrap(
      pl.get<Envelope<SLResult>>('/getResult', { ...LONG, params: { attempt_id: attemptId } }),
    ),

  // ── coding (§11.4) ──
  codeRun: (
    ref: SLAttemptRef,
    body: {
      pl_question_id: number;
      language: string;
      code: string;
      mode: 'samples' | 'custom' | 'all';
      stdin?: string;
      time_spent_sec?: number;
    },
  ): Promise<{ run_id: number; ticket_id: string; status: string }> =>
    unwrap(
      pl.post<Envelope<{ run_id: number; ticket_id: string; status: string }>>(
        '/code/run',
        { ...ref, ...body },
        IN_ATTEMPT,
      ),
    ),
  codeRunStatus: (runId: number): Promise<SLCodeRunStatus> =>
    unwrap(
      pl.get<Envelope<SLCodeRunStatus>>('/code/runStatus', {
        ...LONG,
        ...BACKGROUND,
        params: { run_id: runId },
      }),
    ),

  // ── curiosity + case study (§11.6–§11.7) — AI-graded, so the long timeout ──
  curiosityAsk: (
    ref: SLAttemptRef,
    body: { question_text: string; time_spent_sec?: number },
  ): Promise<SLCuriosityAskResult> =>
    unwrap(
      pl.post<Envelope<SLCuriosityAskResult>>('/curiosity/ask', { ...ref, ...body }, IN_ATTEMPT),
    ),
  caseStudySelect: (ref: SLAttemptRef, plQuestionId?: number): Promise<SLAttemptPayload> =>
    unwrap(
      pl.post<Envelope<SLAttemptPayload>>(
        '/caseStudy/select',
        { ...ref, ...(plQuestionId ? { pl_question_id: plQuestionId } : {}) },
        IN_ATTEMPT,
      ),
    ),
  caseStudyChat: (
    ref: SLAttemptRef,
    body: { message: string; time_spent_sec?: number },
  ): Promise<SLCaseChatResult> =>
    unwrap(pl.post<Envelope<SLCaseChatResult>>('/caseStudy/chat', { ...ref, ...body }, IN_ATTEMPT)),

  // ── uploads (§16.6) — presigned multipart ──
  uploadInitiate: (
    ref: SLAttemptRef,
    body: {
      pl_question_id: number;
      kind: 'upload' | 'sheet' | 'video_take' | 'thumbnail';
      file_name: string;
      mime?: string;
      size_bytes?: number;
      meta?: Record<string, unknown>;
    },
  ): Promise<SLUploadInit> =>
    unwrap(pl.post<Envelope<SLUploadInit>>('/upload/initiate', { ...ref, ...body }, IN_ATTEMPT)),
  uploadPartUrls: (
    fileId: number,
    fromPart: number,
  ): Promise<{ file_id: number; parts: SLUploadInit['parts'] }> =>
    unwrap(
      pl.post<Envelope<{ file_id: number; parts: SLUploadInit['parts'] }>>(
        '/upload/partUrls',
        { file_id: fileId, from_part: fromPart },
        { ...LONG, ...BACKGROUND },
      ),
    ),
  uploadComplete: (body: {
    file_id: number;
    duration_sec?: number;
    meta?: Record<string, unknown>;
    time_spent_sec?: number;
  }): Promise<SLFileView> =>
    unwrap(pl.post<Envelope<SLFileView>>('/upload/complete', body, { ...LONG, ...BACKGROUND })),
  uploadAbort: (fileId: number): Promise<unknown> =>
    unwrap(
      pl.post<Envelope<unknown>>('/upload/abort', { file_id: fileId }, { ...LONG, ...BACKGROUND }),
    ),
  uploadRemove: (fileId: number): Promise<unknown> =>
    unwrap(pl.post<Envelope<unknown>>('/upload/remove', { file_id: fileId }, IN_ATTEMPT)),
  uploadSelectTake: (fileId: number, timeSpentSec?: number): Promise<unknown> =>
    unwrap(
      pl.post<Envelope<unknown>>(
        '/upload/selectTake',
        { file_id: fileId, ...(timeSpentSec ? { time_spent_sec: timeSpentSec } : {}) },
        IN_ATTEMPT,
      ),
    ),

  // ── flow actions (§14.5) — each returns the recomputed path ──
  moveOn: (partId: number): Promise<SLPath> =>
    unwrap(pl.post<Envelope<{ path: SLPath }>>('/flow/moveOn', { part_id: partId }, LONG)).then(
      (d) => d.path,
    ),
  requestReview: (partId: number, note?: string): Promise<SLPath> =>
    unwrap(
      pl.post<Envelope<{ path: SLPath }>>(
        '/flow/requestReview',
        { part_id: partId, ...(note ? { note } : {}) },
        LONG,
      ),
    ).then((d) => d.path),
  reviewDone: (partId: number, topicId: number): Promise<SLPath> =>
    unwrap(
      pl.post<Envelope<{ path: SLPath }>>(
        '/flow/reviewDone',
        { part_id: partId, topic_id: topicId },
        LONG,
      ),
    ).then((d) => d.path),
};
