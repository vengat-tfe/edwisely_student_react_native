// Module-local palette for the Logs & outcomes flow (1:1 with the SASTRA.ai
// case-study prototype). Plum monochrome — kept local per CONVENTIONS
// "Prototype-driven modules" (won't auto-adapt to dark mode / brands).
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
  // Teal accent for the OPPORTUNITY category chip (web parity).
  info: '#2A7F8C',
  infoSoft: '#E1F0F2',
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
/** Active filter chip fill (prototype PRIMARY = C.orange.solid). */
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

// ── Log status meta (prototype LOG_STATUS) ──────────────────────────
export interface StatusMeta {
  label: string;
  color: string;
  soft: string;
  icon: IconName;
}
export const LOG_STATUS: Record<string, StatusMeta> = {
  improved: { label: 'Improved', color: ST.success, soft: ST.successSoft, icon: 'arrowUp' },
  /** A completed practice test / action (web shows COMPLETED in green). */
  completed: { label: 'Completed', color: ST.success, soft: ST.successSoft, icon: 'check' },
  in_progress: { label: 'In progress', color: C.orange.solid, soft: C.orange.soft, icon: 'clock' },
  'no-change': { label: 'No change', color: T.muted, soft: T.surfaceAlt, icon: 'minus' },
  pending: { label: 'Pending', color: T.muted, soft: T.surfaceAlt, icon: 'flag' },
  declined: { label: 'Declined', color: ST.danger, soft: `${ST.danger}14`, icon: 'arrowDown' },
  /** Insight raised but never acted on (web shows NOT ACTED). Web's label ink samples as
   *  ~#6A6A62, i.e. T.muted rather than the lighter mutedSoft. */
  not_acted: { label: 'Not acted', color: T.muted, soft: T.surfaceAlt, icon: 'clock' },
  /** Insight the student explicitly dismissed (web shows DISMISSED). */
  dismissed: { label: 'Dismissed', color: T.mutedSoft, soft: T.surfaceAlt, icon: 'x' },
};
