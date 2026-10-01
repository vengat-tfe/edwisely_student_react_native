// Module-local palette for the Mentoring flow — 1:1 with
// Student_Mobile_Mentoring.html. Plum monochrome; kept local per CONVENTIONS
// "Prototype-driven modules" (won't auto-adapt to dark mode / brands). Same exact
// values as personality/catchup's theme.ts — this is the shared plum/lilac design
// system reused across prototype-driven modules. Mentoring's primary tone is PLUM
// (mentor card / header gradient), secondary is LILAC (group/history accents).
export const T = {
  bg: '#FAF8F4',
  surface: '#FFFFFF',
  surfaceAlt: '#F4F1EB',
  ink: '#161614',
  muted: '#6A6A65',
  mutedSoft: '#8C8C84',
  line: '#E7E3DB',
  lineSoft: '#F0ECE4',
  chip: '#F2EFE8',
} as const;

export const ST = {
  success: '#1A9462',
  successSoft: '#E0F2EA',
  danger: '#D83A2A',
  dangerSoft: '#FBE7E2',
  warning: '#C2810C',
  warningSoft: '#FBF0DC',
  info: '#7E4A8E',
  infoSoft: '#EFE6F2',
} as const;

export interface Tone {
  solid: string;
  soft: string;
  ink: string;
}

/** Plum tone pair from the prototype (C.plum / C.lilac). */
export const C: { plum: Tone; lilac: Tone } = {
  plum: { solid: '#7E4A8E', soft: '#EFE6F2', ink: '#5A3066' },
  lilac: { solid: '#9A6AA8', soft: '#F1E8F4', ink: '#6B3E78' },
};
export const PRIMARY = C.plum;
export const SECONDARY = C.lilac;

/** Embedded font families (registered via expo-font / FONT_MAP). */
export const FONTS = {
  sans: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemibold: 'Inter_600SemiBold',
  sansBold: 'Inter_700Bold',
  mono: 'JetBrainsMono_400Regular',
  monoMedium: 'JetBrainsMono_500Medium',
  monoBold: 'JetBrainsMono_700Bold',
  serif: 'InstrumentSerif_400Regular',
} as const;

/** WCAG-luminance foreground (ink) color for text/icons ON a colored fill. */
export const inkOn = (hex: string): string => {
  const h = hex.replace('#', '');
  const toLin = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const r = toLin(parseInt(h.slice(0, 2), 16) / 255);
  const g = toLin(parseInt(h.slice(2, 4), 16) / 255);
  const b = toLin(parseInt(h.slice(4, 6), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#1A1A17' : '#FFFFFF';
};

// ── Task status → tone (prototype taskTone()) ───────────────────────
export interface StatusMeta {
  bg: string;
  fg: string;
  label: string;
}
export const taskTone = (status: string): StatusMeta => {
  if (status === 'done') return { bg: ST.successSoft, fg: ST.success, label: 'Done' };
  if (status === 'submitted') return { bg: ST.infoSoft, fg: ST.info, label: 'In review' };
  if (status === 'changes')
    return { bg: ST.warningSoft, fg: ST.warning, label: 'Changes requested' };
  if (status === 'in-progress') return { bg: ST.infoSoft, fg: ST.info, label: 'In progress' };
  if (status === 'overdue') return { bg: ST.dangerSoft, fg: ST.danger, label: 'Overdue' };
  return { bg: T.chip, fg: T.muted, label: 'To start' };
};

// ── Task type → icon/tone (prototype TYPE_META) ─────────────────────
import type { IconName } from './Icons';

export interface TypeMeta {
  icon: IconName;
  tone: Tone;
}
export const TYPE_META: Record<string, TypeMeta> = {
  Career: { icon: 'sparkles', tone: C.lilac },
  Placement: { icon: 'briefcase', tone: C.plum },
  Academic: { icon: 'book', tone: C.lilac },
  Attendance: { icon: 'clock', tone: C.plum },
  Wellbeing: { icon: 'shield', tone: C.lilac },
};
export const typeMeta = (t: string): TypeMeta => TYPE_META[t] ?? { icon: 'flag', tone: C.plum };

// ── Resource/attachment kind → icon (prototype fileMeta()) ──────────
export const fileMeta = (kind: string): { icon: IconName; tone: Tone } => {
  if (kind === 'link') return { icon: 'link', tone: C.lilac };
  if (kind === 'doc') return { icon: 'fileText', tone: C.lilac };
  return { icon: 'fileText', tone: C.plum };
};

// ── Feed item kind → icon/tone (prototype FEED_META) ────────────────
export const FEED_META: Record<string, TypeMeta> = {
  nudge: { icon: 'bell', tone: C.plum },
  task: { icon: 'flag', tone: C.lilac },
  meeting: { icon: 'calendar', tone: C.plum },
  offer: { icon: 'star', tone: C.lilac },
  mentor: { icon: 'history', tone: C.lilac },
  // The kinds the backends actually log for a mentor (re)assignment and an
  // HOD/mentor directive — without these they fell back to the task icon.
  assignment: { icon: 'history', tone: C.lilac },
  directive: { icon: 'send', tone: C.plum },
  cancel: { icon: 'calX', tone: { solid: ST.danger, soft: ST.dangerSoft, ink: '#9B2D1F' } },
  return: { icon: 'refresh', tone: { solid: ST.warning, soft: ST.warningSoft, ink: '#8A5A08' } },
  reschedule: { icon: 'refresh', tone: C.plum },
  note: { icon: 'chat', tone: C.lilac },
  parent: { icon: 'shield', tone: C.plum },
  escalate: { icon: 'flag', tone: { solid: ST.danger, soft: ST.dangerSoft, ink: '#9B2D1F' } },
};
export const feedMeta = (kind: string): TypeMeta => FEED_META[kind] ?? FEED_META.task!;

// Human labels for the feed filter chips (web FeedItemRow FEED_LABEL parity).
const FEED_LABEL: Record<string, string> = {
  nudge: 'Nudge',
  task: 'Task',
  meeting: 'Meeting',
  reschedule: 'Reschedule',
  note: 'Note',
  parent: 'Parent contact',
  escalate: 'Escalated',
  assignment: 'Mentor',
  mentor: 'Mentor',
  directive: 'Directive',
  offer: 'Offer',
  cancel: 'Cancelled',
  return: 'Returned',
};
export const feedLabel = (kind: string): string =>
  FEED_LABEL[kind] ?? kind.charAt(0).toUpperCase() + kind.slice(1);
