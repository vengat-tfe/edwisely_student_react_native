// Module-local design tokens — transcribed 1:1 from the prototype's CSS `:root`
// (Student_Mobile_Video_Answering&Results.html). This module is pixel-exact to the
// prototype, so it deliberately does NOT use the app-wide `useTheme()` tokens.
// Trade-off (accepted per CONVENTIONS.md → prototype-driven modules): it won't
// auto-adapt to dark mode / other brands.

/** Prototype `:root` colors, verbatim. */
export const C = {
  bg: '#FAF8F4',
  surface: '#FFFFFF',
  surfaceAlt: '#F4F1EB',
  ink: '#161614',
  muted: '#6A6A65',
  mutedSoft: '#8C8C84',
  line: '#E7E3DB',
  lineSoft: '#F0ECE4',
  primary: '#7E4A8E',
  primarySoft: '#EFE6F2',
  primaryInk: '#5A3066',
  lav: '#B38FC4',
  success: '#1A9462',
  successSoft: '#E0F2EA',
  danger: '#D83A2A',
  dangerSoft: '#FBE7E2',
  warning: '#C2810C',
  warningSoft: '#FBF0DC',
  blue: '#2F6DB0',
  blueSoft: '#E8EFF7',
} as const;

/**
 * Font families → the embedded `.ttf` FILE per weight (RN uses the file name, not a
 * numeric `fontWeight`). Mono has no 600/800 file, so those CSS weights map to 700
 * (the heaviest mono available); serif has only 400 + 400 italic.
 */
export const F = {
  sans400: 'Inter_400Regular',
  sans500: 'Inter_500Medium',
  sans600: 'Inter_600SemiBold',
  sans700: 'Inter_700Bold',
  mono400: 'JetBrainsMono_400Regular',
  mono500: 'JetBrainsMono_500Medium',
  mono700: 'JetBrainsMono_700Bold',
  serif: 'InstrumentSerif_400Regular',
  serifItalic: 'InstrumentSerif_400Regular_Italic',
} as const;

/** Unitless CSS `line-height` → absolute px (RN needs px). */
export const lh = (fontSize: number, ratio: number): number => Math.round(fontSize * ratio);

/**
 * Precomputed rgba tints the prototype writes inline (brand color at an alpha). RN
 * has no `color-mix`; these are the literal rgba() values from the CSS.
 */
export const A = {
  warning10: 'rgba(194,129,12,0.10)', // --warning at 10%
  warning32: 'rgba(194,129,12,0.32)', // --warning at 32%
  success40: 'rgba(26,148,98,0.4)', // --success at 40%
  danger45: 'rgba(216,58,42,0.45)', // --danger at 45%
  danger35: 'rgba(216,58,42,0.35)', // --danger at 35%
  danger85: 'rgba(216,58,42,0.85)', // rec badge bg
  primary18: 'rgba(126,74,142,.18)', // radar fill
} as const;
