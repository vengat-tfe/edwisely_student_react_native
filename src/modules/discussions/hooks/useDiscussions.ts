// Server state via TanStack Query (NEVER Redux). Query keys are colocated. Reads use
// useQuery; the "request a channel" write uses useMutation. Failures surface via the
// GLOBAL error popup — no per-screen error UI (CONVENTIONS).
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';

import { discussionsApi } from '../services/discussionsApi';
import type { ChannelRequest, ChannelRequestInput, DiscussionChannel, ThreadData } from '../types';

export const discussionsKeys = {
  all: ['discussions'] as const,
  channels: () => [...discussionsKeys.all, 'channels'] as const,
  thread: (id: string) => [...discussionsKeys.all, 'thread', id] as const,
  requests: () => [...discussionsKeys.all, 'requests'] as const,
  people: () => [...discussionsKeys.all, 'people'] as const,
};

export const useChannels = (): UseQueryResult<DiscussionChannel[]> =>
  useQuery({ queryKey: discussionsKeys.channels(), queryFn: discussionsApi.listChannels });

export const useThread = (channelId: string): UseQueryResult<ThreadData> =>
  useQuery({
    queryKey: discussionsKeys.thread(channelId),
    queryFn: () => discussionsApi.getThread(channelId),
    enabled: Boolean(channelId),
  });

export const useRequests = (): UseQueryResult<ChannelRequest[]> =>
  useQuery({ queryKey: discussionsKeys.requests(), queryFn: discussionsApi.listRequests });

/** Classmate directory for the "add members" picker (lazy — only when a request form opens). */
export const usePeople = (enabled: boolean): UseQueryResult<string[]> =>
  useQuery({
    queryKey: discussionsKeys.people(),
    queryFn: discussionsApi.listPeople,
    enabled,
  });

export const useSubmitRequest = (): ReturnType<
  typeof useMutation<ChannelRequest, Error, ChannelRequestInput>
> => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ChannelRequestInput) => discussionsApi.submitRequest(input),
    onSuccess: (created) => {
      // Prepend the created (pending) request into the cache so it shows immediately.
      // With the real backend that persists it, switch this to
      // `qc.invalidateQueries({ queryKey: discussionsKeys.requests() })`.
      qc.setQueryData<ChannelRequest[]>(
        discussionsKeys.requests(),
        (old: ChannelRequest[] | undefined) => [created, ...(old ?? [])],
      );
    },
  });
};
