// Server state via TanStack Query (NEVER Redux). Reads use useQuery; writes use
// useMutation so failures surface via the GLOBAL error popup (no per-screen error UI).
// The thread screen keeps the live message array in local state (chat is append/prepend +
// realtime heavy) seeded from `useInitialMessages`; these mutations just perform the
// network call and let the screen drive the optimistic UI.
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { discussionsApi, type ChannelsFilter } from '../services/discussionsApi';
import type {
  Attachment,
  Channel,
  ChannelDetail,
  ChannelRequest,
  ChannelRequestInput,
  Directory,
  MessagesPage,
  PickedFile,
  ReadReceipts,
  SendMessageInput,
} from '../types';

export const discussionsKeys = {
  all: ['discussions'] as const,
  channels: (filter: ChannelsFilter, search: string) =>
    [...discussionsKeys.all, 'channels', filter, search] as const,
  detail: (id: number) => [...discussionsKeys.all, 'detail', id] as const,
  files: (id: number) => [...discussionsKeys.all, 'files', id] as const,
  messages: (id: number) => [...discussionsKeys.all, 'messages', id] as const,
  receipts: (id: number) => [...discussionsKeys.all, 'receipts', id] as const,
  requests: () => [...discussionsKeys.all, 'requests'] as const,
  directory: () => [...discussionsKeys.all, 'directory'] as const,
};

/** Invalidate every channels-list variant (any filter/search) — used by the LIST feed only. */
export const invalidateChannels = (qc: QueryClient): void => {
  void qc.invalidateQueries({ queryKey: [...discussionsKeys.all, 'channels'] });
};

const CHANNELS_PREFIX = [...discussionsKeys.all, 'channels'] as const;

/** Clear a channel's unread badge in the list cache WITHOUT re-hitting getChannels (used when
 *  the thread marks the channel read — the thread must not trigger a channels fetch). */
export const markChannelReadInList = (qc: QueryClient, channelId: number): void => {
  qc.setQueriesData<Channel[]>({ queryKey: CHANNELS_PREFIX }, (old: Channel[] | undefined) =>
    Array.isArray(old)
      ? old.map((c) => (c.id === channelId ? { ...c, unreadCount: 0, hasMention: false } : c))
      : old,
  );
};

/** Flip a channel's pinned flag in the list cache WITHOUT re-hitting getChannels — so a
 *  pin/unpin from the channel-details screen is reflected the instant the user returns to
 *  the list (the row re-sorts to the top of its group; see DiscussionsScreen). */
export const setChannelPinnedInList = (
  qc: QueryClient,
  channelId: number,
  pinned: boolean,
): void => {
  qc.setQueriesData<Channel[]>({ queryKey: CHANNELS_PREFIX }, (old: Channel[] | undefined) =>
    Array.isArray(old)
      ? old.map((c) => (c.id === channelId ? { ...c, isPinned: pinned } : c))
      : old,
  );
};

/** Update a channel's last-message preview + activity in the list cache WITHOUT re-fetching —
 *  keeps the list fresh when a message is sent/received in the open room. */
export const bumpChannelInList = (
  qc: QueryClient,
  channelId: number,
  preview: string,
  createdAt: string,
): void => {
  qc.setQueriesData<Channel[]>({ queryKey: CHANNELS_PREFIX }, (old: Channel[] | undefined) => {
    if (!Array.isArray(old)) return old;
    const idx = old.findIndex((c) => c.id === channelId);
    if (idx < 0) return old;
    const cur = old[idx] as Channel;
    const next: Channel = {
      ...cur,
      lastMessage: {
        id: cur.lastMessage?.id ?? 0,
        preview,
        senderId: cur.lastMessage?.senderId ?? 0,
        senderRole: cur.lastMessage?.senderRole ?? '',
        senderName: cur.lastMessage?.senderName ?? '',
        isSystem: false,
        createdAt,
      },
      lastActivityAt: createdAt,
    };
    // Float to the front so the row surfaces as most-recent within its section.
    return [next, ...old.slice(0, idx), ...old.slice(idx + 1)];
  });
};

/**
 * A message arrived (via the list's realtime feed) in a channel the user isn't
 * viewing: bump its unread, refresh the preview, and float it to the top — the live
 * equivalent of a `getChannels` refetch, WITHOUT the network call. Replaces the
 * previous per-message `invalidateChannels`, which refetched the whole list on every
 * incoming message (the "constant getChannels" loop). Skips channels not in the cache
 * (a brand-new channel arrives via `channel.created` → refetch instead).
 */
export const applyIncomingToList = (
  qc: QueryClient,
  channelId: number,
  info: { preview?: string; senderName?: string; createdAt?: string },
): void => {
  qc.setQueriesData<Channel[]>({ queryKey: CHANNELS_PREFIX }, (old: Channel[] | undefined) => {
    if (!Array.isArray(old)) return old;
    const idx = old.findIndex((c) => c.id === channelId);
    if (idx < 0) return old;
    const cur = old[idx] as Channel;
    const preview = info.preview?.trim();
    const senderName = info.senderName?.trim();
    const next: Channel = {
      ...cur,
      unreadCount: cur.unreadCount + 1,
      ...(info.createdAt ? { lastActivityAt: info.createdAt } : {}),
      lastMessage: {
        id: cur.lastMessage?.id ?? 0,
        preview: preview || cur.lastMessage?.preview || '',
        senderId: cur.lastMessage?.senderId ?? 0,
        senderRole: cur.lastMessage?.senderRole ?? '',
        senderName: senderName || cur.lastMessage?.senderName || '',
        isSystem: false,
        createdAt: info.createdAt ?? cur.lastMessage?.createdAt ?? '',
      },
    };
    // Float to the front so the row surfaces as most-recent within its section.
    return [next, ...old.slice(0, idx), ...old.slice(idx + 1)];
  });
};

// ── reads ────────────────────────────────────────────────────────────────────
export const useChannels = (filter: ChannelsFilter, search: string): UseQueryResult<Channel[]> =>
  useQuery({
    queryKey: discussionsKeys.channels(filter, search),
    queryFn: () => discussionsApi.listChannels(filter, search),
    // Realtime patches this in the background; keep it fresh on focus too.
    staleTime: 0,
  });

export const useChannelDetail = (channelId: number): UseQueryResult<ChannelDetail> =>
  useQuery({
    queryKey: discussionsKeys.detail(channelId),
    queryFn: () => discussionsApi.getChannelDetail(channelId),
    enabled: channelId > 0,
    // DISC_027: once you're removed, this (and messages/files) 403/404 — the thread
    // screen shows ONE "Removed from Channel" alert, so suppress the generic popups.
    meta: { silentKinds: ['forbidden', 'notFound'] },
  });

export const useChannelFiles = (
  channelId: number,
  enabled: boolean,
): UseQueryResult<Attachment[]> =>
  useQuery({
    queryKey: discussionsKeys.files(channelId),
    queryFn: () => discussionsApi.getChannelFiles(channelId),
    enabled: enabled && channelId > 0,
    // DISC_027: see useChannelDetail — removal 403/404s are owned by the thread screen.
    meta: { silentKinds: ['forbidden', 'notFound'] },
  });

export const useInitialMessages = (channelId: number): UseQueryResult<MessagesPage> =>
  useQuery({
    queryKey: discussionsKeys.messages(channelId),
    queryFn: () => discussionsApi.getMessages({ channelId }),
    enabled: channelId > 0,
    // The screen owns the live array; don't auto-refetch UNDER it mid-session (staleTime
    // Infinity), but DO fetch a fresh latest page each time the channel is (re)opened.
    staleTime: Infinity,
    refetchOnMount: 'always',
    // DISC_027: see useChannelDetail — removal 403/404s are owned by the thread screen.
    meta: { silentKinds: ['forbidden', 'notFound'] },
  });

/** Read receipts for an own message — lazy (only while the receipts sheet is open). */
export const useReadReceipts = (
  messageId: number,
  enabled: boolean,
): UseQueryResult<ReadReceipts> =>
  useQuery({
    queryKey: discussionsKeys.receipts(messageId),
    queryFn: () => discussionsApi.getMessageReadReceipts(messageId),
    enabled: enabled && messageId > 0,
    staleTime: 10_000,
  });

export const useRequests = (): UseQueryResult<ChannelRequest[]> =>
  useQuery({ queryKey: discussionsKeys.requests(), queryFn: discussionsApi.listRequests });

/** Directory for the request-form people picker (lazy — only when a form opens). */
export const useDirectory = (enabled: boolean): UseQueryResult<Directory> =>
  useQuery({
    queryKey: discussionsKeys.directory(),
    queryFn: () => discussionsApi.getDirectory('all'),
    enabled,
  });

// ── writes ───────────────────────────────────────────────────────────────────
export const useSendMessage = (): UseMutationResult<
  { messageId: number; duplicate: boolean },
  Error,
  SendMessageInput
> => useMutation({ mutationFn: (input: SendMessageInput) => discussionsApi.sendMessage(input) });

export const useEditMessage = (): UseMutationResult<
  number,
  Error,
  { messageId: number; content: string; removeAttachmentIds?: number[] }
> =>
  useMutation({
    mutationFn: ({ messageId, content, removeAttachmentIds }) =>
      discussionsApi.editMessage(messageId, content, removeAttachmentIds ?? []),
  });

export const useDeleteMessage = (): UseMutationResult<number, Error, number> =>
  useMutation({ mutationFn: (messageId: number) => discussionsApi.deleteMessage(messageId) });

export const useToggleReaction = (): UseMutationResult<
  { emoji: string; action: 'added' | 'removed' },
  Error,
  { messageId: number; emoji: string }
> =>
  useMutation({
    mutationFn: ({ messageId, emoji }) => discussionsApi.toggleReaction(messageId, emoji),
  });

export const usePinMessage = (): UseMutationResult<
  void,
  Error,
  { messageId: number; pin: boolean }
> =>
  useMutation({
    mutationFn: ({ messageId, pin }) => discussionsApi.pinMessage(messageId, pin),
  });

export const useUpdateChannelState = (): UseMutationResult<
  void,
  Error,
  { channelId: number; isPinned?: boolean; isMuted?: boolean }
> =>
  useMutation({
    mutationFn: ({ channelId, isPinned, isMuted }) =>
      discussionsApi.updateChannelState(channelId, { isPinned, isMuted }),
  });

export const useUploadAttachment = (): UseMutationResult<
  Attachment[],
  Error,
  { channelId: number; files: PickedFile[] }
> =>
  useMutation({
    mutationFn: ({ channelId, files }) => discussionsApi.uploadAttachment(channelId, files),
  });

export const useSubmitRequest = (): UseMutationResult<number, Error, ChannelRequestInput> => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ChannelRequestInput) => discussionsApi.submitRequest(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: discussionsKeys.requests() });
    },
  });
};
