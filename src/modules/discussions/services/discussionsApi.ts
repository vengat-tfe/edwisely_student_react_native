// Discussions — the REAL student backend (studenthackathon.edwisely.com/discussions/*).
// Every call goes through the shared `@core/api` client (bearer token + envelope handling
// + offline guard come for free). This file is the ONE place wire (snake_case) shapes are
// parsed into the module's camelCase UI types — screens/components never see raw fields.
//
// POST bodies are form fields (multipart FormData, which this backend reads like
// x-www-form-urlencoded); JSON-array params are stringified. `uploadAttachment` sends the
// files under the `files` key. See DISCUSSIONS_MOBILE_HANDOFF.md for the full contract.
import { api } from '@core/api';

import type {
  Attachment,
  Channel,
  ChannelDetail,
  ChannelKind,
  ChannelRequest,
  ChannelRequestInput,
  ChannelType,
  Directory,
  DirectoryPerson,
  LastMessage,
  Member,
  Message,
  MessagesPage,
  PickedFile,
  Reaction,
  ReadReceipts,
  ReceiptPerson,
  RequestKind,
  RequestStatus,
  SendMessageInput,
  WireAttachment,
} from '../types';
import type { ToneKey } from '../theme';

/** Discussions realtime feature id (handoff §7) — used by the screens' subscriptions. */
export const DISCUSSIONS_FEATURE_ID = 47;

interface ApiEnvelope<T> {
  status: number;
  message: string;
  data: T;
}

const FORM_HEADERS = { 'Content-Type': 'multipart/form-data' };

/** Build a multipart FormData from plain fields (+ optional files under `files`). */
const toForm = (
  fields: Record<string, string | number | undefined>,
  files: PickedFile[] = [],
): FormData => {
  const fd = new FormData();
  Object.entries(fields).forEach(([k, v]) => {
    if (v !== undefined && v !== null) fd.append(k, String(v));
  });
  files.forEach((f) => {
    // RN FormData file shape — cast since the DOM lib types expect a Blob.
    fd.append('files', {
      uri: f.uri,
      name: f.name,
      type: f.mimeType ?? 'application/octet-stream',
    } as unknown as Blob);
  });
  return fd;
};

// ── coercion helpers ──────────────────────────────────────────────────────────
const toBool = (v: unknown): boolean => v === 1 || v === true || v === '1';
const toNum = (v: unknown, fallback = 0): number => {
  const n = typeof v === 'string' ? Number(v) : (v as number);
  return Number.isFinite(n) ? n : fallback;
};
const toStr = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);

// ── display-kind / tone derivation (channel_type → prototype kind) ─────────────
/** class → course · custom/faculty → club. (event kind is only used by the request form.) */
export const channelKind = (type: ChannelType): ChannelKind =>
  type === 'class' ? 'course' : 'club';
/** Course channels use the orange tone; clubs/groups use teal (prototype accents). */
export const toneForKind = (kind: ChannelKind): ToneKey => (kind === 'club' ? 'teal' : 'orange');

// ── mappers ────────────────────────────────────────────────────────────────────
const mapLastMessage = (m: Record<string, unknown> | null | undefined): LastMessage | null => {
  if (!m || typeof m !== 'object') return null;
  return {
    id: toNum(m.id),
    preview: (m.preview as string) ?? '',
    senderId: toNum(m.sender_id),
    senderRole: (m.sender_role as string) ?? '',
    senderName: (m.sender_name as string) ?? '',
    isSystem: toBool(m.is_system),
    createdAt: (m.created_at as string) ?? '',
  };
};

const mapChannel = (c: Record<string, unknown>): Channel => {
  const channelType = ((c.channel_type as string) ?? 'custom') as ChannelType;
  const kind = channelKind(channelType);
  return {
    id: toNum(c.id),
    channelType,
    kind,
    tone: toneForKind(kind),
    name: (c.name as string) ?? '',
    description: toStr(c.description),
    subjectName: toStr(c.subject_name),
    subjectCode: toStr(c.subject_code),
    sectionName: toStr(c.section_name),
    dept: toStr(c.dept),
    createdByUserId: c.created_by_user_id != null ? toNum(c.created_by_user_id) : null,
    isPinned: toBool(c.is_pinned),
    isMuted: toBool(c.is_muted),
    isArchived: toBool(c.is_archived),
    isRemoved: toBool(c.is_removed),
    canManage: toBool(c.can_edit) || toBool(c.can_manage),
    unreadCount: toNum(c.unread_count),
    hasMention: toBool(c.has_mention),
    lastMessage: mapLastMessage(c.last_message as Record<string, unknown>),
    lastActivityAt: toStr(c.last_activity_at),
  };
};

const mapMember = (m: Record<string, unknown>): Member => ({
  userId: toNum(m.user_id),
  userRole: ((m.user_role as string) ?? 'student') as 'faculty' | 'student',
  isAdmin: toBool(m.is_admin),
  isCoOwner: toBool(m.is_co_owner),
  name: (m.name as string) ?? '',
  roll: toStr(m.roll),
  title: toStr(m.title),
});

const mapChannelDetail = (c: Record<string, unknown>): ChannelDetail => {
  const base = mapChannel(c);
  const settings = (c.my_settings as Record<string, unknown> | undefined) ?? {};
  const members = Array.isArray(c.members)
    ? (c.members as Record<string, unknown>[]).map(mapMember)
    : [];
  return {
    ...base,
    isPinned: toBool(settings.is_pinned) || base.isPinned,
    isMuted: toBool(settings.is_muted) || base.isMuted,
    canManage: toBool(settings.can_manage) || toBool(settings.can_edit) || base.canManage,
    members,
    memberCount: toNum(c.member_count, members.length),
  };
};

export const mapAttachment = (a: WireAttachment | Record<string, unknown>): Attachment => {
  const w = a as Record<string, unknown>;
  const ext = ((w.ext as string) ?? '').toLowerCase();
  return {
    id: toNum(w.id),
    filename: (w.filename as string) ?? '',
    ext,
    mimeType: toStr(w.mime_type),
    sizeBytes: toNum(w.size_bytes),
    url: (w.url as string) ?? '',
    isImage:
      toBool(w.is_image) || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'heic'].includes(ext),
    createdAt: toStr(w.created_at),
  };
};

const mapReaction = (r: Record<string, unknown>): Reaction => ({
  emoji: (r.emoji as string) ?? '',
  count: toNum(r.count),
  mine: toBool(r.mine),
});

export const mapMessage = (m: Record<string, unknown>): Message => {
  const replyRaw = m.reply_to as Record<string, unknown> | null | undefined;
  return {
    id: toNum(m.id),
    clientMsgId: toStr(m.client_msg_id),
    channelId: toNum(m.channel_id),
    senderId: toNum(m.sender_id),
    senderRole: ((m.sender_role as string) ?? 'student') as Message['senderRole'],
    authorName: (m.author_name as string) ?? '',
    roll: toStr(m.roll),
    content: (m.content as string) ?? '',
    replyTo:
      replyRaw && typeof replyRaw === 'object'
        ? {
            id: toNum(replyRaw.id),
            authorName: (replyRaw.author_name as string) ?? '',
            preview: (replyRaw.preview as string) ?? '',
          }
        : null,
    isPinned: toBool(m.is_pinned),
    isDeleted: toBool(m.is_deleted),
    isEdited: toBool(m.is_edited),
    isSystem: toBool(m.is_system),
    systemKind: toStr(m.system_kind),
    systemActor: toStr((m.system_payload as Record<string, unknown> | null)?.actor),
    systemSubjects: Array.isArray((m.system_payload as Record<string, unknown> | null)?.subjects)
      ? ((m.system_payload as { subjects: unknown[] }).subjects.filter(
          (s) => typeof s === 'string',
        ) as string[])
      : [],
    editedAt: toStr(m.edited_at),
    createdAt: (m.created_at as string) ?? '',
    attachments: Array.isArray(m.attachments)
      ? (m.attachments as WireAttachment[]).map(mapAttachment)
      : [],
    reactions: Array.isArray(m.reactions)
      ? (m.reactions as Record<string, unknown>[]).map(mapReaction)
      : [],
    isOwn: toBool(m.is_own),
    readBy: m.read_by != null ? toNum(m.read_by) : null,
    totalRecipients: m.total_recipients != null ? toNum(m.total_recipients) : null,
  };
};

const mapReceiptPerson = (p: Record<string, unknown>): ReceiptPerson => ({
  userId: toNum(p.user_id),
  userRole: ((p.user_role as string) ?? 'student') as 'faculty' | 'student',
  name: (p.name as string) ?? '',
  readAt: toStr(p.read_at),
});

const mapDirectoryPerson = (p: Record<string, unknown>): DirectoryPerson => ({
  id: toNum(p.id),
  name: (p.name as string) ?? '',
  role: ((p.role as string) ?? 'student') as 'faculty' | 'student',
  roll: toStr(p.roll),
  roleName: toStr(p.role_name),
  roleId: p.role_id != null ? toNum(p.role_id) : null,
});

const mapRequest = (r: Record<string, unknown>): ChannelRequest => ({
  id: toNum(r.id),
  name: (r.name as string) ?? '',
  kind: ((r.kind as string) ?? 'club') as RequestKind,
  reason: toStr(r.reason),
  status: ((r.status as string) ?? 'pending') as RequestStatus,
  memberCount: toNum(r.member_count),
  createdAt: (r.created_at as string) ?? '',
});

// ── query param types ────────────────────────────────────────────────────────
export type ChannelsFilter = 'all' | 'unread' | 'pinned';

export interface GetMessagesParams {
  channelId: number;
  limit?: number;
  beforeId?: number;
  afterId?: number;
  aroundId?: number;
}

// ── the service ──────────────────────────────────────────────────────────────
export const discussionsApi = {
  listChannels: (filter: ChannelsFilter = 'all', search = ''): Promise<Channel[]> =>
    api
      .get<ApiEnvelope<{ channels: Record<string, unknown>[] }>>('/discussions/getChannels', {
        params: { filter, ...(search.trim() ? { search: search.trim() } : {}) },
      })
      .then((res) => (res.data.channels ?? []).map(mapChannel)),

  getChannelDetail: (channelId: number): Promise<ChannelDetail> =>
    api
      .get<ApiEnvelope<Record<string, unknown>>>('/discussions/getChannelDetail', {
        params: { channel_id: channelId },
      })
      .then((res) => mapChannelDetail(res.data)),

  getMessages: (p: GetMessagesParams): Promise<MessagesPage> =>
    api
      .get<ApiEnvelope<Record<string, unknown>>>('/discussions/getMessages', {
        params: {
          channel_id: p.channelId,
          limit: p.limit ?? 30,
          ...(p.beforeId != null ? { before_id: p.beforeId } : {}),
          ...(p.afterId != null ? { after_id: p.afterId } : {}),
          ...(p.aroundId != null ? { around_id: p.aroundId } : {}),
        },
      })
      .then((res) => ({
        channelId: toNum(res.data.channel_id, p.channelId),
        messages: Array.isArray(res.data.messages)
          ? (res.data.messages as Record<string, unknown>[]).map(mapMessage)
          : [],
        hasMoreBefore: toBool(res.data.has_more_before),
        lastReadMessageId:
          res.data.last_read_message_id != null ? toNum(res.data.last_read_message_id) : null,
      })),

  sendMessage: (input: SendMessageInput): Promise<{ messageId: number; duplicate: boolean }> =>
    api
      .post<ApiEnvelope<{ message_id: number; duplicate?: boolean }>>(
        '/discussions/sendMessage',
        toForm({
          channel_id: input.channelId,
          content: input.content,
          client_msg_id: input.clientMsgId,
          ...(input.attachmentIds && input.attachmentIds.length
            ? { attachment_ids: JSON.stringify(input.attachmentIds) }
            : {}),
          ...(input.replyToId != null ? { reply_to_id: input.replyToId } : {}),
          ...(input.mentions && input.mentions.length
            ? { mentions: JSON.stringify(input.mentions) }
            : {}),
        }),
        { headers: FORM_HEADERS },
      )
      .then((res) => ({
        messageId: toNum(res.data.message_id),
        duplicate: toBool(res.data.duplicate),
      })),

  editMessage: (
    messageId: number,
    content: string,
    removeAttachmentIds: number[] = [],
  ): Promise<number> =>
    api
      .post<ApiEnvelope<{ message_id: number }>>(
        '/discussions/editMessage',
        toForm({
          message_id: messageId,
          content,
          ...(removeAttachmentIds.length
            ? { remove_attachment_ids: JSON.stringify(removeAttachmentIds) }
            : {}),
        }),
        { headers: FORM_HEADERS },
      )
      .then((res) => toNum(res.data.message_id)),

  deleteMessage: (messageId: number): Promise<number> =>
    api
      .post<
        ApiEnvelope<{ message_id: number }>
      >('/discussions/deleteMessage', toForm({ message_id: messageId }), { headers: FORM_HEADERS })
      .then((res) => toNum(res.data.message_id)),

  /** Pin (pin=true) or unpin (pin=false) a message in its channel. Channel-wide — the
   *  backend broadcasts a `message.pinned` realtime event to every member. */
  pinMessage: (messageId: number, pin: boolean): Promise<void> =>
    api
      .post<
        ApiEnvelope<unknown>
      >('/discussions/pinMessage', toForm({ message_id: messageId, pin: pin ? 1 : 0 }), { headers: FORM_HEADERS })
      .then(() => undefined),

  toggleReaction: (
    messageId: number,
    emoji: string,
  ): Promise<{ emoji: string; action: 'added' | 'removed' }> =>
    api
      .post<
        ApiEnvelope<{ emoji: string; action: 'added' | 'removed' }>
      >('/discussions/toggleReaction', toForm({ message_id: messageId, emoji }), { headers: FORM_HEADERS })
      .then((res) => ({ emoji: res.data.emoji, action: res.data.action })),

  // Ephemeral + high-frequency → best-effort (a persistent 401 must never log the user out).
  typing: (channelId: number, isTyping: boolean): Promise<void> =>
    api
      .post<
        ApiEnvelope<unknown>
      >('/discussions/typing', toForm({ channel_id: channelId, is_typing: isTyping ? 1 : 0 }), { headers: FORM_HEADERS, skipAuthLogout: true, timeout: 5000 })
      .then(() => undefined),

  markChannelRead: (channelId: number, upToMessageId?: number): Promise<number> =>
    api
      .post<
        ApiEnvelope<{ last_read_message_id: number }>
      >('/discussions/markChannelRead', toForm({ channel_id: channelId, ...(upToMessageId != null ? { up_to_message_id: upToMessageId } : {}) }), { headers: FORM_HEADERS, skipAuthLogout: true })
      .then((res) => toNum(res.data.last_read_message_id)),

  updateChannelState: (
    channelId: number,
    state: { isPinned?: boolean; isMuted?: boolean },
  ): Promise<void> =>
    api
      .post<ApiEnvelope<unknown>>(
        '/discussions/updateChannelState',
        toForm({
          channel_id: channelId,
          ...(state.isPinned != null ? { is_pinned: state.isPinned ? 1 : 0 } : {}),
          ...(state.isMuted != null ? { is_muted: state.isMuted ? 1 : 0 } : {}),
        }),
        { headers: FORM_HEADERS },
      )
      .then(() => undefined),

  uploadAttachment: (channelId: number, files: PickedFile[]): Promise<Attachment[]> =>
    api
      .post<
        ApiEnvelope<{ attachments: WireAttachment[] }>
      >('/discussions/uploadAttachment', toForm({ channel_id: channelId }, files), { headers: FORM_HEADERS, timeout: 120000 })
      .then((res) => (res.data.attachments ?? []).map(mapAttachment)),

  getMessageReadReceipts: (messageId: number): Promise<ReadReceipts> =>
    api
      .get<ApiEnvelope<Record<string, unknown>>>('/discussions/getMessageReadReceipts', {
        params: { message_id: messageId },
      })
      .then((res) => ({
        messageId: toNum(res.data.message_id, messageId),
        read: Array.isArray(res.data.read)
          ? (res.data.read as Record<string, unknown>[]).map(mapReceiptPerson)
          : [],
        notYet: Array.isArray(res.data.not_yet)
          ? (res.data.not_yet as Record<string, unknown>[]).map(mapReceiptPerson)
          : [],
        readCount: toNum(res.data.read_count),
        totalRecipients: toNum(res.data.total_recipients),
      })),

  getChannelFiles: (channelId: number): Promise<Attachment[]> =>
    api
      .get<ApiEnvelope<{ files: WireAttachment[] }>>('/discussions/getChannelFiles', {
        params: { channel_id: channelId },
      })
      .then((res) => (res.data.files ?? []).map(mapAttachment)),

  getDirectory: (kind: 'all' | 'faculty' | 'students' = 'all', search = ''): Promise<Directory> =>
    api
      .get<
        ApiEnvelope<{ faculty?: Record<string, unknown>[]; students?: Record<string, unknown>[] }>
      >('/discussions/getDirectory', { params: { kind, ...(search.trim() ? { search: search.trim() } : {}) } })
      .then((res) => ({
        faculty: (res.data.faculty ?? []).map(mapDirectoryPerson),
        students: (res.data.students ?? []).map(mapDirectoryPerson),
      })),

  listRequests: (): Promise<ChannelRequest[]> =>
    api
      .get<ApiEnvelope<{ requests: Record<string, unknown>[] }>>('/discussions/myChannelRequests')
      .then((res) => (res.data.requests ?? []).map(mapRequest)),

  submitRequest: (input: ChannelRequestInput): Promise<number> =>
    api
      .post<ApiEnvelope<{ request_id: number }>>(
        '/discussions/requestChannel',
        toForm({
          name: input.name,
          kind: input.kind,
          reason: input.reason,
          member_ids: JSON.stringify(input.members.map((m) => ({ id: m.id, role: m.role }))),
        }),
        { headers: FORM_HEADERS },
      )
      .then((res) => toNum(res.data.request_id)),
};
