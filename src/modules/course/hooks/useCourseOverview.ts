// Server state for the Course page via TanStack Query.
import { useMutation, useQuery } from '@tanstack/react-query';

import { courseApi } from '../services/courseApi';
import type { SubjectRef } from '../types';

export const courseKeys = {
  all: ['course'] as const,
  overview: (csmId: number, sectionId: number) =>
    [...courseKeys.all, 'overview', csmId, sectionId] as const,
  study: (csmId: number, sectionId: number) =>
    [...courseKeys.all, 'study', csmId, sectionId] as const,
  practice: (csmId: number) => [...courseKeys.all, 'practice', csmId] as const,
};

export const useCourseOverview = (ref: SubjectRef) =>
  useQuery({
    queryKey: courseKeys.overview(ref.csmId, ref.sectionId),
    queryFn: () => courseApi.getOverview(ref),
    enabled: Boolean(ref.csmId && ref.sectionId),
  });

export const useStudyContent = (ref: SubjectRef) =>
  useQuery({
    queryKey: courseKeys.study(ref.csmId, ref.sectionId),
    queryFn: () => courseApi.getStudyContent(ref),
    enabled: Boolean(ref.csmId),
  });

export const usePracticeTests = (ref: SubjectRef) =>
  useQuery({
    queryKey: courseKeys.practice(ref.csmId),
    queryFn: () => courseApi.getPracticeTests(ref),
    enabled: Boolean(ref.csmId),
  });

// Fire-and-forget card-progress tracking. Errors are silenced (best-effort telemetry).
export const useTrackCardProgress = () =>
  useMutation({
    mutationFn: courseApi.trackCardProgress,
    meta: { silent: true },
  });
