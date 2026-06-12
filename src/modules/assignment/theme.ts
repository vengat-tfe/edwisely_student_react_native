// Module-local palette for the Assignment flow — transcribed 1:1 from the
// prototype's CSS :root. Plum monochrome. Kept local per CONVENTIONS (a pixel-exact
// module does not auto-adapt to dark mode / other brands).
export const T = {
  bg: '#FAF8F4',
  surface: '#FFFFFF',
  surfaceAlt: '#F4F1EB',
  ink: '#161614',
  muted: '#6A6A65',
  mutedSoft: '#8C8C84',
  line: '#E7E3DB',
  lineSoft: '#F0ECE4',
} as const;

// Brand plum + status tokens (prototype --primary / --success / --danger / --warning).
export const P = {
  primary: '#9A6AA8',
  primarySoft: '#F1E8F4',
  primaryInk: '#6B3E78',
  lav: '#B38FC4',
} as const;

export const ST = {
  success: '#1A9462',
  successSoft: '#E0F2EA',
  successInk: '#0F6E56',
  danger: '#D83A2A',
  dangerSoft: '#FBE7E2',
  warning: '#C2810C',
  warningSoft: '#FBF0DC',
  warningInk: '#854F0B',
} as const;

// Gradient stops (prototype .grad-head = 135deg #6B3E78 0% → #9A6AA8 55% → #B38FC4 100%;
// .hero card = 135deg #9A6AA8 → #6B3E78).
export const GRAD_HEAD = ['#6B3E78', '#9A6AA8', '#B38FC4'] as const;
export const GRAD_HERO = ['#9A6AA8', '#6B3E78'] as const;

export const FONTS = {
  sans: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemibold: 'Inter_600SemiBold',
  sansBold: 'Inter_700Bold',
  mono: 'JetBrainsMono_400Regular',
  monoMedium: 'JetBrainsMono_500Medium',
  monoSemibold: 'JetBrainsMono_600SemiBold',
  monoBold: 'JetBrainsMono_700Bold',
  serif: 'InstrumentSerif_400Regular',
} as const;

// Score percent → semantic color (prototype scoreColor: ≥80 success / ≥60 warning / else danger).
export const scoreColor = (pct: number): string =>
  pct >= 80 ? ST.success : pct >= 60 ? ST.warning : ST.danger;

// Integrity-event severity → color (prototype sevColor).
export const sevColor = (sev: 'danger' | 'warn' | 'info'): string =>
  sev === 'danger' ? ST.danger : sev === 'warn' ? ST.warning : ST.success;

// Faux-bold for Instrument Serif (ships only a 400 cut; iOS can't synthesize bold) —
// thicken strokes with a same-color text shadow, matching how the browser renders the
// prototype's font-weight:700 serif. Pass the text's own color.
export const serifBold = (color: string) =>
  ({
    textShadowColor: color,
    textShadowOffset: { width: 0.5, height: 0 },
    textShadowRadius: 0.7,
  }) as const;
