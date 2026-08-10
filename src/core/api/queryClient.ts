/**
 * Shared TanStack Query client. ALL server state flows through this — modules
 * use useQuery/useMutation, never store fetched data in Redux.
 *
 * GLOBAL ERROR POPUP: every failed query/mutation routes its error to the
 * `reportApiError` seam (the app shows a themed alert with OK), EXCEPT:
 *   - 'unauthorized' (the api client already redirects to Login), and
 *   - calls that opt out with `meta: { silent: true }` (e.g. to show inline).
 * So screens don't each handle API errors.
 */
import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';

import { logger } from '@core/utils/logger';

import { reportApiError } from './client';
import { ApiError, normalizeError } from './errors';

const shouldPopup = (error: unknown, meta?: Record<string, unknown>): boolean => {
  if (meta?.silent === true) return false;
  // `silentKinds`: suppress the global popup for specific ApiError kinds only, so a
  // screen can own that case with a single tailored message (e.g. Discussions shows one
  // "Removed from Channel" alert instead of three generic ones when its detail/messages/
  // files calls all 403/404 at once). Other error kinds on the same query still popup.
  if (error instanceof ApiError && Array.isArray(meta?.silentKinds)) {
    if ((meta.silentKinds as string[]).includes(error.kind)) return false;
  }
  // Offline is owned by the api request layer (it alerts on action calls; reads fall back
  // to the offline banner) — never double-popup it here. Auth → redirect, not a popup.
  if (error instanceof ApiError) return error.kind !== 'unauthorized' && error.kind !== 'offline';
  return true; // non-ApiError (unexpected) -> still surface it
};

const present = (error: unknown, meta?: Record<string, unknown>): void => {
  const normalized = normalizeError(error);
  const ctx = {
    kind: normalized.kind,
    status: normalized.status,
    // Surface the backend message in the Metro log (it's also what the popup shows).
    message: typeof normalized.details === 'string' ? normalized.details : normalized.messageKey,
  };
  // Auth errors are handled by the api client's redirect. Every other API error is
  // surfaced to the user — the global popup (with the backend message) or inline for
  // `silent` calls — so log at debug only and keep them ALL out of the dev LogBox
  // (console.error), which was just redundant noise on top of the popup.
  logger.debug('API error', ctx);
  if (normalized.kind === 'unauthorized') return;
  if (shouldPopup(normalized, meta)) reportApiError(normalized);
};

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => present(error, query.meta),
  }),
  mutationCache: new MutationCache({
    onError: (error, _vars, _ctx, mutation) => present(error, mutation.meta),
  }),
  defaultOptions: {
    queries: {
      staleTime: 5_000,
      gcTime: 5 * 60_000,
      retry: (failureCount, error) => {
        // Never retry auth/permission/not-found errors; retry transient ones twice.
        if (error instanceof ApiError) {
          if (['unauthorized', 'forbidden', 'notFound', 'validation'].includes(error.kind)) {
            return false;
          }
        }
        return failureCount < 2;
      },
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: false,
    },
  },
});
