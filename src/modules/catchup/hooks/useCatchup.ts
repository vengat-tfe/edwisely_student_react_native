// Server state for catch-up tracks via TanStack Query. Explicit data generics so
// results are concrete (a bare useQuery would infer `data` as any).
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { catchupApi } from '../services/catchupApi';
import type {
  CourseInsightsData,
  CsmUnits,
  MyTracks,
  Subject,
  TrackRunner,
  WeakTopicsData,
} from '../apiTypes';

export const catchupKeys = {
  all: ['catchup'] as const,
  tracks: () => [...catchupKeys.all, 'tracks'] as const,
  track: (id: number) => [...catchupKeys.all, 'track', id] as const,
  subjects: () => [...catchupKeys.all, 'subjects'] as const,
  weakTopics: (csm: number) => [...catchupKeys.all, 'weakTopics', csm] as const,
  allTopics: (csm: number) => [...catchupKeys.all, 'allTopics', csm] as const,
  insights: (csm: number) => [...catchupKeys.all, 'insights', csm] as const,
};

/** GET /getTracks — my active + completed tracks. `enabled` gates it to the tab. */
export const useTracks = (enabled = true): UseQueryResult<MyTracks, Error> =>
  useQuery({ queryKey: catchupKeys.tracks(), queryFn: catchupApi.getTracks, enabled });

/** The subjects list (GET /getCourses) for the picker + course insights. */
export const useSubjects = (enabled = true): UseQueryResult<Subject[], Error> =>
  useQuery({ queryKey: catchupKeys.subjects(), queryFn: catchupApi.getSubjects, enabled });

/** GET /getWeakTopics?csm= — weak topics for the chosen subject. */
export const useWeakTopics = (csm: number | null): UseQueryResult<WeakTopicsData, Error> =>
  useQuery({
    queryKey: catchupKeys.weakTopics(csm ?? 0),
    queryFn: () => catchupApi.getWeakTopics(csm as number),
    enabled: csm != null,
  });

/** GET /getUnitsBasedOnCsmIds?csm_ids= — the "All topics" picker for the chosen subject. */
export const useAllTopics = (csm: number | null): UseQueryResult<CsmUnits[], Error> =>
  useQuery({
    queryKey: catchupKeys.allTopics(csm ?? 0),
    queryFn: () => catchupApi.getAllTopics(csm as number),
    enabled: csm != null,
    staleTime: 10 * 60_000, // syllabus is static within a session
  });

/**
 * GET /getTrack?track_id= — the runner. Every open (a just-built track OR one tapped in the
 * tracks list) fetches this fresh, matching the web (buildTrack → getTrack loads the page).
 */
export const useTrack = (trackId: number): UseQueryResult<TrackRunner, Error> =>
  useQuery({
    queryKey: catchupKeys.track(trackId),
    queryFn: () => catchupApi.getTrack(trackId),
  });

/** GET /getCourseInsights?csm= — one subject's insight card. */
export const useCourseInsights = (
  csm: number | null,
  enabled = true,
): UseQueryResult<CourseInsightsData, Error> =>
  useQuery({
    queryKey: catchupKeys.insights(csm ?? 0),
    queryFn: () => catchupApi.getCourseInsights(csm as number),
    enabled: enabled && csm != null,
    staleTime: 5 * 60_000, // server stamps computed_at — no need to refetch per focus
  });
