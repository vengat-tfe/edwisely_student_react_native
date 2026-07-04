// Server state for Logs & outcomes via TanStack Query. Explicit data generic so the
// result type is concrete (a bare useQuery would infer `data` as any).
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { outcomesApi } from '../services/outcomesApi';
import type { ImproveLogData } from '../types';

export const outcomesKeys = {
  all: ['outcomes'] as const,
  improveLog: () => [...outcomesKeys.all, 'improveLog'] as const,
};

export const useImproveLog = (): UseQueryResult<ImproveLogData, Error> =>
  useQuery({ queryKey: outcomesKeys.improveLog(), queryFn: outcomesApi.getImproveLog });
