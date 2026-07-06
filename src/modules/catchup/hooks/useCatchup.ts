// Server state for catch-up tracks via TanStack Query. Explicit data generics so
// results are concrete (a bare useQuery would infer `data` as any).
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { catchupApi } from '../services/catchupApi';
import type { MyTracks, Subject, WeakTopicsData } from '../apiTypes';

export const catchupKeys = {
  all: ['catchup'] as const,
  tracks: () => [...catchupKeys.all, 'tracks'] as const,
  track: (id: number) => [...catchupKeys.all, 'track', id] as const,
  subjects: () => [...catchupKeys.all, 'subjects'] as const,
  weakTopics: (csm: number) => [...catchupKeys.all, 'weakTopics', csm] as const,
};

/** GET /getTracks — my active + completed tracks. `enabled` gates it to the tab. */
export const useTracks = (enabled = true): UseQueryResult<MyTracks, Error> =>
  useQuery({ queryKey: catchupKeys.tracks(), queryFn: catchupApi.getTracks, enabled });

/** The subjects list for the picker (reused Activity Wall facet). */
export const useSubjects = (enabled = true): UseQueryResult<Subject[], Error> =>
  useQuery({ queryKey: catchupKeys.subjects(), queryFn: catchupApi.getSubjects, enabled });

/** GET /getWeakTopics?csm= — weak topics for the chosen subject. */
export const useWeakTopics = (csm: number | null): UseQueryResult<WeakTopicsData, Error> =>
  useQuery({
    queryKey: catchupKeys.weakTopics(csm ?? 0),
    queryFn: () => catchupApi.getWeakTopics(csm as number),
    enabled: csm != null,
  });
