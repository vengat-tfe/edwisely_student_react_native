// Module-local palette for the Profile flow (1:1 with the prototype). Kept local
// per CONVENTIONS (prototype-driven module). ORANGE = the prototype's C.orange
// (primary plum), TEAL = C.teal (secondary plum). Names mirror the prototype.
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

// Hero gradient stops (prototype: linear-gradient(135deg, C.orange.solid, C.orange.ink)).
export const HERO_GRADIENT = [ORANGE.solid, ORANGE.ink] as const;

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

export const FONTS = {
  sans: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemibold: 'Inter_600SemiBold',
  sansBold: 'Inter_700Bold',
  mono: 'JetBrainsMono_400Regular',
  monoBold: 'JetBrainsMono_700Bold',
  serif: 'InstrumentSerif_400Regular',
} as const;

export const inkOn = (hex: string): string => {
  const h = hex.replace('#', '');
  const toLin = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const r = toLin(parseInt(h.slice(0, 2), 16) / 255);
  const g = toLin(parseInt(h.slice(2, 4), 16) / 255);
  const b = toLin(parseInt(h.slice(4, 6), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#1A1A17' : '#FFFFFF';
};

// Skill level → bar fill %, and level → semantic color (parity with prototype).
export const SKILL_LEVEL: Record<string, number> = {
  Advanced: 100,
  Intermediate: 62,
  Beginner: 35,
};
export const lvlColor = (lv: string): string =>
  lv === 'Advanced' ? ST.success : lv === 'Intermediate' ? '#7E4A8E' : T.muted;

export const inr = (n: number): string => '₹' + n.toLocaleString('en-IN');

// Faux-bold for Instrument Serif headings: the family has no bold cut, so we thicken
// the strokes with a same-color text shadow (how the HTML/browser renders weight 700).
// Pass the text's own color. Tuned for ~16–20px headings.
export const serifBold = (color: string) =>
  ({
    textShadowColor: color,
    textShadowOffset: { width: 0.5, height: 0 },
    textShadowRadius: 0.7,
  }) as const;
