/**
 * Typed request helper. EVERY module API call goes through this — it guarantees
 * normalized ApiError on failure and unwraps `response.data`. Services define
 * their endpoints as thin wrappers over these.
 */
import type { AxiosRequestConfig } from 'axios';

import { getNetworkSnapshot } from '../hooks/useNetwork';
import { showOfflineAlert } from '../utils/offline';
import { apiClient } from './client';
import { isOfflineError, normalizeError, offlineError } from './errors';

// Methods that represent a user ACTION (save / submit / send / delete). Offline, these
// get the "no internet" alert; reads (GET) abort silently — the offline banner + each
// screen's retry/error state already cover screen loads, so we don't popup on every one.
const ACTION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export const request = async <TResponse>(config: AxiosRequestConfig): Promise<TResponse> => {
  // Block every call while offline so nothing silently hangs/half-runs. Action calls also
  // alert the user; the thrown offlineError flows through normal error handling so loaders
  // clean up. (`getNetworkSnapshot` is the cheap module-level NetInfo mirror.)
  const net = getNetworkSnapshot();
  // Gate on isConnected ONLY. isInternetReachable is a heuristic probe (to general internet,
  // not our API) that false-negatives on a good connection — blocking on it kills working
  // requests. A connected-but-no-WAN case falls through and is classified AFTER it fails
  // (see normalizeError).
  if (!net.isConnected) {
    if (ACTION_METHODS.has((config.method ?? 'GET').toUpperCase())) showOfflineAlert();
    throw offlineError();
  }
  try {
    const response = await apiClient.request<TResponse>(config);
    return response.data;
  } catch (error) {
    const normalized = normalizeError(error);
    // connected-but-no-WAN — the pre-check above passed (isConnected true) but the
    // request still failed offline. Alert on an ACTION here so the user gets the "no internet"
    // message, exactly like the pre-request block, instead of a generic "something went wrong"
    // (the global handler intentionally stays quiet on offline to avoid double-popups).
    if (isOfflineError(normalized) && ACTION_METHODS.has((config.method ?? 'GET').toUpperCase())) {
      showOfflineAlert();
    }
    throw normalized;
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
