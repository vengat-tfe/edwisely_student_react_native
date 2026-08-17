// Domain types for the Discussions module — the REAL student backend contract
// (studenthackathon.edwisely.com/discussions/*, see DISCUSSIONS_MOBILE_HANDOFF.md).
// Wire shapes are snake_case; the service (services/discussionsApi.ts) maps them into
// the camelCase UI types below, so screens/components never see raw wire fields.
import type { ToneKey } from './theme';

/** Backend channel category. Students only ever see `class` / `custom` (+ rare `faculty`). */
export type ChannelType = 'class' | 'faculty' | 'custom';

/** Display kind — drives the section grouping, icon and tone (mapped from ChannelType). */
export type ChannelKind = 'course' | 'club' | 'event';

/** Message author role. `system` = a generated membership/lifecycle line. */
export type MessageRole = 'faculty' | 'student' | 'system';

/** A student channel request is for a club or an event. */
export type RequestKind = 'club' | 'event';

/** Request lifecycle (HOD / Principal approves a student-requested channel). */
export type RequestStatus = 'pending' | 'approved' | 'rejected';

// ─────────────────────────────────────────────────────────────────────────────
// Channels
// ─────────────────────────────────────────────────────────────────────────────

/** Last-message preview carried by a channel-list item. */
export interface LastMessage {
  id: number;
  preview: string;
  senderId: number;
  senderRole: string;
  senderName: string;
  isSystem: boolean;
  createdAt: string;
}

/** A channel row in the Channels tab (`getChannels` item). */
export interface Channel {
  id: number;
  channelType: ChannelType;
  /** Derived display kind (class→course, custom/faculty→club). */
  kind: ChannelKind;
  /** Derived tone for the icon tile / accents. */
  tone: ToneKey;
  name: string;
  description: string | null;
  subjectName: string | null;
  subjectCode: string | null;
  sectionName: string | null;
  dept: string | null;
  createdByUserId: number | null;
  isPinned: boolean;
  isMuted: boolean;
  isArchived: boolean;
  /** Viewer was removed and is now read-only (handoff §4). Frozen at removal —
   *  unread=0, no mentions, history capped — but the row stays in the list and
   *  history stays readable. Absent on older backends → treated as false. */
  isRemoved: boolean;
  /** UI gates from the server — never recompute role logic client-side. */
  canManage: boolean;
  unreadCount: number;
  hasMention: boolean;
  lastMessage: LastMessage | null;
  lastActivityAt: string | null;
}

/** A member row in the channel-details drawer. */
export interface Member {
  userId: number;
  userRole: 'faculty' | 'student';
  isAdmin: boolean;
  isCoOwner: boolean;
  name: string;
  roll: string | null;
  title: string | null;
}

/** `getChannelDetail` — a channel plus its member list and the caller's settings. */
export interface ChannelDetail extends Channel {
  members: Member[];
  memberCount: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Messages
// ─────────────────────────────────────────────────────────────────────────────

/** A file attached to a message. */
export interface Attachment {
  id: number;
  filename: string;
  ext: string;
  mimeType: string | null;
  sizeBytes: number;
  url: string;
  isImage: boolean;
  createdAt: string | null;
}

/** One reaction bucket on a message. `mine` = the caller reacted with this emoji. */
export interface Reaction {
  emoji: string;
  count: number;
  mine: boolean;
}

/** The quoted parent shown on a reply bubble. */
export interface ReplyRef {
  id: number;
  authorName: string;
  preview: string;
}

/** A single message in a channel (flat, ascending). */
export interface Message {
  /** Real server id. Optimistic (unsent) messages use a negative temp id. */
  id: number;
  /** Idempotency key for optimistic send / de-dupe against the realtime echo. */
  clientMsgId: string | null;
  channelId: number;
  senderId: number;
  senderRole: MessageRole;
  authorName: string;
  roll: string | null;
  content: string;
  replyTo: ReplyRef | null;
  isPinned: boolean;
  isDeleted: boolean;
  isEdited: boolean;
  isSystem: boolean;
  /** channel_created | member_added | member_removed (system messages only). */
  systemKind: string | null;
  /** system_payload.actor — who performed the action. */
  systemActor: string | null;
  /** system_payload.subjects — the affected member names. */
  systemSubjects: string[];
  editedAt: string | null;
  createdAt: string;
  attachments: Attachment[];
  reactions: Reaction[];
  isOwn: boolean;
  /** Present only on YOUR messages. */
  readBy: number | null;
  totalRecipients: number | null;
  /** Optimistic send that hasn't been confirmed by the server yet. */
  pending?: boolean;
  /** Optimistic send that failed (offline / rejected) — offer a retry. */
  failed?: boolean;
}

/** `getMessages` page. */
export interface MessagesPage {
  channelId: number;
  messages: Message[];
  hasMoreBefore: boolean;
  lastReadMessageId: number | null;
}

/** A locally-picked file, before upload. */
export interface PickedFile {
  uri: string;
  name: string;
  mimeType: string | null;
  sizeBytes: number | null;
}

/** Fields needed to POST a message. */
export interface SendMessageInput {
  channelId: number;
  content: string;
  clientMsgId: string;
  attachmentIds?: number[];
  replyToId?: number | null;
  /** Per-user mentions picked from the composer; `@channel` notifies everyone. */
  mentions?: ({ kind: 'user'; id: number; role: 'faculty' | 'student' } | { kind: 'channel' })[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Channel requests + directory
// ─────────────────────────────────────────────────────────────────────────────

/** A person in the directory people-picker. */
export interface DirectoryPerson {
  id: number;
  name: string;
  role: 'faculty' | 'student';
  roll: string | null;
  roleName: string | null;
  roleId: number | null;
}

/** `getDirectory` result. */
export interface Directory {
  faculty: DirectoryPerson[];
  students: DirectoryPerson[];
}

/** A student's request for a new channel. */
export interface ChannelRequest {
  id: number;
  name: string;
  kind: RequestKind;
  reason: string | null;
  status: RequestStatus;
  memberCount: number;
  createdAt: string;
}

/** One reader in a message's read-receipts. */
export interface ReceiptPerson {
  userId: number;
  userRole: 'faculty' | 'student';
  name: string;
  readAt: string | null;
}

/** `getMessageReadReceipts` result (own messages). */
export interface ReadReceipts {
  messageId: number;
  read: ReceiptPerson[];
  notYet: ReceiptPerson[];
  readCount: number;
  totalRecipients: number;
}

/** Payload for submitting a new-channel request. */
export interface ChannelRequestInput {
  name: string;
  kind: RequestKind;
  reason: string;
  members: { id: number; role: 'faculty' | 'student' }[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Realtime event payloads (handoff §7.4) — only the ones the student handles.
// ─────────────────────────────────────────────────────────────────────────────

export interface EvMessageNew {
  message_id: number;
  channel_id: number;
  sender_id: number;
  sender_name: string;
  sender_role?: string;
  content: string;
  reply_to_id: number | null;
  attachments?: WireAttachment[];
  created_at: string;
  client_msg_id: string | null;
  preview?: string;
  from_name?: string;
}
export interface EvMessageEdited {
  message_id: number;
  content: string;
  edited_at: string;
}
export interface EvMessageDeleted {
  message_id: number;
}
export interface EvReactionChanged {
  message_id: number;
  emoji: string;
  action: 'added' | 'removed';
  user_id: number;
}
export interface EvTyping {
  user_id: number;
  user_role: string;
  name: string;
  is_typing: boolean;
}
export interface EvRead {
  user_id: number;
  last_read_message_id: number;
}
export interface EvChannelId {
  channel_id: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Raw wire shapes (parsed in the service only)
// ─────────────────────────────────────────────────────────────────────────────

export interface WireAttachment {
  id: number;
  filename: string;
  ext: string;
  mime_type?: string | null;
  size_bytes: number;
  url: string;
  is_image?: boolean;
  created_at?: string | null;
}

/** Per-module navigation params (typed route args live here). */
export type DiscussionsStackParamList = {
  DiscussionsHome: undefined;
  DiscussionThread: { channelId: number; channelName?: string };
};
