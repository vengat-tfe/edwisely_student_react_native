// Server state for the dashboard Home via TanStack Query. The layout is ONE query; each
// section is its OWN query, so the screen fetches the layout first, then each section streams
// in independently (per-section loader) instead of blocking on all of them together.
// NB: each hook annotates its `UseQueryResult<T>` return type — this repo's useQuery doesn't
// surface the queryFn's data type at call sites otherwise (matches the casestudy/gocode hooks).
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { dashboardApi, type DashboardOrder } from '../services/dashboardApi';
import type {
  ChallengeItem,
  ClassSlot,
  Course,
  FacultyItem,
  Game,
  Insight,
  KnowledgeByte,
  KnowledgeReader,
  Kpi,
  LiveActivity,
  Peer,
  PlanData,
} from '../types';

export const dashboardKeys = {
  all: ['dashboard'] as const,
  layout: ['dashboard', 'layout'] as const,
  section: (key: string) => ['dashboard', 'section', key] as const,
};

// The layout (section order + default order). Fast — one call; the skeleton waits only on this.
export const useDashboardLayout = (): UseQueryResult<DashboardOrder> =>
  useQuery({ queryKey: dashboardKeys.layout, queryFn: dashboardApi.getLayout });

// One query per section — each streams in independently. `enabled` gates the fetch so we only
// hit sections the layout contains (avoids the "Section X does not exist in this layout" 400);
// `stats` is pinned → always on.
export const useStats = (): UseQueryResult<Kpi[]> =>
  useQuery({ queryKey: dashboardKeys.section('stats'), queryFn: dashboardApi.getStats });
export const useLive = (enabled: boolean): UseQueryResult<LiveActivity | null> =>
  useQuery({
    queryKey: dashboardKeys.section('live_activity'),
    queryFn: dashboardApi.getLive,
    enabled,
  });
export const useTimetable = (enabled: boolean): UseQueryResult<ClassSlot[]> =>
  useQuery({
    queryKey: dashboardKeys.section('today_timetable'),
    queryFn: dashboardApi.getTimetable,
    enabled,
  });
export const useFaculty = (enabled: boolean): UseQueryResult<FacultyItem[]> =>
  useQuery({
    queryKey: dashboardKeys.section('faculty_feed'),
    queryFn: dashboardApi.getFaculty,
    enabled,
  });
export const useChallenge = (enabled: boolean): UseQueryResult<ChallengeItem> =>
  useQuery({
    queryKey: dashboardKeys.section('challenges'),
    queryFn: dashboardApi.getChallenge,
    enabled,
  });
export const usePlanner = (enabled: boolean): UseQueryResult<PlanData> =>
  useQuery({
    queryKey: dashboardKeys.section('my_planner'),
    queryFn: dashboardApi.getPlanner,
    enabled,
  });
export const useCourses = (enabled: boolean): UseQueryResult<Course[]> =>
  useQuery({
    queryKey: dashboardKeys.section('my_courses'),
    queryFn: dashboardApi.getCourses,
    enabled,
  });
export const useInsights = (enabled: boolean): UseQueryResult<Insight[]> =>
  useQuery({
    queryKey: dashboardKeys.section('insights_actions'),
    queryFn: dashboardApi.getInsights,
    enabled,
  });
export const useGames = (enabled: boolean): UseQueryResult<Game[]> =>
  useQuery({
    queryKey: dashboardKeys.section('play_learn'),
    queryFn: dashboardApi.getGames,
    enabled,
  });
export const useKnowledge = (
  enabled: boolean,
): UseQueryResult<{ cards: KnowledgeByte[]; bytes: KnowledgeReader[] }> =>
  useQuery({
    queryKey: dashboardKeys.section('knowledge_bytes'),
    queryFn: dashboardApi.getKnowledge,
    enabled,
  });
export const usePeers = (enabled: boolean): UseQueryResult<Peer[]> =>
  useQuery({
    queryKey: dashboardKeys.section('around_you'),
    queryFn: dashboardApi.getPeers,
    enabled,
  });
