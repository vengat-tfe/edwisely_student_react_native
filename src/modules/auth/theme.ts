// Module-local palette taken 1:1 from the Student login prototype
// (Student_Mobile_Login_Flow.html). Pixel-exact values — deliberately NOT mapped
// to app theme tokens (see CONVENTIONS "Prototype-driven modules"). The plum
// primary IS also promoted to the global theme, but this module keeps the full
// supporting palette local.

/** Neutral plum-tinted surface palette ("T" in the prototype). */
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

/** Status colors ("ST"). */
export const ST = {
  success: '#1A9462',
  successSoft: '#E0F2EA',
  danger: '#D83A2A',
  dangerSoft: '#FBE7E2',
  warning: '#C2810C',
  warningSoft: '#FBF0DC',
} as const;

/** Brand plum tones ("C.orange" in the prototype = primary). */
export const TONE = {
  solid: '#7E4A8E',
  soft: '#EFE6F2',
  ink: '#5A3066',
} as const;

/** Secondary plum (used in the hero gradient). */
export const TONE2 = {
  solid: '#9A6AA8',
  soft: '#F1E8F4',
  ink: '#6B3E78',
} as const;

/** Embedded font families (registered via expo-font / FONT_MAP). */
export const FONTS = {
  sans: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemibold: 'Inter_600SemiBold',
  sansBold: 'Inter_700Bold',
  mono: 'JetBrainsMono_400Regular',
  monoBold: 'JetBrainsMono_700Bold',
  serif: 'InstrumentSerif_400Regular',
} as const;

/** Hero gradient stops: tone.ink → tone.solid → secondary.solid. */
export const HERO_GRADIENT = [TONE.ink, TONE.solid, TONE2.solid] as const;

/**
 * Foreground (ink) color for text/icons placed ON a colored fill — mirrors the
 * prototype's WCAG-luminance `inkOn()` helper.
 */
export const inkOn = (hex: string): string => {
  const h = hex.replace('#', '');
  const toLin = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const r = toLin(parseInt(h.slice(0, 2), 16) / 255);
  const g = toLin(parseInt(h.slice(2, 4), 16) / 255);
  const b = toLin(parseInt(h.slice(4, 6), 16) / 255);
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return L > 0.3 ? '#1A1A17' : '#FFFFFF';
};
