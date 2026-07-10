// Domain types for the Discussions module + its navigation param list. Shapes are
// derived 1:1 from the prototype's data (DISCUSSION_CHANNELS / DISCUSSION_THREAD /
// MY_CHANNEL_REQUESTS / channelInfo). This IS the API contract — when the backend
// lands, only services/discussionsApi.ts changes (see its 🔧 FAKE API banner).
import type { ToneKey } from './theme';

/** Channel category — drives the section grouping, icon and tone. */
export type ChannelKind = 'course' | 'club' | 'event';

/** Author role within a thread — drives the role pill + bubble alignment/colour. */
export type PostRole = 'faculty' | 'student' | 'self';

/** Request lifecycle (institution approves a student-requested channel). */
export type RequestStatus = 'pending' | 'approved';

/** Reaction count keyed by emoji (e.g. { '👍': 14, '🔥': 6 }). */
export type ReactionCounts = Record<string, number>;

/** A channel row in the Channels tab. */
export interface DiscussionChannel {
  id: string;
  name: string;
  kind: ChannelKind;
  members: number;
  /** Faculty owner name, or null for a student-run club/event. */
  faculty: string | null;
  unread: number;
  /** Last-message preview line. */
  last: string;
  /** Relative time label, e.g. "8m", "Yesterday". */
  when: string;
  tone: ToneKey;
  pinned?: boolean;
}

/** A reply nested under a thread post. */
export interface ThreadReply {
  id: string;
  who: string;
  /** Avatar initials, e.g. "SP". */
  av: string;
  role: PostRole;
  when: string;
  body: string;
}

/** A top-level message in a channel thread. */
export interface ThreadPost {
  id: string;
  who: string;
  av: string;
  role: PostRole;
  when: string;
  body: string;
  reacts: ReactionCounts;
  tone: ToneKey;
  pinned?: boolean;
  replyList: ThreadReply[];
}

/** A member row in the channel-details drawer. */
export interface ChannelMember {
  name: string;
  role: PostRole;
}

/** A shared file in the channel-details drawer. */
export interface ChannelFile {
  name: string;
  kind: string;
  by: string;
  when: string;
}

/** A pinned message in the channel-details drawer. */
export interface PinnedMessage {
  who: string;
  when: string;
  body: string;
}

/**
 * Everything the details drawer needs, computed per channel (prototype `channelInfo`).
 * The "about" blurb is presentation copy → built from i18n in the drawer (kind + name),
 * so it is intentionally NOT stored here.
 */
export interface ChannelInfo {
  members: ChannelMember[];
  /** Enrolled members beyond the sample list (for the "N more enrolled" note). */
  more: number;
  files: ChannelFile[];
  pinned: PinnedMessage[];
}

/** One fetch for a thread screen: the channel, its posts and its details. */
export interface ThreadData {
  channel: DiscussionChannel;
  posts: ThreadPost[];
  info: ChannelInfo;
}

/** A student's request for a new channel. */
export interface ChannelRequest {
  id: string;
  name: string;
  kind: ChannelKind;
  reason: string;
  members: string[];
  status: RequestStatus;
  when: string;
}

/** Payload for submitting a new-channel request. */
export interface ChannelRequestInput {
  name: string;
  kind: ChannelKind;
  reason: string;
  members: string[];
}

/** Per-module navigation params (typed route args live here). */
export type DiscussionsStackParamList = {
  DiscussionsHome: undefined;
  DiscussionThread: { channelId: string };
};
