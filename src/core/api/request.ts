/**
 * Typed request helper. EVERY module API call goes through this — it guarantees
 * normalized ApiError on failure and unwraps `response.data`. Services define
 * their endpoints as thin wrappers over these.
 */
import axios, { type AxiosRequestConfig } from 'axios';

import { getNetworkSnapshot } from '../hooks/useNetwork';
import { showOfflineAlert } from '../utils/offline';
import { apiClient } from './client';
import { isOfflineError, normalizeError, offlineError } from './errors';

// Methods that represent a user ACTION (save / submit / send / delete). Offline, these
// get the "no internet" alert; reads (GET) abort silently — the offline banner + each
// screen's retry/error state already cover screen loads, so we don't popup on every one.
const ACTION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Auto-retry for TRANSPORT failures (the server never answered) right after the network
// returns. NetInfo commits "connected" the instant the OS reports it — a beat before the
// socket/DNS path is actually usable — so the first request fired on reconnect fails with a
// bare "Network Error" and used to need a manual retry (ISS_009). A short bounded backoff
// rides out that window so recovery is automatic.
const NO_RESPONSE_RETRIES = 2; // → up to 3 attempts total
const RETRY_BASE_MS = 700; // 700ms, then 1400ms
const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export const request = async <TResponse>(config: AxiosRequestConfig): Promise<TResponse> => {
  const isAction = ACTION_METHODS.has((config.method ?? 'GET').toUpperCase());
  // `silentOffline` opts a background/telemetry POST out of the offline ALERT only (it still
  // aborts and throws, so the caller can queue it) — see the flag's doc in client.ts. It must
  // NOT change `isAction` itself: that also gates the no-retry-on-timeout rule, and retrying a
  // timed-out POST would double-write (here: duplicate proctor rows in the faculty log).
  const alertsOffline = isAction && config.silentOffline !== true;

  // Block every call while offline so nothing silently hangs/half-runs. Action calls also
  // alert the user; the thrown offlineError flows through normal error handling so loaders
  // clean up. (`getNetworkSnapshot` is the cheap module-level NetInfo mirror.)
  const net = getNetworkSnapshot();
  // Gate on isConnected ONLY. isInternetReachable is a heuristic probe (to general internet,
  // not our API) that false-negatives on a good connection — blocking on it kills working
  // requests. A connected-but-no-WAN case falls through and is classified AFTER it fails
  // (see normalizeError).
  if (!net.isConnected) {
    if (alertsOffline) showOfflineAlert();
    throw offlineError();
  }

  for (let attempt = 0; ; attempt++) {
    try {
      const response = await apiClient.request<TResponse>(config);
      return response.data;
    } catch (error) {
      const normalized = normalizeError(error);
      // Retry ONLY a transport failure where the server sent no response (a 4xx/5xx has a
      // response and must not be retried). A connection error means the request never
      // reached the server, so retrying is safe even for an action; a TIMEOUT may have been
      // processed server-side, so timeouts are retried for READS only — never for an action
      // (a retried submit/create could double-write). Stop retrying if we've gone offline.
      const ax = axios.isAxiosError(error) ? error : null;
      const noResponse = !!ax && !ax.response;
      const isTimeout = ax?.code === 'ECONNABORTED';
      const canRetry =
        noResponse &&
        attempt < NO_RESPONSE_RETRIES &&
        (!isAction || !isTimeout) &&
        getNetworkSnapshot().isConnected;
      if (canRetry) {
        await delay(RETRY_BASE_MS * (attempt + 1));
        continue;
      }
      // connected-but-no-WAN — the pre-check above passed (isConnected true) but the
      // request still failed offline. Alert on an ACTION here so the user gets the "no internet"
      // message, exactly like the pre-request block, instead of a generic "something went wrong"
      // (the global handler intentionally stays quiet on offline to avoid double-popups).
      if (isOfflineError(normalized) && alertsOffline) {
        showOfflineAlert();
      }
      throw normalized;
    }
  }
};

export const api = {
  get: <T>(url: string, config?: AxiosRequestConfig): Promise<T> =>
    request<T>({ ...config, method: 'GET', url }),
  post: <T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> =>
    request<T>({ ...config, method: 'POST', url, data }),
  put: <T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> =>
    request<T>({ ...config, method: 'PUT', url, data }),
  patch: <T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> =>
    request<T>({ ...config, method: 'PATCH', url, data }),
  delete: <T>(url: string, config?: AxiosRequestConfig): Promise<T> =>
    request<T>({ ...config, method: 'DELETE', url }),
};

export type Api = typeof api;

/**
 * A scoped `api` bound to a DIFFERENT base URL (e.g. a module's own backend or a
 * Lambda). Same axios instance -> token injection + global error handling still
 * apply. Use when a module's APIs live on another host:
 *
 *   const lambda = apiFor(pickByEnv({ staging: '...', production: '...' }));
 *   export const profileApi = { list: () => lambda.get('/profiles') };
 */
export const apiFor = (baseURL: string): Api => ({
  get: <T>(url: string, config?: AxiosRequestConfig): Promise<T> =>
    api.get<T>(url, { ...config, baseURL }),
  post: <T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> =>
    api.post<T>(url, data, { ...config, baseURL }),
  put: <T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> =>
    api.put<T>(url, data, { ...config, baseURL }),
  patch: <T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> =>
    api.patch<T>(url, data, { ...config, baseURL }),
  delete: <T>(url: string, config?: AxiosRequestConfig): Promise<T> =>
    api.delete<T>(url, { ...config, baseURL }),
});
