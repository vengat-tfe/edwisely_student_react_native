// Module-local palette for Practice Tests / "Quizzes & tests" (1:1 with the
// Student_Mobile_Quizzes&tests prototype). Primary tone is the prototype's
// C.orange (plum); subject cards alternate plum/light-plum like the prototype's
// COURSE_TONES. Kept local per CONVENTIONS ("Prototype-driven modules").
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

/** Prototype `C.orange` — the module's primary accent (plum). */
export const TONE: Tone = { solid: '#7E4A8E', soft: '#EFE6F2', ink: '#5A3066' };
/** Prototype `C.teal` — the alternating secondary plum. */
export const TONE2: Tone = { solid: '#9A6AA8', soft: '#F1E8F4', ink: '#6B3E78' };
/** Subject cards cycle through these like the prototype's COURSE_TONES. */
export const COURSE_TONES: Tone[] = [TONE, TONE2];

export const FONTS = {
  sans: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemibold: 'Inter_600SemiBold',
  sansBold: 'Inter_700Bold',
  // The app only embeds up to the 700 weight (see @core/theme/fonts). An 800 family name
  // isn't registered and would silently fall back to a NON-bold system font, so the
  // "extra bold" aliases resolve to the heaviest weight that actually exists — 700.
  sansExtraBold: 'Inter_700Bold',
  mono: 'JetBrainsMono_400Regular',
  monoBold: 'JetBrainsMono_700Bold',
  monoExtraBold: 'JetBrainsMono_700Bold',
  serif: 'InstrumentSerif_400Regular',
} as const;

/** WCAG-luminance foreground color for text/icons on a colored fill. */
export const inkOn = (hex: string): string => {
  const h = hex.replace('#', '');
  const toLin = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const r = toLin(parseInt(h.slice(0, 2), 16) / 255);
  const g = toLin(parseInt(h.slice(2, 4), 16) / 255);
  const b = toLin(parseInt(h.slice(4, 6), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#1A1A17' : '#FFFFFF';
};

/** Difficulty chip tones (prototype DIFF_META), keyed by the API's difficulty_label. */
export const DIFF_META: Record<'Easy' | 'Medium' | 'Hard', { label: string; tone: Tone }> = {
  Easy: { label: 'Easy', tone: { solid: ST.success, soft: ST.successSoft, ink: '#137A50' } },
  Medium: { label: 'Medium', tone: TONE },
  Hard: { label: 'Hard', tone: { solid: ST.danger, soft: ST.dangerSoft, ink: '#A52A1D' } },
};

/** Bloom's level tones + hints (prototype BLOOM_META), keyed by the API's blooms_name. */
export const BLOOM_META: Record<string, { tone: Tone; hint: string }> = {
  Remember: {
    tone: { solid: '#5B8DEF', soft: '#E7EFFD', ink: '#2F5BB0' },
    hint: 'Recall facts & definitions',
  },
  Understand: {
    tone: { solid: '#1A9462', soft: '#E0F2EA', ink: '#137A50' },
    hint: 'Explain ideas or concepts',
  },
  Apply: { tone: TONE, hint: 'Use methods in new situations' },
  Analyze: {
    tone: { solid: '#C2810C', soft: '#FBF0DC', ink: '#8A5C08' },
    hint: 'Draw connections, break down',
  },
  Evaluate: {
    tone: { solid: '#D83A2A', soft: '#FBE7E2', ink: '#A52A1D' },
    hint: 'Justify a decision or judgement',
  },
  Create: { tone: TONE2, hint: 'Produce new or original work' },
};

/** seconds → "m:ss" (prototype fmtClock). */
export const fmtClock = (secs: number): string => {
  const s = Math.max(0, Math.round(secs));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** seconds → elapsed stopwatch: "m:ss" under an hour, "h:mm:ss" over. */
export const fmtElapsed = (secs: number): string => {
  const s = Math.max(0, Math.floor(secs));
  const pad = (n: number): string => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
};

/** seconds → "4m 12s" / "3.5s" (prototype fmtT — results time stats). */
export const fmtT = (secs: number): string =>
  secs >= 60 ? `${Math.floor(secs / 60)}m ${Math.round(secs % 60)}s` : `${secs.toFixed(1)}s`;

/** Prototype gradeColor — score → status color. */
export const gradeColor = (v: number): string =>
  v >= 80 ? ST.success : v >= 60 ? ST.warning : ST.danger;
