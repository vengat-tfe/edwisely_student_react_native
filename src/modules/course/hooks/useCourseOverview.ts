// Server state for the Course page via TanStack Query.
// ⚠️ Every custom useQuery wrapper declares an explicit UseQueryResult<T, Error> return
// type — without it TS infers `data` as any (bitten before; see repo memory).
import { useMemo } from 'react';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { fetchActivityWall, type FacultyItem, type WallPageResult } from '@modules/activitywall';

import { courseApi } from '../services/courseApi';
import type {
  CourseAnalytics,
  CourseListItem,
  CourseOverview,
  PPTDeck,
  PracticeTestsInfo,
  StudyContent,
  SubjectRef,
  TrackCardInput,
  UnitStudyContent,
} from '../types';

export const courseKeys = {
  all: ['course'] as const,
  list: (semesterId?: number) => [...courseKeys.all, 'list', semesterId ?? 0] as const,
  // The faculty-account segment is last and optional: queries key on it so a response fetched
  // for a different set of faculty (e.g. a cache persisted before every account was sent) is
  // never reused, while invalidations that pass only (csmId, sectionId) still prefix-match.
  overview: (csmId: number, sectionId: number, accounts?: string) =>
    accounts === undefined
      ? ([...courseKeys.all, 'overview', csmId, sectionId] as const)
      : ([...courseKeys.all, 'overview', csmId, sectionId, accounts] as const),
  study: (csmId: number, sectionId: number, accounts?: string) =>
    accounts === undefined
      ? ([...courseKeys.all, 'study', csmId, sectionId] as const)
      : ([...courseKeys.all, 'study', csmId, sectionId, accounts] as const),
  unit: (csmId: number, unitId: number) => [...courseKeys.all, 'unit', csmId, unitId] as const,
  deck: (deckId: number, sectionId: number) =>
    [...courseKeys.all, 'deck', deckId, sectionId] as const,
  practice: (csmId: number) => [...courseKeys.all, 'practice', csmId] as const,
  // 'paged' tags the infinite-query cache entry — it MUST differ from any old plain-query
  // entry under the same csmId/semesterId (a stale cached WallPageResult has no `.pages`,
  // and useInfiniteQuery reading it as InfiniteData crashes with "Cannot read property
  // 'length' of undefined").
  tasks: (csmId: number, semesterId?: number, search?: string) =>
    [...courseKeys.all, 'tasks', csmId, semesterId ?? 0, 'paged', search ?? ''] as const,
  // Prefix (semester-agnostic) — for invalidation: the query is registered under the
  // student's real semester, so `tasks(csmId)` (→ semester 0) would NOT match it.
  // A partial prefix key matches the tasks query for ANY semester (SGC-20).
  tasksFor: (csmId: number) => [...courseKeys.all, 'tasks', csmId] as const,
  analytics: (csmId: number, sectionId: number, accounts?: string) =>
    accounts === undefined
      ? ([...courseKeys.all, 'analytics', csmId, sectionId] as const)
      : ([...courseKeys.all, 'analytics', csmId, sectionId, accounts] as const),
};

// GET /getCourses — the "my subjects" list. semesterId omitted → current semester.
export const useCourses = (semesterId?: number): UseQueryResult<CourseListItem[], Error> =>
  useQuery({
    queryKey: courseKeys.list(semesterId),
    queryFn: () => courseApi.getCourses(semesterId),
  });

export const useCourseOverview = (ref: SubjectRef): UseQueryResult<CourseOverview, Error> =>
  useQuery({
    queryKey: courseKeys.overview(ref.csmId, ref.sectionId, ref.accountIds.join(',')),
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
    queryKey: courseKeys.study(ref.csmId, ref.sectionId, ref.accountIds.join(',')),
    queryFn: () => courseApi.getStudyContent(ref),
    enabled: Boolean(ref.csmId) && ref.accountIds.length > 0 && active,
    // Simulation urls are presigned for ~24 h, so a cached payload must never be the one
    // a simulation opens from — refetch every time the Study tab mounts.
    refetchOnMount: 'always',
  });

// GET /getPPTDeck — one shared deck's slides (null deckId → idle).
export const usePPTDeck = (
  deckId: number | null,
  sectionId: number,
): UseQueryResult<PPTDeck, Error> =>
  useQuery({
    queryKey: courseKeys.deck(deckId ?? -1, sectionId),
    queryFn: () => courseApi.getPPTDeck(deckId as number, sectionId),
    enabled: deckId != null,
    // Access is re-derived server-side per call; never show a deck from an old cache.
    staleTime: 0,
    refetchOnMount: 'always',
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

// Merged view across every fetched page — items concatenated, counts/total from page 1
// (the wall's counts are the same on every page, per WallPageResult's own contract).
export interface CourseTasksPage {
  items: FacultyItem[];
  counts: WallPageResult['counts'];
  total: number;
}
export interface CourseTasksResult {
  tasks?: CourseTasksPage;
  isPending: boolean;
  isError: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => void;
}

// The activity wall scoped to this subject — powers the Tasks tab AND the tab badge
// (counts.phase.to_do). Paged like the standalone Activity Wall (getNextPageParam off
// total/page/pageSize) — a subject with >50 activities was silently truncated to its
// newest 50 before this, hiding the rest with no way to load them.
// `search` is passed straight through to getActivityWall's `search_text` (server-side, matches
// the standalone Activity Wall/web) — the Tasks tab used to filter the already-loaded page
// client-side instead, which could only ever search what had been paginated in so far.
export const useCourseTasks = (
  csmId: number,
  semesterId?: number,
  search?: string,
): CourseTasksResult => {
  const query = useInfiniteQuery({
    queryKey: courseKeys.tasks(csmId, semesterId, search),
    queryFn: ({ pageParam }) =>
      fetchActivityWall({
        phase: 'all',
        page: pageParam,
        pageSize: 50,
        semesterId,
        courseId: csmId,
        search,
      }),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    enabled: Boolean(csmId),
  });
  const tasks = useMemo<CourseTasksPage | undefined>(() => {
    const pages = query.data?.pages;
    if (!pages || pages.length === 0) return undefined;
    // Backend pagination can return the same activity on two adjacent pages (e.g. a new
    // activity created between the page 1 and page 2 fetches shifts every later offset by
    // one, so the item that used to be last on page 1 reappears first on page 2) — dedupe by
    // id so React never sees a duplicate key and the list doesn't show the same card twice.
    const seen = new Set<string>();
    const items: FacultyItem[] = [];
    for (const p of pages) {
      for (const item of p.items) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        items.push(item);
      }
    }
    return { items, counts: pages[0]!.counts, total: pages[0]!.total };
  }, [query.data]);
  return {
    tasks,
    isPending: query.isPending,
    isError: query.isError,
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: () => void query.fetchNextPage(),
  };
};

// GET /getCourseAnalytics — the whole Analytics tab in one payload. Gated by the
// caller (only fetch when the Analytics/Practice tabs, which both show leaderboard
// data, are active).
export const useCourseAnalytics = (
  ref: SubjectRef,
  enabled: boolean,
): UseQueryResult<CourseAnalytics, Error> =>
  useQuery({
    queryKey: courseKeys.analytics(ref.csmId, ref.sectionId, ref.accountIds.join(',')),
    queryFn: () => courseApi.getCourseAnalytics(ref),
    enabled: Boolean(ref.csmId && ref.sectionId) && enabled,
  });

// Fire-and-forget card-progress tracking. Errors are silenced (best-effort telemetry).
export const useTrackCardProgress = (): UseMutationResult<unknown, Error, TrackCardInput> =>
  useMutation({
    mutationFn: courseApi.trackCardProgress,
    meta: { silent: true },
  });
