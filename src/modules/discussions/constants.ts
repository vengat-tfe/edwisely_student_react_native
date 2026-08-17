// Non-branded, module-local mappings shared by the Discussions screens/components:
// channel-kind → icon/tone/i18n keys, the reaction set, role helpers and small display
// helpers (relative time, file size, edit-window). (Icons are components, so this can't
// live in the data service.)
import { Icon, type IconProps } from './Icons';
import { ORANGE, TEAL, type Tone } from './theme';
import type { ChannelKind, MessageRole, RequestKind } from './types';

type IconCmp = (p: IconProps) => JSX.Element;

/** How a message renders its author pill/alignment: `self` = the caller's own message. */
export type DisplayRole = 'faculty' | 'student' | 'self' | 'system';

/** Reaction emojis offered in the action sheet (matches the prototype reference row). */
export const REACTIONS = ['👍', '❤️', '🙏', '🎉', '😂', '💯'] as const;

/** Own message can be edited/deleted only within this window (server enforces it too). */
export const EDIT_WINDOW_MS = 15 * 60 * 1000;

/**
 * Strip emoji (and their variation selectors / ZWJ / keycap / regional-indicator
 * parts) from a string — a channel name must not contain emojis. Targeted so normal
 * letters, numbers and punctuation survive; only pictographic codepoints are removed.
 */
export const stripEmoji = (value: string): string =>
  value
    // Pictographs, dingbats, misc symbols and regional-indicator (flag) letters.
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{1F1E6}-\u{1F1FF}]/gu, '')
    // Then any emoji joiners left dangling: variation selectors, ZWJ, enclosing keycap.
    // (Kept out of a character class — combining marks there trip the linter.)
    .replace(/\u{FE0F}|\u{FE0E}|\u{200D}|\u{20E3}/gu, '');

export interface KindMeta {
  icon: IconCmp;
  tone: Tone;
  labelKey: 'discussions.kindCourse' | 'discussions.kindClub' | 'discussions.kindEvent';
  groupKey: 'discussions.groupCourse' | 'discussions.groupClub' | 'discussions.groupEvent';
  aboutKey: 'discussions.aboutCourse' | 'discussions.aboutClub' | 'discussions.aboutEvent';
}

// prototype CHANNEL_KIND: course→book/orange, club→users/teal, event→sparkles/orange.
export const KIND_META: Record<ChannelKind, KindMeta> = {
  course: {
    icon: Icon.book,
    tone: ORANGE,
    labelKey: 'discussions.kindCourse',
    groupKey: 'discussions.groupCourse',
    aboutKey: 'discussions.aboutCourse',
  },
  club: {
    icon: Icon.users,
    tone: TEAL,
    labelKey: 'discussions.kindClub',
    groupKey: 'discussions.groupClub',
    aboutKey: 'discussions.aboutClub',
  },
  event: {
    icon: Icon.sparkles,
    tone: ORANGE,
    labelKey: 'discussions.kindEvent',
    groupKey: 'discussions.groupEvent',
    aboutKey: 'discussions.aboutEvent',
  },
};

/** Order the Channels tab renders kind sections in. */
export const GROUP_ORDER: ChannelKind[] = ['course', 'club', 'event'];

/** Kinds a student may request (club / event). */
export const REQUEST_KINDS: RequestKind[] = ['club', 'event'];

/** The display role for a message: `self` when it's the caller's own. */
export const displayRole = (senderRole: MessageRole, isOwn: boolean): DisplayRole =>
  isOwn && senderRole !== 'system' ? 'self' : (senderRole as DisplayRole);

/** i18n key for a role pill's text. */
export const roleLabelKey = (
  role: DisplayRole,
): 'discussions.roleFaculty' | 'discussions.roleYou' | 'discussions.roleStudent' =>
  role === 'faculty'
    ? 'discussions.roleFaculty'
    : role === 'self'
      ? 'discussions.roleYou'
      : 'discussions.roleStudent';

/** Role pill tone, or null for a plain student / system (no colored pill — prototype). */
export const roleTone = (role: DisplayRole): Tone | null =>
  role === 'faculty' ? TEAL : role === 'self' ? ORANGE : null;

/** Avatar text from a display name (first two initials). */
export const initialsOf = (name: string): string =>
  name
    .trim()
    .replace(/^(Dr|Prof|Mr|Ms|Mrs)\.?\s*/i, '')
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase() || '?';

/** Parse the backend's "YYYY-MM-DD HH:mm:ss" (server local) into a Date. */
export const parseServerDate = (s: string): Date => new Date(s.replace(' ', 'T'));

/** Compact relative time for list rows / message headers ("now", "8m", "3h", "2d", date). */
export const relativeTime = (iso: string | null | undefined): string => {
  if (!iso) return '';
  const then = parseServerDate(iso).getTime();
  if (!Number.isFinite(then)) return '';
  const diff = Date.now() - then;
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'now';
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d`;
  return parseServerDate(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

/** Start-of-day timestamp for `iso` — the key that groups messages into day buckets. */
export const dayKey = (iso: string): number => {
  const d = parseServerDate(iso);
  if (!Number.isFinite(d.getTime())) return 0;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

/** Day-divider label: "Today" / "Yesterday" / "16 Jul" (adds the year once it's not this one). */
export const dayLabel = (iso: string): string => {
  const d = parseServerDate(iso);
  if (!Number.isFinite(d.getTime())) return '';
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const diffDays = Math.round((startToday - dayKey(iso)) / 86400000);
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  const opts: Intl.DateTimeFormatOptions =
    d.getFullYear() === now.getFullYear()
      ? { day: 'numeric', month: 'short' }
      : { day: 'numeric', month: 'short', year: 'numeric' };
  return d.toLocaleDateString(undefined, opts);
};

/** Clock time ("2:03 PM") for a message bubble. */
export const clockTime = (iso: string): string => {
  const d = parseServerDate(iso);
  if (!Number.isFinite(d.getTime())) return '';
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
};

/** Is an own, non-deleted, non-system message still inside the 15-minute edit/delete window? */
export const withinEditWindow = (createdAt: string): boolean => {
  const t = parseServerDate(createdAt).getTime();
  return Number.isFinite(t) && Date.now() - t < EDIT_WINDOW_MS;
};

/** Human file size ("84 KB", "2.1 MB"). */
export const formatFileSize = (bytes: number): string => {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
};
