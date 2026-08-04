// Server state for Logs & outcomes via TanStack Query. Explicit data generic so the
// result type is concrete (a bare useQuery would infer `data` as any).
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { outcomesApi } from '../services/outcomesApi';
import type { ImproveLogData, LogTab, TrackDetail } from '../types';

export const outcomesKeys = {
  all: ['outcomes'] as const,
  improveLog: (tab: LogTab) => [...outcomesKeys.all, 'improveLog', tab] as const,
  track: (id: number) => [...outcomesKeys.all, 'track', id] as const,
};

/** GET /getImproveLog?tab= — refetched per source filter, exactly like the web app. */
export const useImproveLog = (tab: LogTab): UseQueryResult<ImproveLogData, Error> =>
  useQuery({
    queryKey: outcomesKeys.improveLog(tab),
    queryFn: () => outcomesApi.getImproveLog(tab),
  });

/**
 * GET /getTrack?track_id= — the linked track's steps for the log drawer. Fetched
 * lazily, only while a drawer with a linked track is open (`trackId` null → idle).
 */
export const useLogTrack = (trackId: number | null): UseQueryResult<TrackDetail, Error> =>
  useQuery({
    queryKey: outcomesKeys.track(trackId ?? 0),
    queryFn: () => outcomesApi.getTrack(trackId as number),
    enabled: trackId != null,
    staleTime: 30_000,
  });
