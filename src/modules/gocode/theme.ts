// Module-local palette for the GoCode flow (1:1 with the prototype
// Student-GoCode-Flow_FirstTimeFlow.html). Plum monochrome — kept local per
// CONVENTIONS "Prototype-driven modules" (won't auto-adapt to dark mode / brands).
// C.orange = primary plum (TONE), C.teal = secondary (TONE2).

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

/** Primary plum ("C.orange" in the prototype). */
export const TONE: Tone = { solid: '#7E4A8E', soft: '#EFE6F2', ink: '#5A3066' };
/** Secondary plum/teal ("C.teal"). */
export const TONE2: Tone = { solid: '#9A6AA8', soft: '#F1E8F4', ink: '#6B3E78' };
export const PRIMARY = TONE.solid;

/** Dark code-editor surface (the prototype's DarkCode). */
export const EDITOR = {
  bg: '#1E1B26',
  chrome: '#26222F',
  gutter: '#221E2B',
  border: '#2A2733',
  text: '#E8E3F2',
  lineNo: '#564F66',
  label: '#8C86A0',
  dot1: '#E05A4E',
  dot2: '#E0A93E',
  dot3: '#4EB36B',
} as const;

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

/** Hero gradient stops: tone.ink → tone.solid → secondary.solid. */
export const HERO_GRADIENT = [TONE.ink, TONE.solid, TONE2.solid] as const;

/** WCAG-luminance foreground (ink) color for text/icons ON a colored fill. */
export const inkOn = (hex: string): string => {
  const h = hex.replace('#', '');
  const toLin = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const r = toLin(parseInt(h.slice(0, 2), 16) / 255);
  const g = toLin(parseInt(h.slice(2, 4), 16) / 255);
  const b = toLin(parseInt(h.slice(4, 6), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#1A1A17' : '#FFFFFF';
};

/** Difficulty label → status color pair (prototype diffMeta). */
export const diffMeta = (d: string): { fg: string; bg: string } => {
  if (d === 'Easy') return { fg: ST.success, bg: ST.successSoft };
  if (d === 'Hard') return { fg: ST.danger, bg: ST.dangerSoft };
  return { fg: ST.warning, bg: ST.warningSoft };
};

export const gradeColor = (v: number): string =>
  v >= 80 ? ST.success : v >= 60 ? ST.warning : ST.danger;

/** Track progress → status pill: all solved = Solved, some = In progress, none = To do. */
export const trackStatusMeta = (
  solved: number,
  total: number,
): { label: string; fg: string; bg: string } => {
  if (total > 0 && solved >= total) return { label: 'Solved', fg: ST.success, bg: ST.successSoft };
  if (solved > 0) return { label: 'In progress', fg: ST.warning, bg: ST.warningSoft };
  return { label: 'To do', fg: T.muted, bg: T.surfaceAlt };
};
