// Server state for Logs & outcomes via TanStack Query. Explicit data generic so the
// result type is concrete (a bare useQuery would infer `data` as any).
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { outcomesApi } from '../services/outcomesApi';
import type { ImproveLogData, LogTab } from '../types';

export const outcomesKeys = {
  all: ['outcomes'] as const,
  improveLog: (tab: LogTab) => [...outcomesKeys.all, 'improveLog', tab] as const,
};

/** GET /getImproveLog?tab= — refetched per source filter, exactly like the web app. */
export const useImproveLog = (tab: LogTab): UseQueryResult<ImproveLogData, Error> =>
  useQuery({
    queryKey: outcomesKeys.improveLog(tab),
    queryFn: () => outcomesApi.getImproveLog(tab),
  });
