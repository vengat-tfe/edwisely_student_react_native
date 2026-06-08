// All server state via TanStack Query. Mutations invalidate the relevant queries.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { sampleApi } from '../services/sampleApi';
import type { SampleInput } from '../types';

export const sampleKeys = {
  all: ['samples'] as const,
  list: () => [...sampleKeys.all, 'list'] as const,
  detail: (id: string) => [...sampleKeys.all, 'detail', id] as const,
};

export const useSampleList = () =>
  useQuery({ queryKey: sampleKeys.list(), queryFn: sampleApi.list });

export const useSampleDetail = (id: string) =>
  useQuery({
    queryKey: sampleKeys.detail(id),
    queryFn: () => sampleApi.detail(id),
    enabled: Boolean(id),
  });

/** Create (no id) or update (id) — same form, one mutation. */
export const useSaveSample = (id?: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SampleInput) =>
      id ? sampleApi.update(id, input) : sampleApi.create(input),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: sampleKeys.list() });
      if (id) void queryClient.invalidateQueries({ queryKey: sampleKeys.detail(id) });
      else queryClient.setQueryData(sampleKeys.detail(saved.id), saved);
    },
  });
};
