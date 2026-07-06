// Module-local palette for the Catch-up tracks flow (1:1 with the SASTRA.ai
// case-study prototype). Plum monochrome — kept local per CONVENTIONS
// "Prototype-driven modules" (won't auto-adapt to dark mode / brands).
// C.orange = primary plum, C.teal = secondary.
import type { IconName } from './Icons';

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
} as const;

export interface Tone {
  solid: string;
  soft: string;
  ink: string;
}

/** Plum tone pair from the prototype (C.orange / C.teal). */
export const C: { orange: Tone; teal: Tone } = {
  orange: { solid: '#7E4A8E', soft: '#EFE6F2', ink: '#5A3066' },
  teal: { solid: '#9A6AA8', soft: '#F1E8F4', ink: '#6B3E78' },
};
export const TONE = C.orange;
export const TONE2 = C.teal;
export const PRIMARY = C.orange.solid;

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
  serifItalic: 'InstrumentSerif_400Regular_Italic',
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

export const gradeColor = (v: number): string =>
  v >= 80 ? ST.success : v >= 60 ? ST.warning : ST.danger;

// ── Insight kind meta (prototype INSIGHT_KIND) ──────────────────────
export interface KindMeta {
  label: string;
  color: string;
  soft: string;
  icon: IconName;
}
export const INSIGHT_KIND: Record<string, KindMeta> = {
  urgent: { label: 'Urgent', color: ST.danger, soft: `${ST.danger}14`, icon: 'flame' },
  attention: { label: 'Needs attention', color: ST.warning, soft: ST.warningSoft, icon: 'flag' },
  opportunity: { label: 'Opportunity', color: C.teal.solid, soft: C.teal.soft, icon: 'sparkles' },
  good: { label: 'Going well', color: ST.success, soft: ST.successSoft, icon: 'check' },
};

// ── Track step kind meta (prototype TRACK_STEP_KINDS) ───────────────
export interface StepKindMeta {
  label: string;
  icon: IconName;
  tone: Tone;
}
export const TRACK_STEP_KINDS: Record<string, StepKindMeta> = {
  read: { label: 'Read', icon: 'book', tone: C.teal },
  watch: { label: 'Watch', icon: 'play', tone: C.orange },
  practice: { label: 'Practice', icon: 'edit', tone: C.orange },
  checkpoint: { label: 'Checkpoint', icon: 'flag', tone: C.teal },
};
