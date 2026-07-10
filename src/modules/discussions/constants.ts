// Non-branded, module-local mappings shared by the Discussions screens/components:
// channel-kind → icon/tone/i18n keys, the reaction set, and small display helpers.
// (The icon is a component, so this can't live in the data service.)
import { Icon, type IconProps } from './Icons';
import { ORANGE, TEAL, type Tone } from './theme';
import { SELF_INITIALS } from './services/discussionsApi';
import type { ChannelKind, PostRole } from './types';

type IconCmp = (p: IconProps) => JSX.Element;

/** Reaction emojis offered in the action sheet (matches the attached reference row). */
export const REACTIONS = ['👍', '❤️', '🙏', '🎉', '😂', '💯'] as const;

export interface KindMeta {
  icon: IconCmp;
  tone: Tone;
  /** i18n key for the short label ("Course"). */
  labelKey: 'discussions.kindCourse' | 'discussions.kindClub' | 'discussions.kindEvent';
  /** i18n key for the section header ("Course channels"). */
  groupKey: 'discussions.groupCourse' | 'discussions.groupClub' | 'discussions.groupEvent';
  /** i18n key for the drawer "about" blurb (interpolates {{name}}). */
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

/** i18n key for a role pill's text. */
export const roleLabelKey = (
  role: PostRole,
): 'discussions.roleFaculty' | 'discussions.roleYou' | 'discussions.roleStudent' =>
  role === 'faculty'
    ? 'discussions.roleFaculty'
    : role === 'self'
      ? 'discussions.roleYou'
      : 'discussions.roleStudent';

/** Role pill tone, or null for a plain student (no colored pill — prototype). */
export const roleTone = (role: PostRole): Tone | null =>
  role === 'faculty' ? TEAL : role === 'self' ? ORANGE : null;

/** Avatar text from a display name; the self marker "You" → the demo student's initials. */
export const initialsOf = (name: string): string =>
  name.trim() === 'You'
    ? SELF_INITIALS
    : name
        .split(/\s+/)
        .map((w) => w[0] ?? '')
        .join('')
        .slice(0, 2)
        .toUpperCase();
