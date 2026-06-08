// Module-local plum palette for the dashboard hero (1:1 with the prototype's
// Launcher). Same design family as the login module; kept local per CONVENTIONS.
export const T = {
  bg: '#FAF8F4',
  surface: '#FFFFFF',
  surfaceAlt: '#F4F1EB',
  ink: '#161614',
  muted: '#6A6A65',
  mutedSoft: '#8C8C84',
  line: '#E7E3DB',
} as const;

export const TONE = { solid: '#7E4A8E', ink: '#5A3066' } as const;
export const TONE2 = { solid: '#9A6AA8' } as const;

/** Hero gradient stops: tone.ink → tone.solid → secondary.solid. */
export const HERO_GRADIENT = [TONE.ink, TONE.solid, TONE2.solid] as const;

export const FONTS = {
  sans: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemibold: 'Inter_600SemiBold',
  sansBold: 'Inter_700Bold',
  mono: 'JetBrainsMono_400Regular',
  monoBold: 'JetBrainsMono_700Bold',
  serif: 'InstrumentSerif_400Regular',
} as const;
