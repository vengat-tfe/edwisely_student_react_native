// Module-local palette for the Grievances flow — 1:1 with the STUDENT palette (the
// second `:root` block) of Student_Mobile_Grievances.html. Kept local per CONVENTIONS
// "Prototype-driven modules" (won't auto-adapt to dark mode / brands).
// `color-mix()` values are precomputed (RN has no color-mix) via `npm run proto:extract`.

export const T = {
  bg: '#FAF8F4',
  surface: '#FFFFFF',
  surfaceAlt: '#F4F1EB',
  ink: '#161614',
  ink2: '#33332E',
  muted: '#6A6A65',
  mutedSoft: '#8C8C84',
  line: '#E7E3DB',
  lineSoft: '#F0ECE4',
  chip: '#F2EFE8',
} as const;

export const C = {
  primary: '#E8703A',
  primaryInk: '#B4491F',
  primarySoft: '#FCEBE2',
  accent: '#0E8090',
  accentInk: '#0A5C68',
  accentSoft: '#DCEFF1',
  /** color-mix(in oklch, accent 14%, transparent) — header icon chip. */
  accent14: 'rgba(14,128,144,0.14)',
  /** color-mix(in oklch, accent 5%, surface) — resolved/confirm card fill. */
  accent05: '#F3F9F9',
  /** color-mix(in oklch, accent 45%, line) — a card that needs the student's attention. */
  accent45: '#85B6B9',
  success: '#1A9462',
  successSoft: '#E0F2EA',
  /** color-mix(in oklch, success 40%, transparent) — success flash border. */
  success40: 'rgba(26,148,98,0.4)',
  warning: '#C2810C',
  warningSoft: '#FBF0DC',
  /** color-mix(in oklch, warning 5%, surface) — "required" config row fill. */
  warning05: '#FCF9F3',
  danger: '#D83A2A',
  dangerSoft: '#FBE7E2',
  info: '#0A5C68',
  infoSoft: '#DCEFF1',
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
} as const;
