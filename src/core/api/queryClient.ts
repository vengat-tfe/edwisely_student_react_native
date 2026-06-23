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
  if (error instanceof ApiError) return error.kind !== 'unauthorized';
  return true; // non-ApiError (unexpected) -> still surface it
};

const present = (error: unknown, meta?: Record<string, unknown>): void => {
  const normalized = normalizeError(error);
  const ctx = { kind: normalized.kind, status: normalized.status };
  // Auth errors are handled by the api client's redirect — keep them out of the dev
  // red-box. Everything else logs at error level (dev red-box + Metro), even when a
  // screen owns the inline popup (meta.silent); only the global popup stays gated.
  if (normalized.kind === 'unauthorized') {
    logger.debug('API error (suppressed)', ctx);
    return;
  }
  logger.error(normalized, ctx);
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
      staleTime: 15_000,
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
