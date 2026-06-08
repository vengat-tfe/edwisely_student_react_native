/**
 * Typed request helper. EVERY module API call goes through this — it guarantees
 * normalized ApiError on failure and unwraps `response.data`. Services define
 * their endpoints as thin wrappers over these.
 */
import type { AxiosRequestConfig } from 'axios';

import { apiClient } from './client';
import { normalizeError } from './errors';

export const request = async <TResponse>(config: AxiosRequestConfig): Promise<TResponse> => {
  try {
    const response = await apiClient.request<TResponse>(config);
    return response.data;
  } catch (error) {
    throw normalizeError(error);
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
