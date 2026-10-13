/**
 * The ONE axios instance. Modules never create their own (raw axios is ESLint-
 * banned in modules).
 *
 * Backend conventions handled here:
 *  - Auth token injected as `Authorization: Bearer <token>`.
 *  - This backend returns HTTP 200 for everything and puts the real status in the
 *    body ({ status: 4xx/5xx }). A response interceptor converts an in-body error
 *    status into a thrown ApiError (so modules handle errors uniformly).
 *  - In-body 401 → session is cleared via the onUnauthorized seam (-> Login).
 *  - Refresh-token flow is kept but DORMANT: it only runs once the backend starts
 *    returning a refreshToken (none today — single token). Until then, an expired
 *    token just logs the user out.
 */
import axios, { type AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';

import { env } from '@core/config/env';
import { tokenStorage, type AuthTokens } from '@core/storage';
import { logger } from '@core/utils/logger';

import { ApiError, apiErrorFromStatus, bodyErrorStatus } from './errors';

// Opt-out flag for BEST-EFFORT calls (background telemetry: proctoring logs, time-spent
// pushes…). A 401 there still refreshes + retries, but if it STILL fails the call just
// errors — it must never run the global logout seam. Rationale: one flaky endpoint rejecting
// a valid token was destroying a live exam session mid-test (first observed on the objective
// /logTabSwitch, which 401'd even with a freshly refreshed token; that endpoint has since been
// removed, but the same risk applies to every background call made DURING an exam — the
// proctoring logs and the subjective time-spent push, which all set this flag).
declare module 'axios' {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  export interface AxiosRequestConfig {
    /** true = a persistent 401 fails this request only; it never logs the user out. */
    skipAuthLogout?: boolean;
    /** true = BACKGROUND telemetry: never show the shared "No internet connection" alert when
     *  this call is blocked/fails offline (it still throws offlineError, so callers can queue
     *  it). For fire-and-forget logging the student never asked for — e.g. curiosity's
     *  recordCuriosityProctorAction — where an alert would interrupt a live attempt. */
    silentOffline?: boolean;
  }
}

type TimedConfig = InternalAxiosRequestConfig & { metadata?: { startTime: number } };
type RetriableConfig = TimedConfig & { _retry?: boolean };

/** Does this request opt out of the global logout-on-401 seam? */
const skipsLogout = (config?: { skipAuthLogout?: boolean }): boolean =>
  config?.skipAuthLogout === true;

// --- Dev request/response logging helpers ---------------------------------
// All of this is gated behind logger.api (a no-op outside __DEV__), so there is
// zero overhead in production builds.

/** Compose the absolute URL the way axios will (baseURL + url), for the log line. */
const fullUrl = (config: InternalAxiosRequestConfig): string => {
  const base = (config.baseURL ?? '').replace(/\/$/, '');
  const path = config.url ?? '';
  if (/^https?:\/\//i.test(path)) return path;
  return `${base}${path.startsWith('/') ? '' : '/'}${path}`;
};

/** Snapshot request headers for the dev-only API trace. The full Authorization
 *  (Bearer) token IS printed — this logging never runs in production (__DEV__). */
const safeHeaders = (config: InternalAxiosRequestConfig): Record<string, unknown> => {
  const merged: Record<string, unknown> = {};
  const raw = config.headers as unknown as Record<string, unknown> | undefined;
  if (raw) {
    for (const [key, value] of Object.entries(raw)) {
      if (typeof value === 'function' || value === undefined) continue;
      merged[key] = value;
    }
  }
  return merged;
};

const elapsedMs = (config?: TimedConfig): number | undefined => {
  const start = config?.metadata?.startTime;
  return typeof start === 'number' ? Date.now() - start : undefined;
};

export const apiClient: AxiosInstance = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

// --- Session-failure seam: app wires this to clear the Redux auth session, so
// core never imports the store (keeps the layer boundary clean). ---
let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (handler: (() => void) | null): void => {
  onUnauthorized = handler;
};
// Lets non-axios callers (e.g. native fetch writes) trigger the same logout seam
// when they hit an in-body 401.
export const handleUnauthorized = (): void => onUnauthorized?.();

// --- Global error-popup seam: the app wires this to a themed alert (GlobalErrorHost).
// Core never renders UI; it just notifies. The Query cache calls reportApiError. ---
let onApiError: ((error: ApiError) => void) | null = null;
export const setApiErrorHandler = (handler: ((error: ApiError) => void) | null): void => {
  onApiError = handler;
};
export const reportApiError = (error: ApiError): void => onApiError?.(error);

// --- Refresh flow: POST /auth/v2/refresh. The refresh_token is an httpOnly cookie
// (sent automatically by the native cookie store); we send the stored csrf token as
// X-CSRF-Token and read the new access_token + csrf_token from the body. ---
interface RefreshEnvelope {
  data?: { access_token?: string; csrf_token?: string; refresh_token_renewed?: boolean };
}
let refreshInFlight: Promise<AuthTokens | null> | null = null;

const refreshTokens = async (): Promise<AuthTokens | null> => {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const current = await tokenStorage.getTokens();
    // No csrf token -> cannot refresh; caller logs the user out. (Dev trace: this is why
    // /auth/v2/refresh is NOT called on a single-token session.)
    if (!current?.csrfToken) {
      logger.api('↻ REFRESH  SKIPPED — no csrfToken stored → /auth/v2/refresh NOT called (logout)');
      return null;
    }
    logger.api(`↻ REFRESH  → POST ${env.apiBaseUrl}/auth/v2/refresh`);
    try {
      // Bare client — no interceptors — to avoid a refresh loop. withCredentials so
      // the refresh_token cookie is included.
      const { data } = await axios.post<RefreshEnvelope>(
        `${env.apiBaseUrl}/auth/v2/refresh`,
        undefined,
        {
          timeout: 15000,
          withCredentials: true,
          headers: { 'X-CSRF-Token': current.csrfToken },
        },
      );
      const accessToken = data?.data?.access_token;
      if (!accessToken) {
        logger.api('↻ REFRESH  ✗ response had NO access_token → clearing session (logout)');
        await tokenStorage.clearTokens();
        return null;
      }
      const tokens: AuthTokens = {
        accessToken,
        csrfToken: data?.data?.csrf_token ?? current.csrfToken,
      };
      await tokenStorage.setTokens(tokens);
      logger.api('↻ REFRESH  ✓ SUCCESS — new access_token stored, retrying original request', {
        csrfRenewed: data?.data?.csrf_token != null,
        refreshTokenRenewed: data?.data?.refresh_token_renewed ?? false,
      });
      return tokens;
    } catch (error) {
      logger.api('↻ REFRESH  ✗ request FAILED → clearing session (logout)');
      logger.error(error, { scope: 'refreshTokens' });
      await tokenStorage.clearTokens();
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
};

apiClient.interceptors.request.use(async (config) => {
  // File uploads send a FormData body. The instance default forces
  // `Content-Type: application/json`, which stops React Native from setting the
  // required `multipart/form-data; boundary=…` header — so the upload can't be
  // parsed. Drop the header for FormData and let RN fill in the boundary.
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    delete (config.headers as unknown as Record<string, unknown>)['Content-Type'];
  }
  const tokens = await tokenStorage.getTokens();
  if (tokens?.accessToken) {
    config.headers.Authorization = `Bearer ${tokens.accessToken}`;
  }
  if (tokens?.csrfToken) {
    config.headers['X-CSRF-Token'] = tokens.csrfToken;
  }
  // ── API TRACE (dev only): one readable line per request. The matching response
  // is logged in the response interceptor below.
  (config as TimedConfig).metadata = { startTime: Date.now() };
  const method = (config.method ?? 'GET').toUpperCase();
  logger.api(`▶ REQUEST  ${method} ${fullUrl(config)}`, {
    params: config.params ?? undefined,
    body: config.data ?? undefined,
    headers: safeHeaders(config),
  });
  return config;
});

apiClient.interceptors.response.use(
  // SUCCESS (HTTP 2xx): this backend may still signal an error IN THE BODY.
  async (response) => {
    const config = response.config as TimedConfig;
    const method = (config.method ?? 'GET').toUpperCase();
    const ms = elapsedMs(config);
    const tag = ms !== undefined ? ` (${ms}ms)` : '';
    const status = bodyErrorStatus(response.data);
    if (status !== null) {
      const serverMessage =
        typeof (response.data as { message?: unknown })?.message === 'string'
          ? (response.data as { message: string }).message
          : undefined;
      // In-body failure (HTTP was 200 but body carries the real status).
      logger.api(`✗ RESPONSE ${status} ${method} ${fullUrl(config)}${tag} (in-body error)`, {
        message: serverMessage,
        body: response.data,
      });
      // Backend quirk: missing token = 401, but invalid/expired token = 500 with
      // an "invalid token / log in again" message. Treat both as auth failures.
      const isAuthError =
        status === 401 ||
        (serverMessage !== undefined &&
          /invalid token|log ?in again|token is missing/i.test(serverMessage));
      if (isAuthError) {
        // On 401, try a token refresh + retry the original request ONCE; only log
        // the user out if the refresh fails.
        const original = response.config as RetriableConfig;
        const bestEffort = skipsLogout(original);
        logger.api(
          `⚠ AUTH 401 (in-body) ${method} ${fullUrl(config)} → ${
            original._retry
              ? bestEffort
                ? 'already retried, failing this call only (best-effort)'
                : 'already retried, logging out'
              : 'triggering refresh'
          }`,
        );
        if (!original._retry) {
          original._retry = true;
          const refreshed = await refreshTokens();
          if (refreshed) {
            original.headers.Authorization = `Bearer ${refreshed.accessToken}`;
            if (refreshed.csrfToken) original.headers['X-CSRF-Token'] = refreshed.csrfToken;
            return apiClient(original);
          }
        }
        if (!bestEffort) onUnauthorized?.();
        throw apiErrorFromStatus(401, serverMessage);
      }
      throw apiErrorFromStatus(status, serverMessage, response.data);
    }
    // Success (real 200): log a concise one-line trace only — the response BODY is
    // printed only for non-200 (in-body errors above, transport errors below).
    logger.api(`◀ RESPONSE ${response.status} ${method} ${fullUrl(config)}${tag}`);
    return response;
  },
  // Genuine HTTP errors (network, real 4xx/5xx). Refresh path is dormant for now.
  async (error: AxiosError) => {
    const original = error.config as RetriableConfig | undefined;
    const method = (original?.method ?? 'GET').toUpperCase();
    const ms = elapsedMs(original);
    const tag = ms !== undefined ? ` (${ms}ms)` : '';
    const url = original ? fullUrl(original) : (error.config?.url ?? '?');
    logger.api(`✗ ERROR ${error.response?.status ?? error.code ?? 'ERR'} ${method} ${url}${tag}`, {
      code: error.code,
      message: error.message,
      responseBody: error.response?.data,
    });
    const bestEffort = skipsLogout(original);
    if (error.response?.status === 401) {
      logger.api(
        `⚠ AUTH 401 (http) ${method} ${url} → ${
          original?._retry
            ? bestEffort
              ? 'already retried, failing this call only (best-effort)'
              : 'already retried, logging out'
            : original
              ? 'triggering refresh'
              : 'no config, cannot retry'
        }`,
      );
    }
    if (error.response?.status === 401 && original && !original._retry) {
      original._retry = true;
      const tokens = await refreshTokens();
      if (tokens) {
        original.headers.Authorization = `Bearer ${tokens.accessToken}`;
        return apiClient(original);
      }
      if (!bestEffort) onUnauthorized?.();
    }
    return Promise.reject(error);
  },
);
