import axios from 'axios';

import { getNetworkSnapshot } from '../hooks/useNetwork';
import { OFFLINE_MESSAGE } from '../utils/offline';

/** Normalized error every API call throws — modules switch on `kind`, never status codes. */
export type ApiErrorKind =
  | 'offline'
  | 'network'
  | 'timeout'
  | 'unauthorized'
  | 'forbidden'
  | 'notFound'
  | 'validation'
  | 'server'
  | 'unknown';

export interface NormalizedApiError {
  kind: ApiErrorKind;
  status?: number;
  /** i18n key (errors.*) — translate at the UI layer. */
  messageKey: string;
  /** Raw server payload for debugging / field-level errors. */
  details?: unknown;
}

export class ApiError extends Error implements NormalizedApiError {
  readonly kind: ApiErrorKind;
  readonly status?: number;
  readonly messageKey: string;
  readonly details?: unknown;

  constructor(init: NormalizedApiError) {
    super(init.messageKey);
    this.name = 'ApiError';
    this.kind = init.kind;
    this.status = init.status;
    this.messageKey = init.messageKey;
    this.details = init.details;
  }
}

const kindFromStatus = (status: number): ApiErrorKind => {
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'notFound';
  // This backend uses in-body 204 for validation failures (e.g.
  // "start_time must be in the future") — treat it like 400/422.
  if (status === 204 || status === 422 || status === 400) return 'validation';
  if (status >= 500) return 'server';
  return 'unknown';
};

const messageKeyFor: Record<ApiErrorKind, string> = {
  offline: 'errors.offline',
  network: 'errors.network',
  timeout: 'errors.timeout',
  unauthorized: 'errors.unauthorized',
  forbidden: 'errors.forbidden',
  notFound: 'errors.notFound',
  validation: 'errors.validation',
  server: 'errors.server',
  unknown: 'errors.unknown',
};

/** The error thrown (before any request goes out) when the device is offline. `details`
 *  carries the user-facing copy so any error-display path shows the right message. */
export const offlineError = (): ApiError =>
  new ApiError({ kind: 'offline', messageKey: messageKeyFor.offline, details: OFFLINE_MESSAGE });

/** True when an error is the offline one (already alerted by the api layer). Use it in a
 *  catch to SKIP a screen's own inline/"something went wrong" error for offline. */
export const isOfflineError = (error: unknown): boolean =>
  error instanceof ApiError && error.kind === 'offline';

/** Build an ApiError from a numeric status code (used for this backend's IN-BODY errors). */
export const apiErrorFromStatus = (status: number, serverMessage?: string): ApiError => {
  const kind = kindFromStatus(status);
  return new ApiError({ kind, status, messageKey: messageKeyFor[kind], details: serverMessage });
};

/**
 * The Edwisely backend returns HTTP 200 for everything and puts the REAL status in
 * the body (e.g. { status: 422, message }). This detects that: returns the error
 * status if the body represents a failure, else null (a real success).
 *
 * Note: in-body `204` is NOT "no content" here — this backend uses it to signal a
 * validation error (see MOBILE_LIVE_CLASS.md §12), so it must be flagged too.
 * Only `200` is a success envelope.
 */
export const bodyErrorStatus = (data: unknown): number | null => {
  if (data && typeof data === 'object') {
    const obj = data as { status?: unknown; success?: unknown };
    // This backend uses 200 = success; ANY other in-body status is an error
    // (e.g. 204 = validation/business rule). 401 is routed to logout upstream.
    if (typeof obj.status === 'number' && obj.status !== 200) return obj.status;
    if (obj.success === false) return 422;
  }
  return null;
};

/** Convert any thrown value (usually an AxiosError) into an ApiError. */
export const normalizeError = (error: unknown): ApiError => {
  if (error instanceof ApiError) return error;

  if (axios.isAxiosError(error)) {
    // A response came back → classify by status (5xx → server, 4xx → …).
    if (error.response) {
      const kind = kindFromStatus(error.response.status);
      // Even on a REAL HTTP error (400/500/…) this backend returns its standard
      // { status, message, data } envelope. Surface that message the SAME way the in-body
      // (HTTP-200) path does — the alert host renders `details` when it's a string, else the
      // generic messageKey — by lifting the top-level `message` into `details`.
      const body: unknown = error.response.data;
      const bodyMessage =
        body && typeof body === 'object' ? (body as { message?: unknown }).message : undefined;
      const serverMessage = typeof bodyMessage === 'string' ? bodyMessage.trim() : undefined;
      return new ApiError({
        kind,
        status: error.response.status,
        messageKey: messageKeyFor[kind],
        // Prefer the backend message; fall back to the raw body when there's no usable one
        // (a non-JSON string body shows as-is; a message-less object isn't a string, so the
        // alert falls back to the generic message).
        details: serverMessage || body,
      });
    }
    // NO response: a timeout (ECONNABORTED — how iOS surfaces a hung request) or a network
    // error (how Android surfaces the same). SAME underlying cause = "server didn't answer".
    // Keep the kinds distinct for logging, but pick the USER message by whether the DEVICE
    // has usable internet — never blame the user's connection when it's our server that's
    // down/slow.
    const kind: ApiErrorKind = error.code === 'ECONNABORTED' ? 'timeout' : 'network';
    const net = getNetworkSnapshot();
    // Covers "no interface" AND "connected to Wi-Fi with no real WAN" (probe → false).
    const deviceOffline = !net.isConnected || net.isInternetReachable === false;
    return deviceOffline
      ? new ApiError({ kind, messageKey: messageKeyFor.offline, details: OFFLINE_MESSAGE })
      : new ApiError({ kind, messageKey: 'errors.serverUnreachable' });
  }

  return new ApiError({ kind: 'unknown', messageKey: messageKeyFor.unknown, details: error });
};
