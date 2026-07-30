// Server state for the Course page via TanStack Query.
// ⚠️ Every custom useQuery wrapper declares an explicit UseQueryResult<T, Error> return
// type — without it TS infers `data` as any (bitten before; see repo memory).
import {
  useMutation,
  useQuery,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { fetchActivityWall, type WallPageResult } from '@modules/activitywall';
import { plannerApi } from '@modules/planner';

import { courseApi } from '../services/courseApi';
import type {
  CourseAnalytics,
  CourseListItem,
  CourseOverview,
  PracticeTestsInfo,
  StudyContent,
  SubjectRef,
  TrackCardInput,
  UnitStudyContent,
} from '../types';

export const courseKeys = {
  all: ['course'] as const,
  list: (semesterId?: number) => [...courseKeys.all, 'list', semesterId ?? 0] as const,
  overview: (csmId: number, sectionId: number) =>
    [...courseKeys.all, 'overview', csmId, sectionId] as const,
  study: (csmId: number, sectionId: number) =>
    [...courseKeys.all, 'study', csmId, sectionId] as const,
  unit: (csmId: number, unitId: number) => [...courseKeys.all, 'unit', csmId, unitId] as const,
  practice: (csmId: number) => [...courseKeys.all, 'practice', csmId] as const,
  tasks: (csmId: number, semesterId?: number) =>
    [...courseKeys.all, 'tasks', csmId, semesterId ?? 0] as const,
  // Prefix (semester-agnostic) — for invalidation: the query is registered under the
  // student's real semester, so `tasks(csmId)` (→ semester 0) would NOT match it.
  // A partial prefix key matches the tasks query for ANY semester (SGC-20).
  tasksFor: (csmId: number) => [...courseKeys.all, 'tasks', csmId] as const,
  analytics: (csmId: number, sectionId: number) =>
    [...courseKeys.all, 'analytics', csmId, sectionId] as const,
  planned: ['course', 'planned'] as const,
};

// GET /getCourses — the "my subjects" list. semesterId omitted → current semester.
export const useCourses = (semesterId?: number): UseQueryResult<CourseListItem[], Error> =>
  useQuery({
    queryKey: courseKeys.list(semesterId),
    queryFn: () => courseApi.getCourses(semesterId),
  });

export const useCourseOverview = (ref: SubjectRef): UseQueryResult<CourseOverview, Error> =>
  useQuery({
    queryKey: courseKeys.overview(ref.csmId, ref.sectionId),
    queryFn: () => courseApi.getOverview(ref),
    enabled: Boolean(ref.csmId && ref.sectionId),
  });

// `active` → only fetch when the Study tab is open (lazy, matches web — the course landing calls
// only getCourseOverview). getStudyContent also REQUIRES college_account_id (unlike overview/
// practice), so a course with no faculty account never calls it (avoids the "…required" 400).
export const useStudyContent = (
  ref: SubjectRef,
  active = true,
): UseQueryResult<StudyContent, Error> =>
  useQuery({
    queryKey: courseKeys.study(ref.csmId, ref.sectionId),
    queryFn: () => courseApi.getStudyContent(ref),
    enabled: Boolean(ref.csmId && ref.accountId) && active,
  });

// GET /getUnitStudyContent — lazy per unit (null unitId → idle). The Study tab mounts
// one instance for the SELECTED unit and one for the resume (where_u_left) unit; the
// shared query key dedupes when they coincide.
export const useUnitStudyContent = (
  ref: SubjectRef,
  unitId: number | null,
): UseQueryResult<UnitStudyContent, Error> =>
  useQuery({
    queryKey: courseKeys.unit(ref.csmId, unitId ?? -1),
    queryFn: () => courseApi.getUnitStudyContent(ref.csmId, unitId as number),
    enabled: Boolean(ref.csmId && unitId != null),
  });

// `active` → only fetch when the Practice tab is open (lazy, matches web).
export const usePracticeTests = (
  ref: SubjectRef,
  active = true,
): UseQueryResult<PracticeTestsInfo, Error> =>
  useQuery({
    queryKey: courseKeys.practice(ref.csmId),
    queryFn: () => courseApi.getPracticeTests(ref),
    enabled: Boolean(ref.csmId) && active,
  });

// The activity wall scoped to this subject — powers the Tasks tab AND the tab badge
// (counts.phase.to_do). Single page of 50: per-subject task counts are small today
// (44 max in test data); add paging if a subject ever exceeds it.
export const useCourseTasks = (
  csmId: number,
  semesterId?: number,
): UseQueryResult<WallPageResult, Error> =>
  useQuery({
    queryKey: courseKeys.tasks(csmId, semesterId),
    queryFn: () =>
      fetchActivityWall({ phase: 'all', page: 1, pageSize: 50, semesterId, courseId: csmId }),
    enabled: Boolean(csmId),
  });

// GET /getCourseAnalytics — the whole Analytics tab in one payload. Gated by the
// caller (only fetch when the Analytics/Practice tabs, which both show leaderboard
// data, are active).
export const useCourseAnalytics = (
  ref: SubjectRef,
  enabled: boolean,
): UseQueryResult<CourseAnalytics, Error> =>
  useQuery({
    queryKey: courseKeys.analytics(ref.csmId, ref.sectionId),
    queryFn: () => courseApi.getCourseAnalytics(ref),
    enabled: Boolean(ref.csmId && ref.sectionId) && enabled,
  });

// Keys ("<feature_id>:<activity_id>") of activities already added to My Planner —
// drives the persistent "In planner" ✓ on task cards (same source as the wall).
export const usePlannedKeys = (): UseQueryResult<string[], Error> =>
  useQuery({
    queryKey: courseKeys.planned,
    queryFn: plannerApi.getPlannedActivityKeys,
  });

// Fire-and-forget card-progress tracking. Errors are silenced (best-effort telemetry).
export const useTrackCardProgress = (): UseMutationResult<unknown, Error, TrackCardInput> =>
  useMutation({
    mutationFn: courseApi.trackCardProgress,
    meta: { silent: true },
  });
