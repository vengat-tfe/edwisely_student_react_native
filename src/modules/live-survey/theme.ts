// Module-local palette for the Live Survey flow. Structure is 1:1 with the
// prototype's :root, but the primary/accent tones use the APPLICATION's violet
// palette (same plum as @modules/dashboard + @modules/around) so the survey aligns
// with the rest of the app rather than the prototype's coral. Kept local per
// CONVENTIONS — a pixel-exact module won't auto-adapt to dark mode / other brands.
// ORANGE = app primary (plum), TEAL = app accent (lighter plum); the survey's
// `tone` is ORANGE throughout.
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

// App-registered font families (see @core/theme/FONT_MAP). RN does NOT map
// `fontWeight` to a file, and Android does not inherit a default family for
// <Text>/<TextInput> — so EVERY text node in this module sets `fontFamily`
// explicitly from this map (there is no bare/unset text anywhere).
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

// Readable text/icon colour for content on a solid `hex` background (keeps light
// accents legible) — 1:1 with the prototype's inkOn().
export const inkOn = (hex: string): string => {
  const h = hex.replace('#', '');
  const toLin = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const r = toLin(parseInt(h.slice(0, 2), 16) / 255);
  const g = toLin(parseInt(h.slice(2, 4), 16) / 255);
  const b = toLin(parseInt(h.slice(4, 6), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#1A1A17' : '#FFFFFF';
};
