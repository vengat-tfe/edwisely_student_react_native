// Self-learning mode — content + progress for one course.
// Content is built from the course page's own queries (overview syllabus + study-content
// materials, both already cached when the student comes from the course page). Progress
// is server-shaped state behind selfLearnApi (mock, MMKV-backed) — read with useQuery and
// written through `apply`, which runs an engine transition and saves the result.
// ⚠️ Explicit UseQueryResult/return types — see useCourseOverview.ts.
import { useCallback, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { buildCourse } from '../selflearn/course';
import type { SLCourse, SLState } from '../selflearn/types';
import { selfLearnApi } from '../services/selfLearnApi';
import type { SubjectRef } from '../types';

import { courseKeys, useCourseOverview, useStudyContent } from './useCourseOverview';

export const selfLearnKeys = {
  progress: (csmId: number, unitIds: string) =>
    [...courseKeys.all, 'selfLearn', csmId, unitIds] as const,
};

export interface SelfLearnResult {
  course: SLCourse | undefined;
  state: SLState | undefined;
  isPending: boolean;
  isError: boolean;
  refetch: () => void;
  /** Run a transition (e.g. `(s) => markPracticed(s, ui)`) and persist the result.
   *  Resolves with the new state so callers can navigate off it. */
  apply: (fn: (s: SLState) => SLState) => Promise<SLState | undefined>;
}

/** `loadMaterials` false → don't fetch getStudyContentV2 (the course page's Overview keeps it
 *  lazy); unit materials are still used when that query is already cached.
 *  `cardCounts` (unitId → deck name → cards) fills the "Study deck · N cards" lines for the
 *  units whose study content has been fetched. */
export const useSelfLearn = (
  ref: SubjectRef,
  courseName: string,
  loadMaterials = true,
  cardCounts?: Record<number, Record<string, number>>,
): SelfLearnResult => {
  const qc = useQueryClient();
  const overview = useCourseOverview(ref);
  const study = useStudyContent(ref, loadMaterials);

  const course = useMemo<SLCourse | undefined>(
    () =>
      overview.data
        ? buildCourse(ref.csmId, courseName, overview.data, study.data?.materials, cardCounts)
        : undefined,
    [overview.data, study.data?.materials, ref.csmId, courseName, cardCounts],
  );
  const unitIds = course ? course.units.map((u) => u.unitId).join(',') : '';
  const key = selfLearnKeys.progress(ref.csmId, unitIds);

  const progress = useQuery({
    queryKey: key,
    queryFn: () => selfLearnApi.getProgress(course as SLCourse),
    enabled: course != null,
    // Local mock — the cache IS the source of truth until the API exists.
    staleTime: Infinity,
  });

  const save = useMutation({
    mutationFn: (next: SLState) => selfLearnApi.saveProgress(course as SLCourse, next),
    onSuccess: (saved) => qc.setQueryData(key, saved),
  });

  const apply = useCallback(
    async (fn: (s: SLState) => SLState): Promise<SLState | undefined> => {
      const cur = qc.getQueryData<SLState>(key);
      if (!cur || !course) return undefined;
      const next = fn(cur);
      // Paint immediately; the save is synchronous MMKV today but async-shaped for the API.
      qc.setQueryData(key, next);
      return save.mutateAsync(next);
    },
    // `key` is derived from csmId + unitIds.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [qc, course, ref.csmId, unitIds, save.mutateAsync],
  );

  return {
    course,
    state: progress.data,
    isPending: overview.isPending || (course != null && progress.isPending),
    isError: overview.isError || progress.isError,
    refetch: () => {
      void overview.refetch();
      void progress.refetch();
    },
    apply,
  };
};
