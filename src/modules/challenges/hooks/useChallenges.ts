// Server state for the Challenges module via TanStack Query (mirrors the Course
// module's hook pattern). Past questions + leaderboard paginate with useInfiniteQuery.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { challengesApi } from '../services/challengesApi';

type PastFilter = 'all' | 'aptitude' | 'coding';

export const challengesKeys = {
  all: ['challenges'] as const,
  home: () => [...challengesKeys.all, 'home'] as const,
  qod: () => [...challengesKeys.all, 'qod'] as const,
  past: (filter: PastFilter, search: string) =>
    [...challengesKeys.all, 'past', filter, search] as const,
  leaderboard: () => [...challengesKeys.all, 'leaderboard'] as const,
};

export const useHomeData = () =>
  useQuery({
    queryKey: challengesKeys.home(),
    queryFn: challengesApi.getHomeData,
  });

export const useQODDetail = () =>
  useQuery({
    queryKey: challengesKeys.qod(),
    queryFn: challengesApi.getQODDetail,
  });

/** Submit the daily MCQ. On success we refresh the QOD detail + home (streak/xp);
 *  the solve screen awaits the detail refetch to drive the answer reveal. We also
 *  invalidate past-questions (the new answer becomes a history entry) and the
 *  leaderboard (XP/rank changed). */
export const useSubmitQOD = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: challengesApi.submitQOD,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: challengesKeys.qod() });
      void qc.invalidateQueries({ queryKey: challengesKeys.home() });
      // prefix-match every past-questions variant (filter/search) + leaderboard
      void qc.invalidateQueries({ queryKey: [...challengesKeys.all, 'past'] });
      void qc.invalidateQueries({ queryKey: challengesKeys.leaderboard() });
    },
  });
};

export const usePastQuestions = (filter: PastFilter, search: string) =>
  useInfiniteQuery({
    queryKey: challengesKeys.past(filter, search),
    queryFn: ({ pageParam }) =>
      challengesApi.getPastQuestions({ page: pageParam, search, filter_type: filter }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
  });

export const useLeaderboard = (enabled: boolean) =>
  useInfiniteQuery({
    queryKey: challengesKeys.leaderboard(),
    queryFn: ({ pageParam }) => challengesApi.getLeaderboard({ page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    enabled,
  });
