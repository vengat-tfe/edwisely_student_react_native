// Module-local palette for the Live Interactive Teaching flow (1:1 with the
// prototype's tokens). Kept local per CONVENTIONS — a pixel-exact prototype
// module does not auto-adapt to dark mode / other brands.
// ORANGE = the prototype's C.orange (primary plum, used by the live SURVEY),
// TEAL   = the prototype's C.teal (secondary plum, used by the graded LESSON).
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

export const ORANGE = { solid: '#7E4A8E', soft: '#EFE6F2', ink: '#5A3066' } as const;
export const TEAL = { solid: '#9A6AA8', soft: '#F1E8F4', ink: '#6B3E78' } as const;
export const PRIMARY = ORANGE.solid;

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

export type ToneKey = 'orange' | 'teal';
export const toneOf = (k: ToneKey): Tone => (k === 'teal' ? TEAL : ORANGE);

// Registered font weight files. Every <Text> sets an explicit family from this
// map (never a bare fontWeight) so Android picks the correct embedded weight
// instead of falling back to the system default.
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

/** Readable ink (#1A1A17 or #fff) for text/icons on a coloured fill. */
export const inkOn = (hex: string): string => {
  const h = hex.replace('#', '');
  const toLin = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const r = toLin(parseInt(h.slice(0, 2), 16) / 255);
  const g = toLin(parseInt(h.slice(2, 4), 16) / 255);
  const b = toLin(parseInt(h.slice(4, 6), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#1A1A17' : '#FFFFFF';
};

/** Accuracy → status colour (results analysis bars). */
export const accColor = (p: number): string =>
  p >= 75 ? ST.success : p >= 50 ? ST.warning : ST.danger;
