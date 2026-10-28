// Server state for the Challenges module via TanStack Query (mirrors the Course
// module's hook pattern). Past questions + leaderboard paginate with useInfiniteQuery.
//
// EVERY key is scoped by `challengeType` ('qod' | 'coding'): the whole hub page —
// stats, heatmap, topics, leaderboard, past questions — rotates on the active tab
// (handoff §2), so the two tabs must never share a cache entry.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { FILTER_FOR, challengesApi } from '../services/challengesApi';
import type { ChallengeType, CodingCardVM } from '../types';

export const challengesKeys = {
  all: ['challenges'] as const,
  home: (type: ChallengeType) => [...challengesKeys.all, 'home', type] as const,
  qod: () => [...challengesKeys.all, 'qod'] as const,
  coding: (id?: number) => [...challengesKeys.all, 'coding', id ?? 'current'] as const,
  past: (type: ChallengeType, search: string) =>
    [...challengesKeys.all, 'past', type, search] as const,
  leaderboard: (type: ChallengeType) => [...challengesKeys.all, 'leaderboard', type] as const,
};

export const useHomeData = (challengeType: ChallengeType, enabled = true) =>
  useQuery({
    queryKey: challengesKeys.home(challengeType),
    queryFn: () => challengesApi.getHomeData(challengeType),
    enabled,
  });

export const useQODDetail = () =>
  useQuery({
    queryKey: challengesKeys.qod(),
    queryFn: challengesApi.getQODDetail,
  });

/** Submit the daily MCQ. The RESPONSE carries the graded outcome (answer, solution,
 *  xp_earned, day_streak, leaderboard_rank), so the solve screen reveals straight from
 *  it — no second round trip. We still invalidate so the rest of the app catches up:
 *  the QOD detail (now answered), home (streak/xp), past questions (the answer becomes
 *  a history entry tomorrow) and both leaderboards (XP/rank changed). */
export const useSubmitQOD = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: challengesApi.submitQOD,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: challengesKeys.qod() });
      void qc.invalidateQueries({ queryKey: [...challengesKeys.all, 'home'] });
      // prefix-match every past-questions + leaderboard variant (tab / search)
      void qc.invalidateQueries({ queryKey: [...challengesKeys.all, 'past'] });
      void qc.invalidateQueries({ queryKey: [...challengesKeys.all, 'leaderboard'] });
    },
  });
};

export const usePastQuestions = (challengeType: ChallengeType, search: string) =>
  useInfiniteQuery({
    queryKey: challengesKeys.past(challengeType, search),
    queryFn: ({ pageParam }) =>
      challengesApi.getPastQuestions({
        page: pageParam,
        search,
        filter_type: FILTER_FOR[challengeType],
      }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
  });

export const useLeaderboard = (challengeType: ChallengeType, enabled: boolean) =>
  useInfiniteQuery({
    queryKey: challengesKeys.leaderboard(challengeType),
    queryFn: ({ pageParam }) => challengesApi.getLeaderboard({ page: pageParam, challengeType }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    enabled,
  });

/** The coding solve page. `null` data is a legitimate answer (no active challenge, or
 *  the question is private to another college) → the screen shows an empty state. */
export const useCodingDetail = (codingChallengeId?: number) =>
  useQuery({
    queryKey: challengesKeys.coding(codingChallengeId),
    queryFn: () => challengesApi.getCodingDetail(codingChallengeId),
  });

/**
 * The coding-challenge card for OTHER modules (the dashboard's Challenges section).
 *
 * Deliberately narrow: it hands back just the card, not the whole `HomeVM`, so the
 * dashboard doesn't couple to this module's internals — and it reuses the SAME query
 * key as the hub's coding tab, so the dashboard's fetch warms the cache the hub then
 * reads instantly (and vice versa) rather than adding a second source of truth.
 *
 * `codingEnabled` and `card` are returned SEPARATELY on purpose — they mean different
 * things to a host that renders a tab: `codingEnabled` false means the college has no
 * coding flow at all (don't offer the tab), whereas an enabled college with a null
 * `card` means the tab belongs there but nothing is assigned yet (show an empty state).
 */
export const useCodingChallengeCard = (
  /** False while the host doesn't need it (e.g. the dashboard layout has no Challenges
   *  section) — keeps it from firing a request nobody will read. */
  enabled = true,
): {
  card: CodingCardVM | null;
  codingEnabled: boolean;
  isPending: boolean;
} => {
  const { data, isPending } = useHomeData('coding', enabled);
  return {
    card: data?.codingEnabled ? (data.coding ?? null) : null,
    codingEnabled: data?.codingEnabled === true,
    isPending,
  };
};

/** After a graded coding submit: the detail (now `is_attempted` + a `submission`), the
 *  coding home tab (streak/XP/stats) and the coding leaderboard all moved. */
export const useInvalidateAfterCodingSubmit = () => {
  const qc = useQueryClient();
  return (codingChallengeId?: number): void => {
    void qc.invalidateQueries({ queryKey: challengesKeys.coding(codingChallengeId) });
    void qc.invalidateQueries({ queryKey: [...challengesKeys.all, 'home'] });
    void qc.invalidateQueries({ queryKey: [...challengesKeys.all, 'leaderboard'] });
  };
};
