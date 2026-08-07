// Module-local palette for the Course flow — transcribed 1:1 from the prototype's
// design-system consts (T/ST/C/FONTS). Plum monochrome. ORANGE = prototype C.orange
// (primary plum), TEAL = C.teal (secondary). Kept local per CONVENTIONS.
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

export const ORANGE: Tone = { solid: '#7E4A8E', soft: '#EFE6F2', ink: '#5A3066' };
export const TEAL: Tone = { solid: '#9A6AA8', soft: '#F1E8F4', ink: '#6B3E78' };
export const PRIMARY = ORANGE.solid;
// Courses are tinted alternately by index (prototype COURSE_TONES).
export const COURSE_TONES: Tone[] = [ORANGE, TEAL];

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

// Relative luminance → readable ink color over a solid (prototype inkOn).
export const inkOn = (hex: string): string => {
  const h = hex.replace('#', '');
  const lin = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const r = lin(parseInt(h.slice(0, 2), 16) / 255);
  const g = lin(parseInt(h.slice(2, 4), 16) / 255);
  const b = lin(parseInt(h.slice(4, 6), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#1A1A17' : '#FFFFFF';
};

// Score/percent → semantic color (prototype gradeColor).
export const gradeColor = (pct: number): string =>
  pct >= 75 ? ST.success : pct >= 50 ? ORANGE.solid : ST.danger;

// Percent → display string with ONE decimal, matching web's floating-point precision
// (e.g. 73.3, not a rounded 73) — but a whole number stays whole (100, not 100.0).
export const fmtPct = (pct: number): string =>
  Number.isInteger(pct) ? String(pct) : pct.toFixed(1);

// Faux-bold for Instrument Serif headings: the family ships only a 400 weight, and
// iOS can't synthesize bold for a custom font — so we thicken the strokes with a
// same-color text shadow (how the browser renders the prototype's font-weight:700).
// Pass the text's own color.
export const serifBold = (color: string) =>
  ({
    textShadowColor: color,
    textShadowOffset: { width: 0.5, height: 0 },
    textShadowRadius: 0.7,
  }) as const;
