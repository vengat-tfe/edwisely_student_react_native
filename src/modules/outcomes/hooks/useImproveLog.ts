// Server state for Logs & outcomes via TanStack Query. Explicit data generic so the
// result type is concrete (a bare useQuery would infer `data` as any).
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { outcomesApi } from '../services/outcomesApi';
import type { CourseRef, ImproveLogData, LogTab, TrackDetail, TrackNote } from '../types';

export const outcomesKeys = {
  all: ['outcomes'] as const,
  improveLog: (tab: LogTab) => [...outcomesKeys.all, 'improveLog', tab] as const,
  track: (id: number) => [...outcomesKeys.all, 'track', id] as const,
  notes: (id: number) => [...outcomesKeys.all, 'notes', id] as const,
  courseRefs: () => [...outcomesKeys.all, 'courseRefs'] as const,
};

/** GET /getImproveLog?tab= — refetched per source filter, exactly like the web app. */
export const useImproveLog = (tab: LogTab): UseQueryResult<ImproveLogData, Error> =>
  useQuery({
    queryKey: outcomesKeys.improveLog(tab),
    queryFn: () => outcomesApi.getImproveLog(tab),
  });

/**
 * GET /getCourses — the subject id triple (csm+section+account), used to turn a
 * `dest: 'course_study'` insight (which only carries `csm`) into a CourseDetail
 * deep-link. Cached generously: the subject list rarely changes within a session.
 */
export const useCourseRefs = (): UseQueryResult<CourseRef[], Error> =>
  useQuery({
    queryKey: outcomesKeys.courseRefs(),
    queryFn: () => outcomesApi.getCourses(),
    staleTime: 5 * 60_000,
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
    // Always refetch when the drawer reopens so freshly-completed steps show as done
    // immediately (the runner just updated the track server-side).
    staleTime: 0,
    refetchOnMount: 'always',
  });

/**
 * GET /getNotes?track_id= — the linked track's saved note for the drawer's
 * "Your notes from this track" section. Fetched lazily, only while a track drawer
 * is open (`trackId` null → idle).
 */
export const useLogNotes = (trackId: number | null): UseQueryResult<TrackNote, Error> =>
  useQuery({
    queryKey: outcomesKeys.notes(trackId ?? 0),
    queryFn: () => outcomesApi.getNotes(trackId as number),
    enabled: trackId != null,
    staleTime: 30_000,
  });
