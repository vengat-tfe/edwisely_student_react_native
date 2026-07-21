// Module-local palette for the Curiosity Assessment flow — transcribed 1:1 from
// the prototype's :root (plum monochrome). Kept local per CONVENTIONS.md →
// "Prototype-driven modules" (a pixel-exact module trades dark-mode/brand
// adaptivity for exact fidelity). Same shape as src/modules/subjective/theme.ts.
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

/** "CP" in the prototype — plum primary. */
export const PRIMARY = { solid: '#7E4A8E', soft: '#EFE6F2', ink: '#5A3066' } as const;
/** "CT" in the prototype — light plum / teal accent (hero gradient end, secondary tint). */
export const TEAL = { solid: '#9A6AA8', soft: '#F1E8F4', ink: '#6B3E78' } as const;

export const ST = {
  success: '#1A9462',
  successSoft: '#E0F2EA',
  danger: '#D83A2A',
  dangerSoft: '#FBE7E2',
  warning: '#C2810C',
  warningSoft: '#FBF0DC',
} as const;

export const HERO_GRADIENT = [PRIMARY.ink, PRIMARY.solid, TEAL.solid] as const;

export const FONTS = {
  sans: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemibold: 'Inter_600SemiBold',
  sansBold: 'Inter_700Bold',
  mono: 'JetBrainsMono_400Regular',
  monoBold: 'JetBrainsMono_700Bold',
  serif: 'InstrumentSerif_400Regular',
  serifItalic: 'InstrumentSerif_400Regular_Italic',
} as const;

export const BLOOM_LABEL: Record<number, string> = {
  1: 'Remember',
  2: 'Understand',
  3: 'Apply',
  4: 'Analyze',
  5: 'Evaluate',
  6: 'Create',
};

/** WCAG relative-luminance pick of ink/white text for a given background hex. */
export const inkOn = (hex: string): string => {
  const h = hex.replace('#', '');
  const toLin = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const r = toLin(parseInt(h.slice(0, 2), 16) / 255);
  const g = toLin(parseInt(h.slice(2, 4), 16) / 255);
  const b = toLin(parseInt(h.slice(4, 6), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#1A1A17' : '#FFFFFF';
};

/** Score (0-10) → status tone, matching the prototype's `sMeta`. */
export const scoreTone = (v: number): { fg: string; bg: string } =>
  v >= 7
    ? { fg: ST.success, bg: ST.successSoft }
    : v >= 5
      ? { fg: ST.warning, bg: ST.warningSoft }
      : { fg: ST.danger, bg: ST.dangerSoft };
