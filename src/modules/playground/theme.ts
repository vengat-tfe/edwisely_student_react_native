// Module-local palette for the Playground flow — transcribed 1:1 from the prototype
// Student_Mobile_Playground.html (`T`, `ST`, `C`, `PGM_ED`, `PG_NB_ED`, `PGM_TIER_C`).
//
// Kept module-local per CONVENTIONS "Prototype-driven modules": the numbers here are the
// design's, not the app theme's, so this module will NOT auto-adapt to dark mode or another
// brand. It duplicates gocode's palette on purpose — a module may only import another module
// through its barrel, and a shared palette is not what a barrel is for.
import { StyleSheet, type TextStyle, type ViewStyle } from 'react-native';

/** Prototype `T` — surfaces, ink, lines. */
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

/** Prototype `ST` — status pairs. */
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

/** Prototype `C.orange` — the primary plum. Playground's whole accent. */
export const TONE: Tone = { solid: '#7E4A8E', soft: '#EFE6F2', ink: '#5A3066' };
/** Prototype `C.teal` — secondary plum. */
export const TONE2: Tone = { solid: '#9A6AA8', soft: '#F1E8F4', ink: '#6B3E78' };
export const PRIMARY = TONE.solid;

/** Prototype `PGM_ED` — the single-file editor's dark surface. */
export const ED = {
  bg: '#1E1B26',
  bar: '#26222F',
  gutBg: '#221E2B',
  gut: '#564F66',
  text: '#E8E3F2',
  line: '#2A2733',
} as const;

/** Prototype `PG_NB_ED` — the notebook cell surface (cooler than the editor's). */
export const NB_ED = {
  bg: '#1E2230',
  line: '#2A2F40',
  text: '#E4E7EF',
  gut: '#5A6175',
  gutBg: '#191D28',
} as const;

/** Prototype `PGM_TIER_C` — ML medal colours. */
export const TIER_C = {
  Gold: '#C2810C',
  Silver: '#7D8691',
  Bronze: '#A9663A',
} as const;

export type TierName = keyof typeof TIER_C;

/** Prototype home hero: `linear-gradient(135deg, #1E1B26 0%, C.orange.ink 70%, C.orange.solid 100%)`. */
export const HERO_GRADIENT = [ED.bg, TONE.ink, TONE.solid] as const;
export const HERO_LOCATIONS = [0, 0.7, 1] as const;

/** Embedded families (registered via expo-font / `@core/theme` FONT_MAP). */
export const FONTS = {
  sans: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemibold: 'Inter_600SemiBold',
  sansBold: 'Inter_700Bold',
  mono: 'JetBrainsMono_400Regular',
  monoMedium: 'JetBrainsMono_500Medium',
  monoBold: 'JetBrainsMono_700Bold',
  serif: 'InstrumentSerif_400Regular',
  serifItalic: 'InstrumentSerif_400Regular_Italic',
} as const;

/**
 * WCAG-luminance ink for text/icons ON a coloured fill (prototype `inkOn`).
 * Verbatim port — the 0.30 threshold is the prototype's, not the usual 0.179.
 */
export const inkOn = (hex: string): string => {
  const h = hex.replace('#', '');
  const toLin = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const r = toLin(parseInt(h.slice(0, 2), 16) / 255);
  const g = toLin(parseInt(h.slice(2, 4), 16) / 255);
  const b = toLin(parseInt(h.slice(4, 6), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#1A1A17' : '#FFFFFF';
};

/** Prototype `card()`: surface + 1px line + radius 14 + padding 14px 15px. */
export const card: ViewStyle = {
  backgroundColor: T.surface,
  borderWidth: 1,
  borderColor: T.line,
  borderRadius: 14,
  paddingTop: 14,
  paddingRight: 15,
  paddingBottom: 14,
  paddingLeft: 15,
};

/** Prototype `pgmMono` — the monospace output block. */
export const monoBlock: TextStyle = {
  fontFamily: FONTS.mono,
  fontSize: 12,
  color: T.ink,
  backgroundColor: T.surfaceAlt,
  borderRadius: 9,
  paddingTop: 9,
  paddingRight: 11,
  paddingBottom: 9,
  paddingLeft: 11,
};

/** Shared leaf styles used across the module's screens. */
export const base = StyleSheet.create({
  /** Prototype `pgmGhost()` — the secondary 44px pill button. */
  ghost: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  ghostText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
  /** Prototype `primaryBtn()` at the sheet-footer size (height 44, fontSize 14). */
  primary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: 9,
    backgroundColor: TONE.solid,
  },
  primaryText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: inkOn(TONE.solid) },
  /** Prototype segment track: `background:T.surfaceAlt, padding:3, borderRadius:10`. */
  segTrack: {
    flexDirection: 'row',
    gap: 3,
    backgroundColor: T.surfaceAlt,
    padding: 3,
    borderRadius: 10,
  },
  /** Prototype `pgmSeg(on)` — the tab itself. */
  seg: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 7,
  },
  segOn: { backgroundColor: T.surface },
  segText: { fontFamily: FONTS.sansMedium, fontSize: 12.5, color: T.muted },
  segTextOn: { fontFamily: FONTS.sansBold, color: T.ink },
  /** Prototype `Eyebrow` — 10.5px uppercase mono, letterSpacing .5. */
  eyebrow: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});
