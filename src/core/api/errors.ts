import axios from 'axios';

/** Normalized error every API call throws — modules switch on `kind`, never status codes. */
export type ApiErrorKind =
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
  network: 'errors.network',
  timeout: 'errors.timeout',
  unauthorized: 'errors.unauthorized',
  forbidden: 'errors.forbidden',
  notFound: 'errors.notFound',
  validation: 'errors.validation',
  server: 'errors.server',
  unknown: 'errors.unknown',
};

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
    if (error.code === 'ECONNABORTED') {
      return new ApiError({ kind: 'timeout', messageKey: messageKeyFor.timeout });
    }
    if (error.response) {
      const kind = kindFromStatus(error.response.status);
      return new ApiError({
        kind,
        status: error.response.status,
        messageKey: messageKeyFor[kind],
        details: error.response.data,
      });
    }
    return new ApiError({ kind: 'network', messageKey: messageKeyFor.network });
  }

  return new ApiError({ kind: 'unknown', messageKey: messageKeyFor.unknown, details: error });
};
