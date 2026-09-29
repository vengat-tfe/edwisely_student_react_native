// A channel thread (flat chat): header (channel tile + info), the message list with
// pagination-up, the bottom composer (reply / attachments / edit), and the channel-details
// overlay. The live message array lives in local state — seeded from getMessages, then
// mutated by optimistic sends, mutations and the realtime ROOM subscription
// (apply-then-reconcile; a version/epoch gap re-fetches the latest page).
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  KeyboardAvoidingView,
  KeyboardController,
  KeyboardEvents,
  useReanimatedKeyboardAnimation,
} from 'react-native-keyboard-controller';
import Reanimated, { interpolate, useAnimatedStyle } from 'react-native-reanimated';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';

import { ApiError } from '@core/api';
import { Loader, Touchable } from '@core/components';
import { useTranslation } from '@core/i18n';
import { useRealtimeSubscription } from '@core/realtime';
import { showAlert, showConfirm, showToast, withLoader } from '@core/utils';
import { selectAuthProfile } from '@modules/auth';
import { useAppSelector } from '@store/hooks';
import { useQueryClient } from '@tanstack/react-query';

import { AttachmentPreview } from '../components/AttachmentPreview';
import { DetailsDrawer } from '../components/DetailsDrawer';
import { MentionPickerSheet } from '../components/MentionPickerSheet';
import { MessageActionSheet } from '../components/MessageActionSheet';
import { MessageBubble } from '../components/MessageBubble';
import { MessageContextMenu, type ContextAnchor } from '../components/MessageContextMenu';
import { PinnedBar } from '../components/PinnedBar';
import { ReadReceiptsSheet } from '../components/ReadReceiptsSheet';
import { Icon } from '../Icons';
import { dayKey, dayLabel, KIND_META, withinEditWindow } from '../constants';
import {
  bumpChannelInList,
  discussionsKeys,
  markChannelReadInList,
  setChannelPinnedInList,
  useChannelDetail,
  useChannelFiles,
  useDeleteMessage,
  useEditMessage,
  useInitialMessages,
  usePinMessage,
  useSendMessage,
  useToggleReaction,
  useUpdateChannelState,
  useUploadAttachment,
} from '../hooks/useDiscussions';
import { DISCUSSIONS_FEATURE_ID, discussionsApi, mapAttachment } from '../services/discussionsApi';
import { FONTS, inkOn, ORANGE, PRIMARY, ST, T, toneOf } from '../theme';
import type {
  Attachment,
  Channel,
  ChannelDetail,
  DiscussionsStackParamList,
  EvMessageDeleted,
  EvMessageEdited,
  EvMessageNew,
  EvReactionChanged,
  EvRead,
  EvTyping,
  Member,
  Message,
  MessagesPage,
  PickedFile,
  Reaction,
  SendMessageInput,
} from '../types';

const MAX_FILES = 6;
const MAX_SIZE = 20 * 1024 * 1024;
const TYPING_IDLE_MS = 3000;

/** "YYYY-MM-DD HH:mm:ss" for an optimistic message's created_at (server-style local time). */
const nowServer = (): string => {
  const d = new Date();
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

// ── reaction patch helpers ──────────────────────────────────────────────────
/** Toggle the CALLER's reaction (optimistic). */
const toggleMine = (reactions: Reaction[], emoji: string): Reaction[] => {
  const existing = reactions.find((r) => r.emoji === emoji);
  if (existing?.mine) {
    const count = existing.count - 1;
    return count <= 0
      ? reactions.filter((r) => r.emoji !== emoji)
      : reactions.map((r) => (r.emoji === emoji ? { ...r, count, mine: false } : r));
  }
  if (existing)
    return reactions.map((r) => (r.emoji === emoji ? { ...r, count: r.count + 1, mine: true } : r));
  return [...reactions, { emoji, count: 1, mine: true }];
};
/** Apply ANOTHER user's reaction change (realtime echo, never touches `mine`). */
const applyRemote = (
  reactions: Reaction[],
  emoji: string,
  action: 'added' | 'removed',
): Reaction[] => {
  const existing = reactions.find((r) => r.emoji === emoji);
  if (action === 'added') {
    return existing
      ? reactions.map((r) => (r.emoji === emoji ? { ...r, count: r.count + 1 } : r))
      : [...reactions, { emoji, count: 1, mine: false }];
  }
  if (!existing) return reactions;
  const count = existing.count - 1;
  return count <= 0
    ? reactions.filter((r) => r.emoji !== emoji)
    : reactions.map((r) => (r.emoji === emoji ? { ...r, count } : r));
};

// S7: live room events that add/mutate VISIBLE content. Once the viewer is removed we drop
// these (a removed student must stop seeing new messages) but keep processing lifecycle
// events (membership.changed re-add, channel.removed/archived/updated) so a re-add recovers
// the thread. The durable fix is backend-side — revoke the removed user's channel so it stops
// publishing — this guard is the client's defense-in-depth.
const CONTENT_EVENTS = new Set([
  'chat.message.new',
  'chat.message.edited',
  'chat.message.deleted',
  'reaction.changed',
  'message.pinned',
  'chat.read',
  'chat.typing',
]);

export const DiscussionThreadScreen = (): JSX.Element => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<DiscussionsStackParamList>>();
  const { params } = useRoute<RouteProp<DiscussionsStackParamList, 'DiscussionThread'>>();
  const { channelId, channelName } = params;
  const qc = useQueryClient();

  const profile = useAppSelector(selectAuthProfile);
  const selfId = profile?.user_id ?? 0;
  const selfName = profile?.name ?? t('discussions.roleYou');

  const detailQ = useChannelDetail(channelId);
  const initialQ = useInitialMessages(channelId);
  const [detailsVisible, setDetailsVisible] = useState(false);
  const filesQ = useChannelFiles(channelId, detailsVisible);

  const sendMut = useSendMessage();
  const editMut = useEditMessage();
  const deleteMut = useDeleteMessage();
  const reactMut = useToggleReaction();
  const pinMut = usePinMessage();
  const chanStateMut = useUpdateChannelState();
  const uploadMut = useUploadAttachment();

  // Live message array (ascending) + pagination + read mark.
  const [messages, setMessages] = useState<Message[]>([]);
  const [hasMoreBefore, setHasMoreBefore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [lastReadId, setLastReadId] = useState<number | null>(null);
  // Gates the loader: the empty state must not flash after the query resolves but before
  // the local `messages` array is seeded. False until we've seeded THIS channel.
  const [ready, setReady] = useState(false);
  const seededRef = useRef<number | null>(null);
  const seededAtRef = useRef(0);
  // DSC_046: mirror the live array + paging flags into refs so the leave-snapshot effect
  // (below) can persist them on unmount without re-subscribing on every message change.
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const hasMoreBeforeRef = useRef(hasMoreBefore);
  hasMoreBeforeRef.current = hasMoreBefore;
  const lastReadRef = useRef(lastReadId);
  lastReadRef.current = lastReadId;

  // Composer state.
  const [draft, setDraft] = useState('');
  const [replyTarget, setReplyTarget] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [pendingFiles, setPendingFiles] = useState<PickedFile[]>([]);
  // S19: @-mention picker. `mentioned` records members picked from the sheet so the
  // send can carry `mentions` (a typed "@" with no pick stays plain text).
  const [mentionOpen, setMentionOpen] = useState(false);
  // DISC_024 / #1 / #15: the composer's bottom padding tracks the keyboard's animated
  // progress (0 = down, 1 = up) so it shrinks IN STEP with the keyboard rising, instead
  // of snapping on the keyboardDidShow/Hide event. The old boolean toggle only flipped at
  // the END of the animation (Android fires did-show late), so through the whole open the
  // bar kept its full safe-area inset — the visible gap above the keyboard (#1) that then
  // snapped shut, and the height step that nudged the scroll position (#15). Driving it off
  // the shared `progress` value fixes both, identically on iOS and Android.
  const { progress: kbProgress } = useReanimatedKeyboardAnimation();
  const composerPadStyle = useAnimatedStyle(
    () => ({ paddingBottom: interpolate(kbProgress.value, [0, 1], [insets.bottom + 10, 8]) }),
    [insets.bottom],
  );
  const [mentioned, setMentioned] = useState<Member[]>([]);
  // Controlled ONLY for the frame that prefills an edit — a permanently controlled
  // selection would fight the user's own caret moves (mirrors Faculty's Composer).
  const [selection, setSelection] = useState<{ start: number; end: number } | undefined>(undefined);
  const inputRef = useRef<TextInput>(null);

  // Sheets.
  const [sheetId, setSheetId] = useState<number | null>(null);
  const [receiptsId, setReceiptsId] = useState<number | null>(null);
  const [previewAtt, setPreviewAtt] = useState<Attachment | null>(null);
  // DSC_037: ref mirror so the realtime delete handler can check the currently-open
  // preview without re-subscribing the room whenever the preview changes.
  const previewAttRef = useRef(previewAtt);
  previewAttRef.current = previewAtt;
  // Long-press context menu (Edit / Copy) anchored to the pressed bubble.
  const [ctxId, setCtxId] = useState<number | null>(null);
  const [ctxAnchor, setCtxAnchor] = useState<ContextAnchor | null>(null);
  // Briefly highlights the message a reply-quote tap jumped to.
  const [flashId, setFlashId] = useState<number | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Typing indicator (others).
  const [typingNames, setTypingNames] = useState<Record<number, string>>({});
  const typingTimers = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  // Local archived flag (detail + realtime lifecycle events).
  const [archived, setArchived] = useState(false);
  // S7: the signed-in student was removed from this channel while viewing it.
  const [removed, setRemoved] = useState(false);
  // DISC_027: guard so the "Removed from Channel" alert shows exactly once, even though
  // several queries (detail/messages/files) report the removal at nearly the same time.
  const removalAlertedRef = useRef(false);
  // Once removal is CONFIRMED by a definitive signal (membership.changed naming self,
  // channel.removed, a 403, or is_removed on detail/list), stay removed even if a later
  // getChannelDetail SUCCEEDS without the is_removed flag — the backend opens reads for
  // removed users, so a bare successful detail no longer proves membership. Cleared only
  // by an explicit re-add (membership.changed added+self) or a channel switch.
  const confirmedRemovedRef = useRef(false);
  // The signed-in user's name as it appears in `membership.changed.subjects` (the roster
  // name the backend builds those from). Mirrored from `systemSelfName` each render.
  const selfNameRef = useRef(selfName);
  // S10: the last "load earlier" request failed (offer a retry).
  const [olderError, setOlderError] = useState(false);

  // Scroll bookkeeping.
  const scrollRef = useRef<ScrollView>(null);
  const atBottomRef = useRef(true);
  const wantEndRef = useRef(false);
  // S15: set while focusing the composer FOR A REPLY, so the focus doesn't auto-
  // scroll the list to the bottom (only an actual send should do that).
  const replyFocusRef = useRef(false);
  const rowY = useRef<Record<number, number>>({});
  const rowRefs = useRef<Record<number, View | null>>({});

  const tempSeq = useRef(0);
  const nextTempId = useCallback((): number => {
    tempSeq.current -= 1;
    return tempSeq.current;
  }, []);
  const nextClientId = useCallback(
    (): string => `c-${selfId}-${Date.now()}-${Math.abs(nextTempId())}`,
    [selfId, nextTempId],
  );

  const patch = useCallback((id: number, f: (m: Message) => Message): void => {
    setMessages((ms) => ms.map((m) => (m.id === id ? f(m) : m)));
  }, []);

  // Commit an optimistic message to its real server id, and drop any duplicate that
  // the socket echo may have already appended (echo without a client_msg_id can't
  // reconcile, so it lands as a second copy) — one bubble per message id (S8).
  const commitSentId = useCallback((tempId: number, realId: number): void => {
    setMessages((ms) => {
      const mapped = ms.map((m) =>
        m.id === tempId ? { ...m, id: realId, pending: false, failed: false } : m,
      );
      const seen = new Set<number>();
      return mapped.filter((m) => {
        if (m.id > 0) {
          if (seen.has(m.id)) return false;
          seen.add(m.id);
        }
        return true;
      });
    });
  }, []);

  const markRead = useCallback(
    (upTo?: number): void => {
      // Never mark an archived channel or a removed viewer read — markChannelRead is a
      // write, blocked/pointless in a read-only channel (handoff §5). Skip the local
      // badge clear too, so an archived channel's unread count isn't silently zeroed.
      if (archived || removed) return;
      // Clear the list badge locally — the thread must NOT trigger a getChannels fetch.
      markChannelReadInList(qc, channelId);
      void discussionsApi.markChannelRead(channelId, upTo).catch(() => undefined);
    },
    [channelId, qc, archived, removed],
  );

  // ── live read receipts (handoff §6) ─────────────────────────────────────────
  // Per-reader high-water mark: the last message id already credited to each
  // reader. Seeded from the snapshot's max id on (re)load, so replaying the socket
  // never re-counts reads already baked into the fetched `read_by`. Reset on
  // channel (re)open.
  const readerHighWater = useRef<Record<number, number>>({});
  const seedMaxIdRef = useRef(0);
  // Armed when a channel's page first seeds; consumed once the detail query settles,
  // so the on-open markChannelRead can check archived/removed BEFORE firing.
  const markOnOpenRef = useRef(false);

  // Seed the live array from the fetched latest page. Reseed on a channel change OR when a
  // FRESHER page arrives (reopen refetch / realtime-gap refetch) — but never mid-session
  // (staleTime is Infinity, so `dataUpdatedAt` only advances on an intended refetch), so an
  // optimistic/append-heavy live array is left untouched between fetches.
  useEffect(() => {
    const newChannel = seededRef.current !== channelId;
    // A new channel shows the loader (not the old list / empty state) until its page seeds.
    if (newChannel) setReady(false);
    if (!initialQ.data) return;
    if (!newChannel && initialQ.dataUpdatedAt <= seededAtRef.current) return;
    const page = initialQ.data.messages;
    if (newChannel) {
      setMessages(page);
      setHasMoreBefore(initialQ.data.hasMoreBefore);
    } else {
      // S1: a RESEED (reopen refetch / realtime-gap recovery) MERGES the fresh page
      // with local state instead of replacing it — so paginated older history and
      // optimistic pending/failed sends (negative ids) survive a reconnect blip
      // instead of being wiped. `hasMoreBefore` is left as-is (older history kept).
      setMessages((prev) => {
        const pageIds = new Set(page.map((m) => m.id));
        const pageOldest = page[0]?.id ?? Number.MAX_SAFE_INTEGER;
        const olderKept = prev.filter((m) => m.id > 0 && m.id < pageOldest && !pageIds.has(m.id));
        const optimistic = prev.filter((m) => m.id < 0);
        return [...olderKept, ...page, ...optimistic];
      });
    }
    setLastReadId(initialQ.data.lastReadMessageId);
    seededRef.current = channelId;
    seededAtRef.current = initialQ.dataUpdatedAt;
    // Re-baseline live read-receipt tracking to the freshly-fetched page: its
    // `read_by` already reflects every read up to this max id, so only reads
    // beyond it should increment live (handoff §6).
    seedMaxIdRef.current = page.reduce((mx, m) => Math.max(mx, m.id), 0);
    readerHighWater.current = {};
    wantEndRef.current = true;
    setReady(true);
    // Defer the on-open mark-read to the effect below — it must wait until channel
    // detail has settled so an archived/removed channel is never marked read.
    if (newChannel) markOnOpenRef.current = true;
  }, [initialQ.data, initialQ.dataUpdatedAt, channelId]);

  // On-open mark-read, deferred until the channel detail has SETTLED. Reads
  // `archived`/`isRemoved` straight off the fresh query data (not the derived state,
  // which updates a render later), so an archived channel or a removed viewer never
  // calls markChannelRead (handoff §5). A failed detail (removed/403) → no data → skip.
  useEffect(() => {
    if (!markOnOpenRef.current || !ready || detailQ.isFetching) return;
    markOnOpenRef.current = false;
    const d = detailQ.data;
    if (!d || d.isArchived || d.isRemoved) return;
    markRead();
  }, [ready, detailQ.isFetching, detailQ.data, markRead]);

  // Membership + archived state, driven by the channel-detail query. DSC_042/DSC_043: the
  // decision is made ONLY once the fetch has SETTLED (`!isFetching`). Reacting to a stale
  // cached 403/404 while a refetch is still in flight is what made the "you're no longer a
  // member" banner appear randomly (DSC_042) or stick after being re-added (DSC_043). On a
  // successful fetch you ARE a member → clear `removed` (keyed on `dataUpdatedAt` so it
  // re-runs on every successful refetch, even when structural sharing keeps the same data
  // ref on re-add); only a settled 403/404 marks you removed.
  useEffect(() => {
    if (detailQ.isFetching) return;
    if (detailQ.isSuccess && detailQ.data) {
      setArchived(detailQ.data.isArchived);
      // Reads are OPEN for a removed member now (handoff §5): getChannelDetail
      // succeeds instead of 403-ing, so the read-only lock is derived from the
      // `is_removed` flag rather than an error. Opening an already-removed channel
      // to browse history must NOT pop the removal dialog — pre-arm the "shown once"
      // guard so only a LIVE removal (realtime `channel.removed` / a 403) alerts;
      // the banner alone conveys the read-only state on a deliberate open.
      if (detailQ.data.isRemoved) {
        setRemoved(true);
        confirmedRemovedRef.current = true;
        removalAlertedRef.current = true;
      } else if (!confirmedRemovedRef.current) {
        // Only a detail that DENIES removal AND has no prior confirmed-removal signal
        // clears the lock. A bare success (reads-open, `is_removed` absent) must NOT
        // reset a removal already confirmed live — otherwise the banner flickers off
        // the instant the membership.changed refetch lands.
        setRemoved(false);
      }
      // NOTE: do NOT reset `removalAlertedRef` on the not-removed path. It's reset only
      // on a channel switch (below). Resetting it on every successful fetch reopened the
      // "show once" guard, so a remove→re-add→(stale 403) sequence fired the "Removed
      // from Channel" alert twice.
    } else if (
      detailQ.error instanceof ApiError &&
      (detailQ.error.kind === 'notFound' || detailQ.error.kind === 'forbidden')
    ) {
      confirmedRemovedRef.current = true;
      setRemoved(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailQ.isFetching, detailQ.isSuccess, detailQ.dataUpdatedAt, detailQ.error]);

  // DSC_046: on leaving the channel, snapshot the latest messages into the query cache so
  // re-entering paints them immediately. Without this the cached page predates anything
  // sent/received this session, so the newest messages only appear once refetchOnMount
  // lands — a visible "catch-up" delay. The always-refetch still reconciles in the
  // background; this just makes the FIRST paint on re-entry complete.
  useEffect(
    () => () => {
      const live = messagesRef.current.filter((m) => m.id > 0); // drop optimistic temp ids
      if (live.length === 0) return;
      const CAP = 50;
      const truncated = live.length > CAP;
      const page = truncated ? live.slice(-CAP) : live;
      qc.setQueryData<MessagesPage>(discussionsKeys.messages(channelId), (prev) => ({
        channelId,
        messages: page,
        hasMoreBefore: truncated || hasMoreBeforeRef.current || (prev?.hasMoreBefore ?? false),
        lastReadMessageId: lastReadRef.current ?? prev?.lastReadMessageId ?? null,
      }));
    },
    [channelId, qc],
  );

  // S7: a fresh channel is not "removed" until proven otherwise; S10 resets too.
  useEffect(() => {
    setRemoved(false);
    removalAlertedRef.current = false;
    confirmedRemovedRef.current = false;
    setOlderError(false);
    setMentioned([]);
    setMentionOpen(false);
    // Reset live read-receipt tracking (re-baselined once the new page seeds).
    readerHighWater.current = {};
    seedMaxIdRef.current = 0;
    // Fresh open of an ALREADY-removed channel: getChannels carries `is_removed` (§4),
    // so seed the read-only lock from the list cache — detail may not carry the flag.
    // Suppress the alert (deliberately opening a removed channel to read history should
    // show the banner, not pop a dialog).
    const lists = qc.getQueriesData<Channel[]>({ queryKey: [...discussionsKeys.all, 'channels'] });
    for (const [, list] of lists) {
      const row = Array.isArray(list) ? list.find((c) => c.id === channelId) : undefined;
      if (row?.isRemoved) {
        confirmedRemovedRef.current = true;
        removalAlertedRef.current = true;
        setRemoved(true);
        break;
      }
    }
  }, [channelId, qc]);

  // DISC_027: removal is signalled by whichever comes first — the realtime `channel.removed`
  // event or a detail/messages/files 403/404 (whose generic popups are now suppressed via
  // `silentKinds`). Show ONE tailored alert the moment `removed` flips true.
  useEffect(() => {
    if (!removed || removalAlertedRef.current) return;
    removalAlertedRef.current = true;
    showAlert(t('discussions.removedAlertBody'), undefined, t('discussions.removedAlertTitle'));
  }, [removed, t]);

  // (Membership from getChannelDetail 403/404 is handled by the settled-state effect above —
  // S7/DSC_042/DSC_043. membership.changed refetches detail, so re-add/removal both flow
  // through that once the refetch resolves.)

  // ── realtime ROOM subscription ─────────────────────────────────────────────
  const onEvent = useCallback(
    (e: { type: string; payload: unknown }): void => {
      // S7: after removal the backend may still deliver room events — ignore content events
      // so a removed student stops seeing new messages; lifecycle events still fall through
      // (a `membership.changed` re-add below clears `removed` and recovers the thread). Uses
      // the ref, not `removed` state, which isn't in this callback's deps (would be stale).
      if (confirmedRemovedRef.current && CONTENT_EVENTS.has(e.type)) return;
      switch (e.type) {
        case 'chat.message.new': {
          const p = e.payload as EvMessageNew;
          setMessages((ms) => {
            // Replace an optimistic copy (same client_msg_id) or dedupe an already-present id.
            if (p.client_msg_id && ms.some((m) => m.clientMsgId === p.client_msg_id)) {
              return ms.map((m) =>
                m.clientMsgId === p.client_msg_id
                  ? { ...m, id: p.message_id, pending: false, failed: false }
                  : m,
              );
            }
            if (ms.some((m) => m.id === p.message_id)) return ms;
            const parent = p.reply_to_id != null ? ms.find((m) => m.id === p.reply_to_id) : null;
            const incoming: Message = {
              id: p.message_id,
              clientMsgId: p.client_msg_id ?? null,
              channelId: p.channel_id,
              senderId: p.sender_id,
              senderRole: (p.sender_role as Message['senderRole']) ?? 'student',
              authorName: p.sender_name ?? p.from_name ?? '',
              roll: null,
              content: p.content ?? '',
              replyTo: parent
                ? {
                    id: parent.id,
                    authorName: parent.authorName,
                    preview: parent.content.slice(0, 80),
                  }
                : p.reply_to_id != null
                  ? { id: p.reply_to_id, authorName: '', preview: '' }
                  : null,
              isPinned: false,
              isDeleted: false,
              isEdited: false,
              isSystem: false,
              systemKind: null,
              systemActor: null,
              systemSubjects: [],
              editedAt: null,
              createdAt: p.created_at ?? nowServer(),
              attachments: (p.attachments ?? []).map(mapAttachment),
              reactions: [],
              isOwn: p.sender_id === selfId,
              readBy: null,
              totalRecipients: null,
            };
            if (wantEndRef.current || atBottomRef.current) wantEndRef.current = true;
            return [...ms, incoming];
          });
          // S4: only mark read if the user is actually at the bottom (has seen it).
          // Otherwise it's marked when they scroll down to it (see onScroll).
          if (p.sender_id !== selfId && atBottomRef.current) markRead(p.message_id);
          // Keep the list preview fresh locally — no getChannels fetch from the thread.
          bumpChannelInList(
            qc,
            channelId,
            p.content || (p.attachments?.length ? '📎 Attachment' : ''),
            p.created_at ?? nowServer(),
          );
          break;
        }
        case 'chat.message.edited': {
          const p = e.payload as EvMessageEdited;
          patch(p.message_id, (m) => ({
            ...m,
            content: p.content,
            isEdited: true,
            editedAt: p.edited_at,
          }));
          break;
        }
        case 'chat.message.deleted': {
          const p = e.payload as EvMessageDeleted;
          // DSC_037: if the deleted message's attachment is the one currently open in the
          // full-screen preview, close it — a removed image must not stay viewable.
          const del = messagesRef.current.find((m) => m.id === p.message_id);
          const openId = previewAttRef.current?.id;
          if (del && openId != null && del.attachments.some((a) => a.id === openId)) {
            setPreviewAtt(null);
          }
          patch(p.message_id, (m) => ({
            ...m,
            isDeleted: true,
            content: '',
            attachments: [],
            reactions: [],
          }));
          break;
        }
        case 'reaction.changed': {
          const p = e.payload as EvReactionChanged;
          if (p.user_id === selfId) break; // our own echo — already applied optimistically
          patch(p.message_id, (m) => ({
            ...m,
            reactions: applyRemote(m.reactions, p.emoji, p.action),
          }));
          break;
        }
        case 'message.pinned': {
          const p = e.payload as { message_id: number; is_pinned: number | boolean };
          patch(p.message_id, (m) => ({
            ...m,
            isPinned: p.is_pinned === 1 || p.is_pinned === true,
          }));
          break;
        }
        case 'chat.read': {
          // S — live read receipts (handoff §6). A reader advanced their last-read
          // to `last_read_message_id`; credit each of OUR messages newly covered by
          // that jump (id in (their previous high-water, last_read]). The per-reader
          // high-water — seeded from the snapshot max — makes replays idempotent and
          // keeps REST reads, already baked into `read_by`, from double-counting.
          const p = e.payload as EvRead;
          if (p.user_id === selfId) break; // your own read never bumps your read_by
          const prev = readerHighWater.current[p.user_id] ?? seedMaxIdRef.current;
          if (p.last_read_message_id <= prev) break;
          setMessages((ms) =>
            ms.map((m) => {
              if (!m.isOwn || m.readBy == null || m.totalRecipients == null) return m;
              if (m.id <= prev || m.id > p.last_read_message_id) return m;
              return { ...m, readBy: Math.min(m.readBy + 1, m.totalRecipients) };
            }),
          );
          readerHighWater.current[p.user_id] = p.last_read_message_id;
          break;
        }
        case 'chat.typing': {
          const p = e.payload as EvTyping;
          if (p.user_id === selfId) break;
          if (typingTimers.current[p.user_id]) clearTimeout(typingTimers.current[p.user_id]);
          if (p.is_typing) {
            setTypingNames((n) => ({ ...n, [p.user_id]: p.name }));
            typingTimers.current[p.user_id] = setTimeout(() => {
              setTypingNames((n) => {
                const next = { ...n };
                delete next[p.user_id];
                return next;
              });
            }, 6000);
          } else {
            setTypingNames((n) => {
              const next = { ...n };
              delete next[p.user_id];
              return next;
            });
          }
          break;
        }
        case 'channel.archived':
          setArchived(true);
          void qc.invalidateQueries({ queryKey: discussionsKeys.detail(channelId) });
          break;
        case 'channel.unarchived':
          setArchived(false);
          void qc.invalidateQueries({ queryKey: discussionsKeys.detail(channelId) });
          break;
        case 'channel.removed':
          // S7: removed from the channel while viewing it — lock it down immediately.
          // (Only reaches us if the feature# subscription is live; the room's
          // membership.changed below is the reliable in-thread signal.)
          confirmedRemovedRef.current = true;
          setRemoved(true);
          break;
        case 'membership.changed': {
          // The backend inserts a system message ("X added/removed Y") — re-seed the
          // stream so it appears live, and refresh the roster. It ALSO tells us whether
          // WE were removed/added: `channel.removed` is published to our feature# channel
          // (owned by the list, released while this thread is open), so this room event
          // is the reliable self-removal signal. Match our roster name in `subjects`.
          const mp = e.payload as { action?: string; subjects?: string[] };
          const affectsSelf =
            Array.isArray(mp.subjects) && mp.subjects.includes(selfNameRef.current);
          if (affectsSelf && mp.action === 'removed') {
            confirmedRemovedRef.current = true;
            setRemoved(true);
          } else if (affectsSelf && mp.action === 'added') {
            confirmedRemovedRef.current = false;
            setRemoved(false);
          }
          void qc.invalidateQueries({ queryKey: discussionsKeys.detail(channelId) });
          seededRef.current = null;
          void qc.invalidateQueries({ queryKey: discussionsKeys.messages(channelId) });
          break;
        }
        case 'channel.updated':
          void qc.invalidateQueries({ queryKey: discussionsKeys.detail(channelId) });
          break;
        default:
          break;
      }
    },
    [selfId, patch, markRead, qc, channelId],
  );

  const onGap = useCallback((): void => {
    // Missed messages → re-seed from the latest REST page (source of truth).
    seededRef.current = null;
    void qc.invalidateQueries({ queryKey: discussionsKeys.messages(channelId) });
  }, [qc, channelId]);

  useRealtimeSubscription(
    channelId > 0
      ? { featureId: DISCUSSIONS_FEATURE_ID, scope: 'activity', activityId: channelId }
      : null,
    { onEvent, onGap },
  );

  // Clear typing timers on unmount.
  useEffect(
    () => () => {
      Object.values(typingTimers.current).forEach(clearTimeout);
    },
    [],
  );

  // ── typing (outgoing, best-effort) ──────────────────────────────────────────
  const iAmTyping = useRef(false);
  const typingStop = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notifyTyping = useCallback((): void => {
    if (archived) return;
    if (!iAmTyping.current) {
      iAmTyping.current = true;
      void discussionsApi.typing(channelId, true).catch(() => undefined);
    }
    if (typingStop.current) clearTimeout(typingStop.current);
    typingStop.current = setTimeout(() => {
      iAmTyping.current = false;
      void discussionsApi.typing(channelId, false).catch(() => undefined);
    }, TYPING_IDLE_MS);
  }, [channelId, archived]);
  const stopTyping = useCallback((): void => {
    if (typingStop.current) clearTimeout(typingStop.current);
    if (iAmTyping.current) {
      iAmTyping.current = false;
      void discussionsApi.typing(channelId, false).catch(() => undefined);
    }
  }, [channelId]);
  useEffect(() => () => stopTyping(), [stopTyping]);

  // ── pagination (older) ──────────────────────────────────────────────────────
  const loadOlder = useCallback((): void => {
    if (loadingOlder || !hasMoreBefore || messages.length === 0) return;
    const oldest = messages[0]?.id;
    if (oldest == null || oldest < 0) return;
    setLoadingOlder(true);
    setOlderError(false);
    void discussionsApi
      .getMessages({ channelId, beforeId: oldest })
      .then((page) => {
        setMessages((ms) => {
          const known = new Set(ms.map((m) => m.id));
          const older = page.messages.filter((m) => !known.has(m.id));
          return [...older, ...ms];
        });
        setHasMoreBefore(page.hasMoreBefore);
      })
      // S10: don't fail silently — surface a retry in the "load earlier" row.
      .catch(() => setOlderError(true))
      .finally(() => setLoadingOlder(false));
  }, [loadingOlder, hasMoreBefore, messages, channelId]);

  // ── attachments ─────────────────────────────────────────────────────────────
  const pickFiles = useCallback(async (): Promise<void> => {
    const res = await DocumentPicker.getDocumentAsync({
      multiple: true,
      copyToCacheDirectory: true,
    });
    if (res.canceled) return;
    const picked: PickedFile[] = res.assets.map((a) => ({
      uri: a.uri,
      name: a.name,
      mimeType: a.mimeType ?? null,
      sizeBytes: a.size ?? null,
    }));
    const tooBig = picked.filter((f) => (f.sizeBytes ?? 0) > MAX_SIZE);
    if (tooBig.length) {
      showToast(t('discussions.fileTooLarge'));
    }
    const ok = picked.filter((f) => (f.sizeBytes ?? 0) <= MAX_SIZE);
    setPendingFiles((cur) => {
      const room = MAX_FILES - cur.length;
      if (room <= 0) {
        showToast(t('discussions.tooManyFiles', { count: MAX_FILES }));
        return cur;
      }
      return [...cur, ...ok.slice(0, room)];
    });
  }, [t]);

  // ── send / edit ─────────────────────────────────────────────────────────────
  const scrollToEndSoon = (): void => {
    wantEndRef.current = true;
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
  };

  // Tapping the composer should reveal the latest messages above the keyboard.
  // `wantEndRef` arms the pin; if the keyboard is ALREADY open (no keyboardDidShow
  // will fire) scroll right away, otherwise the keyboardDidShow listener below does
  // the layout-correct scroll once the keyboard has finished animating in — a fixed
  // timeout landed short on small iOS devices (last message hidden).
  const onComposerFocus = (): void => {
    // S15: a reply-initiated focus must not jump to the bottom — beginReply already
    // scrolls the replied message into view. Consume the flag and bail.
    if (replyFocusRef.current) {
      replyFocusRef.current = false;
      return;
    }
    wantEndRef.current = true;
    if (KeyboardController.isVisible()) {
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    }
  };

  const submitEdit = useCallback(
    (target: Message, content: string): void => {
      const trimmed = content.trim();
      if (!trimmed) return;
      // S14: on failure, revert the "edited" flag TOO — a never-successfully-edited
      // message must not keep an "edited" tag. An already-edited message keeps it.
      const prev = target.content;
      const prevEdited = target.isEdited;
      const prevEditedAt = target.editedAt;
      patch(target.id, (m) => ({ ...m, content: trimmed, isEdited: true }));
      setEditing(null);
      setDraft('');
      editMut.mutate(
        { messageId: target.id, content: trimmed },
        {
          onError: () =>
            patch(target.id, (m) => ({
              ...m,
              content: prev,
              isEdited: prevEdited,
              editedAt: prevEditedAt,
            })),
        },
      );
    },
    [editMut, patch],
  );

  const doSend = useCallback(async (): Promise<void> => {
    const content = draft.trim();
    const files = pendingFiles;
    // S17: also wait for channel detail — `archived` defaults false until it loads,
    // so sending before it resolves could post into an archived channel (server 400).
    if ((!content && files.length === 0) || initialQ.isPending || detailQ.isPending || archived)
      return;

    if (editing) {
      submitEdit(editing, content);
      return;
    }

    // Upload attachments first (blocking loader), then send with the returned ids.
    let attachments: Message['attachments'] = [];
    let attachmentIds: number[] = [];
    if (files.length > 0) {
      try {
        const uploaded = await withLoader(t('discussions.uploading'), () =>
          uploadMut.mutateAsync({ channelId, files }),
        );
        attachments = uploaded;
        attachmentIds = uploaded.map((a) => a.id);
      } catch {
        return; // upload failed → global popup already shown; keep the draft/files
      }
    }

    const clientMsgId = nextClientId();
    const tempId = nextTempId();
    // DISC_020: show the delivery tick the moment the message is sent instead of only
    // after leaving and reopening the chat. `totalRecipients` = every member but me;
    // `readBy: 0` renders the grey double-tick + "0/N read" right away — it turns teal
    // and counts up once reads land (thread refetch). Falls back to time-only if the
    // channel detail hasn't loaded (the send guard above already waits for it, so in
    // practice it's always present).
    const recipientTotal = detailQ.data != null ? Math.max(0, detailQ.data.memberCount - 1) : null;
    const optimistic: Message = {
      id: tempId,
      clientMsgId,
      channelId,
      senderId: selfId,
      senderRole: 'student',
      authorName: selfName,
      roll: null,
      content,
      replyTo: replyTarget
        ? {
            id: replyTarget.id,
            authorName: replyTarget.isOwn ? selfName : replyTarget.authorName,
            preview:
              replyTarget.content ||
              (replyTarget.attachments[0] ? `📎 ${replyTarget.attachments[0].filename}` : ''),
          }
        : null,
      isPinned: false,
      isDeleted: false,
      isEdited: false,
      isSystem: false,
      systemKind: null,
      systemActor: null,
      systemSubjects: [],
      editedAt: null,
      createdAt: nowServer(),
      attachments,
      reactions: [],
      isOwn: true,
      readBy: recipientTotal != null ? 0 : null,
      totalRecipients: recipientTotal,
      pending: true,
    };
    setMessages((ms) => [...ms, optimistic]);
    const replyToId = replyTarget?.id ?? null;
    // S19: only mentions whose token survives in the final text are sent; `@channel`
    // is a standalone token (`(?!\w)` avoids "@channels").
    const mentions: NonNullable<SendMessageInput['mentions']> = [
      ...mentioned
        .filter((m) => content.includes(`@${m.name}`))
        .map((m) => ({ kind: 'user' as const, id: m.userId, role: m.userRole })),
      ...(/(^|\s)@channel(?!\w)/.test(content) ? [{ kind: 'channel' as const }] : []),
    ];
    setDraft('');
    setReplyTarget(null);
    setPendingFiles([]);
    setMentioned([]);
    stopTyping();
    scrollToEndSoon();

    // Reflect the send in the list preview locally (no getChannels fetch from the thread).
    bumpChannelInList(
      qc,
      channelId,
      content || (attachments.length ? '📎 Attachment' : ''),
      optimistic.createdAt,
    );
    sendMut.mutate(
      {
        channelId,
        content,
        clientMsgId,
        attachmentIds,
        replyToId,
        ...(mentions.length ? { mentions } : {}),
      },
      {
        onSuccess: (res) => commitSentId(tempId, res.messageId),
        onError: () => patch(tempId, (m) => ({ ...m, pending: false, failed: true })),
      },
    );
  }, [
    draft,
    pendingFiles,
    initialQ.isPending,
    detailQ.isPending,
    detailQ.data,
    archived,
    editing,
    submitEdit,
    channelId,
    selfId,
    selfName,
    replyTarget,
    mentioned,
    uploadMut,
    sendMut,
    patch,
    commitSentId,
    qc,
    stopTyping,
    nextClientId,
    nextTempId,
    t,
  ]);

  const retrySend = useCallback(
    (failed: Message): void => {
      setMessages((ms) => ms.filter((m) => m.id !== failed.id));
      const clientMsgId = failed.clientMsgId ?? nextClientId();
      const tempId = nextTempId();
      setMessages((ms) => [...ms, { ...failed, id: tempId, pending: true, failed: false }]);
      sendMut.mutate(
        {
          channelId,
          content: failed.content,
          clientMsgId,
          attachmentIds: failed.attachments.map((a) => a.id),
          replyToId: failed.replyTo?.id ?? null,
        },
        {
          onSuccess: (res) => commitSentId(tempId, res.messageId),
          onError: () => patch(tempId, (m) => ({ ...m, pending: false, failed: true })),
        },
      );
    },
    [channelId, sendMut, patch, commitSentId, nextClientId, nextTempId],
  );

  // ── reactions ────────────────────────────────────────────────────────────────
  const toggleReaction = useCallback(
    (target: Message, emoji: string): void => {
      if (target.id < 0) return; // optimistic message not yet persisted
      const before = target.reactions;
      patch(target.id, (m) => ({ ...m, reactions: toggleMine(m.reactions, emoji) }));
      reactMut.mutate(
        { messageId: target.id, emoji },
        { onError: () => patch(target.id, (m) => ({ ...m, reactions: before })) },
      );
    },
    [reactMut, patch],
  );

  // ── pin / unpin ────────────────────────────────────────────────────────────────
  // Optimistic: flip isPinned locally (updates the bubble pill + the PinnedBar at once),
  // then call the API and revert on failure. The backend's `message.pinned` realtime echo
  // reconciles to the same value, so applying it here is idempotent.
  const togglePin = useCallback(
    (target: Message): void => {
      if (target.id < 0) return; // optimistic message not yet persisted
      const next = !target.isPinned;
      patch(target.id, (m) => ({ ...m, isPinned: next }));
      pinMut.mutate(
        { messageId: target.id, pin: next },
        { onError: () => patch(target.id, (m) => ({ ...m, isPinned: !next })) },
      );
    },
    [pinMut, patch],
  );

  // ── pin / unpin the CHANNEL (from the details drawer) ──────────────────────────
  // Per-user channel pin (updateChannelState.is_pinned). Optimistic: flip both the detail
  // cache (so the drawer icon updates) and the list cache (so the row re-sorts to the top
  // of its group when the user returns to the list — see DiscussionsScreen); revert on error.
  const setChannelPinnedCaches = useCallback(
    (pinned: boolean): void => {
      qc.setQueryData<ChannelDetail>(discussionsKeys.detail(channelId), (old) =>
        old ? { ...old, isPinned: pinned } : old,
      );
      setChannelPinnedInList(qc, channelId, pinned);
    },
    [qc, channelId],
  );
  const toggleChannelPin = useCallback((): void => {
    const cur = detailQ.data;
    if (!cur) return;
    const next = !cur.isPinned;
    setChannelPinnedCaches(next);
    chanStateMut.mutate(
      { channelId, isPinned: next },
      { onError: () => setChannelPinnedCaches(!next) },
    );
  }, [detailQ.data, channelId, chanStateMut, setChannelPinnedCaches]);

  // ── delete ───────────────────────────────────────────────────────────────────
  const confirmDelete = useCallback(
    (target: Message): void => {
      showConfirm({
        title: t('discussions.deleteTitle'),
        message: t('discussions.deleteConfirm'),
        confirmText: t('discussions.delete'),
        cancelText: t('discussions.cancel'),
        destructive: true,
        onConfirm: () => {
          // DSC_037: if this message's attachment is currently open in the full-screen
          // preview, close it too — the message becomes a "deleted" tombstone, so its
          // attachment must not stay viewable (mirrors the realtime-delete handler).
          const openId = previewAttRef.current?.id;
          if (openId != null && target.attachments.some((a) => a.id === openId)) {
            setPreviewAtt(null);
          }
          patch(target.id, (m) => ({
            ...m,
            isDeleted: true,
            content: '',
            attachments: [],
            reactions: [],
          }));
          // Revert the tombstone if the delete fails (e.g. the window expired mid-action);
          // the global popup already surfaces the server message.
          deleteMut.mutate(target.id, { onError: () => patch(target.id, () => target) });
        },
      });
    },
    [deleteMut, patch, t],
  );

  const copyText = (body: string): void => {
    void Clipboard.setStringAsync(body);
    showToast(t('discussions.copied'));
  };

  // Banner/quote preview text — falls back to the first attachment name (Faculty parity).
  const previewOf = (m: Message): string =>
    m.content || (m.attachments[0] ? `📎 ${m.attachments[0].filename}` : '');

  // Reply → set the target, cancelling any in-flight edit (they're mutually exclusive), and
  // scroll the message being replied to into view above the composer + keyboard.
  const beginReply = (m: Message): void => {
    setEditing(null);
    setDraft('');
    setReplyTarget(m);
    // S15: don't auto-scroll to bottom for this focus; the message being replied to
    // is scrolled into view instead (below). Only a real send pins to the bottom.
    replyFocusRef.current = true;
    wantEndRef.current = false;
    requestAnimationFrame(() => inputRef.current?.focus());
    // Delay so the reply banner + keyboard have laid out before we compute the scroll.
    setTimeout(() => scrollToMessage(m.id, false), 350);
  };

  // S19: a member picked from the mention sheet → drop "@Name" (or "@channel") into
  // the draft, REPLACING the in-progress "@token", and record the member so the send
  // notifies them. Closing the sheet without picking leaves the "@" as plain text.
  const pickMention = (member: Member | null): void => {
    setMentionOpen(false);
    const token = member ? `@${member.name}` : '@channel';
    setDraft((prev) => {
      const base = prev.replace(/(^|\s)@[^\s@]*$/, (_m, lead: string) => lead);
      const needsSpace = base.length > 0 && !base.endsWith(' ');
      return `${base}${needsSpace ? ' ' : ''}${token} `;
    });
    if (member) {
      setMentioned((prev) =>
        prev.some((x) => x.userId === member.userId) ? prev : [...prev, member],
      );
    }
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  // Edit → prefill the draft, drop the caret AFTER the last char, focus (Faculty parity).
  const beginEdit = (m: Message): void => {
    setReplyTarget(null);
    setEditing(m);
    setDraft(m.content);
    setSelection({ start: m.content.length, end: m.content.length });
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  // Scroll a message into view near the top (above the composer/keyboard). `flash` briefly
  // highlights it — on for a reply-quote jump, off when it's just being focused for a reply.
  const scrollToMessage = (id: number, flash = true): void => {
    const y = rowY.current[id];
    if (y == null) return;
    scrollRef.current?.scrollTo({ y: Math.max(0, y - 24), animated: true });
    if (!flash) return;
    setFlashId(id);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlashId(null), 1300);
  };
  useEffect(() => () => (flashTimer.current ? clearTimeout(flashTimer.current) : undefined), []);

  // Pinned-bar source (handoff §Client): the channel's live pinned messages.
  const pinned = useMemo(() => messages.filter((m) => m.isPinned && !m.isDeleted), [messages]);

  // DSC_046 (Android): with the cache warmed on tap, the list can lay out its content WHILE
  // the push transition is still running. Android drops a `scrollToEnd` issued against a
  // ScrollView that isn't fully presented yet, so `onContentSizeChange`'s mid-transition
  // scroll is lost and the thread stays stuck at the top (iOS honours it, so it's fine).
  // `transitionEnd` (closing:false) fires exactly when the incoming push animation finishes
  // — re-assert the bottom then. Still gated by `wantEndRef`, so a user who dragged up
  // during the transition isn't yanked back down.
  useEffect(() => {
    const unsub = navigation.addListener('transitionEnd', (e) => {
      if (!e.data.closing && wantEndRef.current) {
        requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: false }));
      }
    });
    return unsub;
  }, [navigation]);

  // Open the React/emoji action sheet smoothly: if the keyboard is up (e.g. a reply
  // is in progress), close it FIRST and present the sheet only as it hides —
  // otherwise the sheet and the keyboard fight for the bottom of the screen and the
  // sheet peeks out from under the keyboard. iOS emits keyboardWillHide at the START
  // of the hide animation, so presenting then lets the sheet rise as the keyboard
  // falls (smooth); Android doesn't fire will-hide reliably, so wait for did-hide.
  const openActionsFor = useCallback((id: number): void => {
    if (!KeyboardController.isVisible()) {
      setSheetId(id);
      return;
    }
    const evt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const sub = KeyboardEvents.addListener(evt, () => {
      sub.remove();
      setSheetId(id);
    });
    Keyboard.dismiss();
  }, []);

  // When the keyboard finishes opening, land the list at the true bottom (KAV has
  // resized by now, so scrollToEnd is exact) — but only while pinned to the bottom
  // (armed on composer focus / send, released the moment the user drags up).
  useEffect(() => {
    const sub = KeyboardEvents.addListener('keyboardDidShow', () => {
      if (wantEndRef.current) scrollRef.current?.scrollToEnd({ animated: true });
    });
    return () => sub.remove();
  }, []);

  // DSC_038/039/040: replies are shown flat (WhatsApp / Faculty model) — every message
  // stays in strict chronological order and a reply simply renders a quoted preview of its
  // parent inside its own bubble (see MessageBubble). No nesting, no "N replies" thread, so
  // faculty replies appear in-flow (039) and reactions show on reply-bearing messages (040).
  // `byId` still backs the tap-to-jump from a quote to its parent.
  const byId = useMemo(() => {
    const m = new Map<number, Message>();
    for (const x of messages) m.set(x.id, x);
    return m;
  }, [messages]);

  // Long-press → anchor the Edit/Copy menu above the bubble when it sits low on screen,
  // below it otherwise (so the menu never opens off-screen).
  const openContextMenu = useCallback(
    (m: Message): void => {
      Keyboard.dismiss();
      // Edit + Delete are author-only within the 15-minute window (the backend enforces both).
      // A read-only channel (archived, or the viewer was removed) blocks them in the UI too —
      // the menu then offers only Copy (handoff §5); the composer is hidden, so there's no
      // edit surface anyway.
      const writable = !removed && !archived;
      const own = m.isOwn && !m.isDeleted && !m.isSystem && !m.pending && !m.failed;
      const inWindow = withinEditWindow(m.createdAt);
      const canEdit = own && inWindow && writable;
      const canDelete = own && inWindow && writable;
      const el = rowRefs.current[m.id];
      if (!el) {
        setCtxId(m.id);
        setCtxAnchor({ y: Dimensions.get('window').height * 0.5, above: true, canEdit, canDelete });
        return;
      }
      el.measureInWindow((_x, y, _w, h) => {
        const screenH = Dimensions.get('window').height;
        const above = y + h > screenH * 0.6;
        setCtxId(m.id);
        setCtxAnchor({ y: above ? y : y + h, above, canEdit, canDelete });
      });
    },
    [removed, archived],
  );

  const ctxMessage = messages.find((m) => m.id === ctxId) ?? null;
  const closeContextMenu = (): void => {
    setCtxId(null);
    setCtxAnchor(null);
  };

  // ── derived header/display ────────────────────────────────────────────────────
  const detail = detailQ.data;
  // DISC_027 follow-up: a "not a member" load failure (removed / forbidden / notFound)
  // isn't retryable — retrying just 403/404s again. Hide Retry for it (the removed banner
  // + one-time alert already explain the state); genuine load errors keep Retry.
  const notAMember =
    removed ||
    (initialQ.error instanceof ApiError &&
      (initialQ.error.kind === 'forbidden' || initialQ.error.kind === 'notFound'));
  // Roster names drive "@Name" highlighting in bubbles (getMessages returns no mentions).
  const mentionNames = useMemo(() => (detail?.members ?? []).map((mem) => mem.name), [detail]);
  // Issue A: the name a system line ("… removed EDWISELY214") should render as "You". Prefer
  // the roster's own name (same source the backend builds system_payload.subjects from) so
  // the match is exact; fall back to the profile name.
  const systemSelfName = detail?.members.find((mem) => mem.userId === selfId)?.name ?? selfName;
  // Keep the self-removal matcher (used in the realtime membership.changed handler) on
  // the same roster name the backend puts in `subjects`.
  selfNameRef.current = systemSelfName;
  const kind = detail?.kind ?? 'course';
  const tone = toneOf(detail?.tone ?? 'orange');
  const KindIcon = KIND_META[kind].icon;
  const displayName = detail?.name ?? channelName ?? '';
  const memberText = detail ? t('discussions.membersCount', { count: detail.memberCount }) : '';

  const sheetMessage = messages.find((m) => m.id === sheetId) ?? null;
  const receiptMessage = messages.find((m) => m.id === receiptsId) ?? null;

  // First-unread divider index (first incoming message past the read mark).
  const dividerId = useMemo(() => {
    if (lastReadId == null) return null;
    const first = messages.find((m) => m.id > lastReadId && !m.isOwn && !m.isSystem && m.id > 0);
    return first?.id ?? null;
  }, [messages, lastReadId]);

  const typingText = (() => {
    const names = Object.values(typingNames);
    if (names.length === 0) return '';
    if (names.length === 1) return t('discussions.typingOne', { name: names[0] });
    return t('discussions.typingMany', { count: names.length });
  })();

  // One message row — every message renders the same way (flat, chronological). A reply
  // shows its parent as a quoted preview inside its bubble (DSC_038/039/040).
  const renderRow = (m: Message): JSX.Element => (
    <View
      key={m.clientMsgId ?? m.id}
      ref={(el) => {
        rowRefs.current[m.id] = el;
      }}
      onLayout={(e) => {
        rowY.current[m.id] = e.nativeEvent.layout.y;
      }}
      style={flashId === m.id ? styles.flashRow : undefined}
    >
      {dividerId === m.id ? (
        <View style={styles.divider}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>{t('discussions.newMessages')}</Text>
          <View style={styles.dividerLine} />
        </View>
      ) : null}
      <View>
        <MessageBubble
          message={m}
          mentionNames={mentionNames}
          selfName={systemSelfName}
          onOpenActions={() => openActionsFor(m.id)}
          // Tapping a reaction chip toggles it — a write, so it's a no-op in a
          // read-only channel (archived / removed) (handoff §5).
          onToggleReaction={
            removed || archived ? () => undefined : (emoji) => toggleReaction(m, emoji)
          }
          onReply={() => beginReply(m)}
          // Pin is channel-wide; hidden in a read-only channel (archived / removed).
          onTogglePin={removed || archived ? undefined : () => togglePin(m)}
          onLongPress={() => openContextMenu(m)}
          onOpenAttachment={setPreviewAtt}
          onOpenReceipts={() => setReceiptsId(m.id)}
          onPressReplyRef={
            m.replyTo && byId.has(m.replyTo.id) ? () => scrollToMessage(m.replyTo!.id) : undefined
          }
          onRetry={m.failed ? () => retrySend(m) : undefined}
          // Read-only when archived OR the viewer was removed: hides the React/Reply
          // action row and disables swipe-to-reply (handoff §5).
          locked={removed || archived}
        />
      </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        {/* header */}
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <Touchable
            accessibilityLabel={t('common.back')}
            onPress={() => navigation.goBack()}
            style={styles.hBtn}
          >
            <Icon.chevronLeft size={17} color={T.muted} />
          </Touchable>
          <View style={styles.hChannel}>
            <View style={[styles.hTile, { backgroundColor: tone.soft }]}>
              <KindIcon size={18} color={tone.solid} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.hName} numberOfLines={1}>
                {displayName}
              </Text>
              {memberText ? <Text style={styles.hSub}>{memberText}</Text> : null}
            </View>
          </View>
          <Touchable
            accessibilityLabel={t('discussions.channelDetails')}
            onPress={() => setDetailsVisible(true)}
            style={styles.hBtn}
          >
            <Icon.info size={18} color={T.muted} />
          </Touchable>
        </View>

        {/* Pinned bar — read-only strip that jumps to the pinned message on tap.
            Renders null when nothing is pinned (handoff §Client). */}
        <PinnedBar pinned={pinned} onJump={scrollToMessage} />

        {!ready && !initialQ.isError ? (
          <View style={styles.center}>
            <Loader label={t('discussions.loadingThread')} color={PRIMARY} />
          </View>
        ) : initialQ.isError ? (
          // S6: a load failure shows a real error + Retry, NOT the "empty thread" copy.
          <View style={styles.center}>
            <Text style={styles.errorTitle}>{t('discussions.loadErrorTitle')}</Text>
            <Text style={styles.errorBody}>
              {initialQ.error instanceof ApiError && typeof initialQ.error.details === 'string'
                ? initialQ.error.details
                : t('discussions.loadErrorBody')}
            </Text>
            {!notAMember ? (
              <Touchable
                accessibilityLabel={t('discussions.retry')}
                onPress={() => void initialQ.refetch()}
                style={styles.retryBtn}
              >
                <Text style={styles.retryText}>{t('discussions.retry')}</Text>
              </Touchable>
            ) : null}
          </View>
        ) : (
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={16}
            maintainVisibleContentPosition={{ minIndexForVisible: 1 }}
            onScroll={(e) => {
              const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
              const nowAtBottom =
                contentOffset.y + layoutMeasurement.height >= contentSize.height - 40;
              // S4: reaching the bottom = the user has now seen the latest messages,
              // so mark them read here (not the moment they arrive off-screen).
              if (nowAtBottom && !atBottomRef.current) {
                const last = messages[messages.length - 1];
                if (last && last.id > 0) markRead(last.id);
              }
              atBottomRef.current = nowAtBottom;
              if (contentOffset.y < 80) loadOlder();
            }}
            onScrollBeginDrag={() => {
              // The user took control — stop auto-pinning to the bottom.
              wantEndRef.current = false;
            }}
            onContentSizeChange={() => {
              // Stay pinned to the bottom while `wantEndRef` holds (on open + after a send),
              // so late-laid-out rows (attachments/images/day dividers) don't leave us short.
              // Released the moment the user drags (above) — pagination scrolls up freely.
              if (wantEndRef.current) scrollRef.current?.scrollToEnd({ animated: false });
            }}
          >
            {hasMoreBefore ? (
              <View style={styles.olderRow}>
                {loadingOlder ? (
                  <ActivityIndicator color={PRIMARY} />
                ) : (
                  <Touchable
                    accessibilityLabel={
                      olderError ? t('discussions.retry') : t('discussions.loadOlder')
                    }
                    onPress={loadOlder}
                    style={styles.olderBtn}
                  >
                    <Text style={[styles.olderText, olderError ? styles.olderTextError : null]}>
                      {olderError ? t('discussions.loadOlderFailed') : t('discussions.loadOlder')}
                    </Text>
                  </Touchable>
                )}
              </View>
            ) : null}

            {messages.length === 0 ? (
              <View style={styles.emptyBlock}>
                <Text style={styles.emptyTitle}>{t('discussions.emptyThreadTitle')}</Text>
                <Text style={styles.emptyBody}>{t('discussions.emptyThreadBody')}</Text>
              </View>
            ) : null}

            {messages.map((m, i) => {
              // Day divider whenever the calendar day changes (client-computed from created_at).
              const prev = i > 0 ? messages[i - 1] : null;
              const showDay = !prev || dayKey(m.createdAt) !== dayKey(prev.createdAt);
              return (
                <Fragment key={m.clientMsgId ?? m.id}>
                  {showDay ? (
                    <View style={styles.dayDivider}>
                      <View style={styles.dayLine} />
                      <Text style={styles.dayText}>{dayLabel(m.createdAt)}</Text>
                      <View style={styles.dayLine} />
                    </View>
                  ) : null}
                  {renderRow(m)}
                </Fragment>
              );
            })}
          </ScrollView>
        )}

        {/* typing indicator */}
        {typingText ? (
          <View style={styles.typingRow}>
            <Text style={styles.typingText}>{typingText}</Text>
          </View>
        ) : null}

        {/* composer / read-only banner */}
        {removed ? (
          // S7: removed from the channel → no composer, just an explanation.
          <View style={[styles.readOnly, { paddingBottom: insets.bottom + 12 }]}>
            <Icon.info size={15} color={T.muted} />
            <Text style={styles.readOnlyText}>{t('discussions.removedBanner')}</Text>
          </View>
        ) : archived ? (
          <View style={[styles.readOnly, { paddingBottom: insets.bottom + 12 }]}>
            <Icon.info size={15} color={T.muted} />
            <Text style={styles.readOnlyText}>{t('discussions.archivedBanner')}</Text>
          </View>
        ) : (
          // DISC_024 / #1 / #15: paddingBottom is animated off the keyboard's progress
          // (composerPadStyle) — keyboard up → ~8px above the input; keyboard down → the
          // safe-area inset so the bar clears the home indicator — tracked continuously so
          // it never lags into a gap or snaps (see composerPadStyle where it's defined).
          <Reanimated.View style={[styles.composerWrap, composerPadStyle]}>
            {/* reply / edit banner */}
            {replyTarget || editing ? (
              <View style={styles.contextBar}>
                <View style={[styles.contextAccent, { backgroundColor: ORANGE.solid }]} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.contextLabel}>
                    {editing
                      ? t('discussions.editing')
                      : t('discussions.replyingTo', {
                          name: replyTarget?.isOwn
                            ? t('discussions.roleYou')
                            : (replyTarget?.authorName ?? ''),
                        })}
                  </Text>
                  <Text style={styles.contextBody} numberOfLines={1}>
                    {(editing ?? replyTarget) ? previewOf((editing ?? replyTarget)!) : ''}
                  </Text>
                </View>
                <Touchable
                  accessibilityLabel={t('discussions.cancel')}
                  onPress={() => {
                    setReplyTarget(null);
                    if (editing) {
                      setEditing(null);
                      setDraft('');
                    }
                  }}
                  style={styles.contextClose}
                >
                  <Icon.x size={14} color={T.muted} />
                </Touchable>
              </View>
            ) : null}

            {/* pending attachments */}
            {pendingFiles.length > 0 ? (
              <View style={styles.pendingRow}>
                {pendingFiles.map((f, i) => (
                  <View key={`${f.name}-${i}`} style={styles.pendingChip}>
                    <Icon.docs size={12} color={PRIMARY} />
                    <Text style={styles.pendingName} numberOfLines={1}>
                      {f.name}
                    </Text>
                    <Touchable
                      accessibilityLabel={t('discussions.cancel')}
                      onPress={() => setPendingFiles((cur) => cur.filter((_, idx) => idx !== i))}
                      style={styles.pendingX}
                    >
                      <Icon.x size={11} color={PRIMARY} />
                    </Touchable>
                  </View>
                ))}
              </View>
            ) : null}

            <View style={styles.composer}>
              {!editing ? (
                <Touchable
                  accessibilityLabel={t('discussions.attach')}
                  onPress={() => void pickFiles()}
                  style={styles.attachBtn}
                >
                  <Icon.paperclip size={18} color={T.muted} />
                </Touchable>
              ) : null}
              <TextInput
                ref={inputRef}
                value={draft}
                onChangeText={(v) => {
                  // S19: typing "@" (at the start or after a space) opens the mention
                  // sheet; "a@b" emails don't trigger it. Guard on growth so it fires
                  // on the keystroke that ADDS the "@".
                  const typedAt = v.length > draft.length && /(^|\s)@$/.test(v);
                  setDraft(v);
                  notifyTyping();
                  if (typedAt) {
                    Keyboard.dismiss();
                    setMentionOpen(true);
                  }
                }}
                selection={selection}
                // Hand the caret back to the user once the edit-prefill has landed.
                onSelectionChange={() => setSelection(undefined)}
                onFocus={onComposerFocus}
                editable={!initialQ.isPending}
                placeholder={t('discussions.messagePlaceholder')}
                placeholderTextColor={T.mutedSoft}
                style={styles.composerInput}
                multiline
              />
              <Touchable
                accessibilityLabel={t('discussions.send')}
                onPress={() => void doSend()}
                style={[
                  styles.composerSend,
                  {
                    opacity:
                      (draft.trim() || pendingFiles.length > 0) &&
                      !initialQ.isPending &&
                      !detailQ.isPending
                        ? 1
                        : 0.5,
                  },
                ]}
              >
                <Icon.send size={17} color={inkOn(PRIMARY)} />
              </Touchable>
            </View>
          </Reanimated.View>
        )}
      </KeyboardAvoidingView>

      {detail ? (
        <DetailsDrawer
          detail={detail}
          files={filesQ.data ?? []}
          filesLoading={filesQ.isPending && detailsVisible}
          selfId={selfId}
          visible={detailsVisible}
          onClose={() => setDetailsVisible(false)}
          // A removed viewer is no longer a member → hide the channel pin/unpin control.
          onTogglePin={removed ? undefined : toggleChannelPin}
        />
      ) : null}

      <MessageActionSheet
        message={sheetMessage}
        onReact={(emoji) => {
          if (sheetMessage) toggleReaction(sheetMessage, emoji);
          setSheetId(null);
        }}
        onReply={() => {
          if (sheetMessage) beginReply(sheetMessage);
          setSheetId(null);
        }}
        onCopy={() => {
          if (sheetMessage) copyText(sheetMessage.content);
          setSheetId(null);
        }}
        onEdit={() => {
          if (sheetMessage) beginEdit(sheetMessage);
          setSheetId(null);
        }}
        onDelete={() => {
          if (sheetMessage) confirmDelete(sheetMessage);
          setSheetId(null);
        }}
        onClose={() => setSheetId(null)}
      />

      <ReadReceiptsSheet message={receiptMessage} onClose={() => setReceiptsId(null)} />

      <MentionPickerSheet
        visible={mentionOpen}
        members={detail?.members ?? []}
        onPick={pickMention}
        onClose={() => {
          // DISC_019: cancelling returns control to the composer — refocus it so the
          // keyboard rises as the sheet slides away (a smooth hand-off, no dead state).
          setMentionOpen(false);
          requestAnimationFrame(() => inputRef.current?.focus());
        }}
      />

      <AttachmentPreview attachment={previewAtt} onClose={() => setPreviewAtt(null)} />

      <MessageContextMenu
        anchor={ctxMessage ? ctxAnchor : null}
        onEdit={() => {
          if (ctxMessage) beginEdit(ctxMessage);
          closeContextMenu();
        }}
        onCopy={() => {
          if (ctxMessage) copyText(ctxMessage.content);
          closeContextMenu();
        }}
        onDelete={() => {
          const target = ctxMessage;
          closeContextMenu();
          if (target) confirmDelete(target);
        }}
        onClose={closeContextMenu}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  fill: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  hBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hChannel: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11, minWidth: 0 },
  hTile: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hName: { fontFamily: FONTS.sansBold, fontSize: 15, color: T.ink },
  hSub: { fontFamily: FONTS.mono, fontSize: 11, color: T.muted, marginTop: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  errorTitle: {
    fontFamily: FONTS.serif,
    fontSize: 18,
    color: T.ink,
    textAlign: 'center',
    marginBottom: 6,
  },
  errorBody: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    lineHeight: 20,
    color: T.muted,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 16,
    paddingVertical: 9,
    paddingHorizontal: 20,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  retryText: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: PRIMARY },
  list: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 20, gap: 14 },
  flashRow: {
    backgroundColor: `${ORANGE.solid}14`,
    borderRadius: 12,
    marginHorizontal: -6,
    paddingHorizontal: 6,
  },
  olderRow: { alignItems: 'center', paddingVertical: 6 },
  olderBtn: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  olderText: { fontFamily: FONTS.monoMedium, fontSize: 11.5, color: T.muted },
  olderTextError: { color: ST.danger },
  dayDivider: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 4 },
  dayLine: { flex: 1, height: 1, backgroundColor: T.line },
  dayText: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 2 },
  dividerLine: { flex: 1, height: 1, backgroundColor: `${ORANGE.solid}44` },
  dividerText: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    color: ORANGE.ink,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  emptyBlock: { alignItems: 'center', justifyContent: 'center', paddingVertical: 50, gap: 6 },
  emptyTitle: { fontFamily: FONTS.serif, fontSize: 18, color: T.ink, textAlign: 'center' },
  emptyBody: { fontFamily: FONTS.sans, fontSize: 13, color: T.muted, textAlign: 'center' },
  typingRow: { paddingHorizontal: 20, paddingBottom: 4 },
  typingText: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft, fontStyle: 'italic' },
  readOnly: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surfaceAlt,
  },
  readOnlyText: { fontFamily: FONTS.sansMedium, fontSize: 12.5, color: T.muted },
  composerWrap: {
    paddingHorizontal: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
    gap: 8,
  },
  contextBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: T.surfaceAlt,
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  contextAccent: { width: 3, alignSelf: 'stretch', borderRadius: 2 },
  contextLabel: { fontFamily: FONTS.sansBold, fontSize: 11.5, color: ORANGE.ink },
  contextBody: { fontFamily: FONTS.sans, fontSize: 12, color: T.muted, marginTop: 1 },
  contextClose: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pendingRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pendingChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: 180,
    backgroundColor: `${PRIMARY}12`,
    paddingLeft: 10,
    paddingRight: 4,
    paddingVertical: 5,
    borderRadius: 999,
  },
  pendingName: { flexShrink: 1, fontFamily: FONTS.sansMedium, fontSize: 11.5, color: PRIMARY },
  pendingX: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: `${PRIMARY}22`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 9 },
  attachBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerInput: {
    flex: 1,
    maxHeight: 120,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 15,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: T.ink,
    backgroundColor: T.bg,
  },
  composerSend: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: PRIMARY,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
