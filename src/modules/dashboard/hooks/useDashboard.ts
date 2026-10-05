// Server state for the dashboard Home via TanStack Query. The layout is ONE query; each
// section is its OWN query, so the screen fetches the layout first, then each section streams
// in independently (per-section loader) instead of blocking on all of them together.
// NB: each hook annotates its `UseQueryResult<T>` return type — this repo's useQuery doesn't
// surface the queryFn's data type at call sites otherwise (matches the casestudy/gocode hooks).
import { useRef } from 'react';
import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';

import { plannerApi } from '@modules/planner';

import { dashboardApi, type DashboardOrder } from '../services/dashboardApi';
import { dashboardRemote } from '../services/dashboardRemote';
import type {
  ChallengesDeck,
  ClassSlot,
  Course,
  FacultyItem,
  Game,
  Insight,
  InsightsDeck,
  KnowledgeByte,
  KnowledgeReader,
  StatsData,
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

// One query per section. `enabled` gates the fetch so we only hit sections the layout contains
// (avoids the "Section X not visible in your layout" error) AND so every section's queryFn fires
// in the SAME tick once the layout settles — that's what lets the getDashboardSectionV2 coalescer
// (dashboardRemote) merge them into one combined request.
// `stats` is always allowed, but it's gated on the layout too so it joins that combined call
// rather than firing its own early request (pass `!layoutQ.isPending`).
export const useStats = (enabled: boolean): UseQueryResult<StatsData> =>
  useQuery({ queryKey: dashboardKeys.section('stats'), queryFn: dashboardApi.getStats, enabled });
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
export const useChallenge = (enabled: boolean): UseQueryResult<ChallengesDeck | null> =>
  useQuery({
    queryKey: dashboardKeys.section('challenges'),
    queryFn: dashboardApi.getChallenge,
    enabled,
  });
export const usePlanner = (enabled: boolean): UseQueryResult<PlanData | null> =>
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
export const useInsights = (enabled: boolean): UseQueryResult<InsightsDeck> =>
  useQuery({
    queryKey: dashboardKeys.section('insights_actions'),
    queryFn: dashboardApi.getInsights,
    enabled,
  });

// Insights card writes (act / plan / dismiss). Each updates the cached deck OPTIMISTICALLY,
// then fires the API (best-effort) — the deck is refetched on the next natural refresh.
export const useInsightActions = (): {
  act: (id: number) => void;
  plan: (insight: Insight, targetDate: string | null) => void;
  dismiss: (id: number) => void;
} => {
  const qc = useQueryClient();
  const key = dashboardKeys.section('insights_actions');
  // insight id → the planner task id we created for it, so un-planning can delete that same task.
  const taskIds = useRef<Record<number, number>>({});
  const refetchPlanner = (): void => {
    void qc.invalidateQueries({ queryKey: dashboardKeys.section('my_planner') });
    void qc.invalidateQueries({ queryKey: dashboardKeys.section('stats') });
  };
  const patch = (id: number, p: Partial<Insight>): void => {
    qc.setQueryData<InsightsDeck>(key, (d: InsightsDeck | undefined) =>
      d ? { ...d, cards: d.cards.map((c: Insight) => (c.id === id ? { ...c, ...p } : c)) } : d,
    );
  };
  // "YYYY-MM-DD" → planner bucket (today / tomorrow / this_week / later) relative to now.
  const bucketFor = (date: string): 'today' | 'tomorrow' | 'this_week' | 'later' => {
    const now = new Date();
    const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const [y, m, d] = date.split('-').map(Number);
    if (!y || !m || !d) return 'today';
    const due = new Date(y, m - 1, d);
    const diff = Math.round((due.getTime() - today0.getTime()) / 86400000);
    const daysToSun = today0.getDay() === 0 ? 0 : 7 - today0.getDay();
    return diff <= 0
      ? 'today'
      : diff === 1
        ? 'tomorrow'
        : diff <= daysToSun
          ? 'this_week'
          : 'later';
  };
  return {
    act: (id) => {
      patch(id, { acted: true });
      void dashboardRemote.actCard(id).catch(() => {});
    },
    plan: (insight, targetDate) => {
      patch(insight.id, { planned: targetDate != null, targetDate });
      void dashboardRemote.planCard(insight.id, targetDate).catch(() => {});
      if (targetDate != null) {
        // Planning an insight lands it in My Planner (and the "Due this week" stat): create a real
        // planner task, remember its id, then refetch those two sections.
        void plannerApi
          .insertTask({
            title: insight.title.slice(0, 250),
            dueDatetime: `${targetDate}T23:59`,
            timeOfDay: null,
            bucketHint: bucketFor(targetDate),
          })
          .then((res) => {
            const id = Number(res.item.id);
            if (Number.isFinite(id)) taskIds.current[insight.id] = id;
            refetchPlanner();
          })
          .catch(() => {});
      } else {
        // Un-planning: delete the task we created for this insight so the planner list AND the
        // task count drop it too, then refetch.
        const taskId = taskIds.current[insight.id];
        if (taskId) {
          delete taskIds.current[insight.id];
          void plannerApi
            .deleteTask(taskId)
            .then(refetchPlanner)
            .catch(() => {});
        } else {
          refetchPlanner();
        }
      }
    },
    dismiss: (id) => {
      qc.setQueryData<InsightsDeck>(key, (d: InsightsDeck | undefined) =>
        d ? { ...d, cards: d.cards.filter((c: Insight) => c.id !== id) } : d,
      );
      void dashboardRemote.dismissCard(id).catch(() => {});
    },
  };
};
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
// wellness_checkin — fetched so it joins the combined getDashboardSectionV2 call whenever it's in
// the user_layout, but the section stays in HIDDEN_SECTIONS (not rendered). The payload is cached,
// ready for the day it's un-hidden (render-only change then — no API work).
export const useWellness = (enabled: boolean): UseQueryResult<Record<string, unknown> | null> =>
  useQuery({
    queryKey: dashboardKeys.section('wellness_checkin'),
    queryFn: dashboardApi.getWellness,
    enabled,
  });
