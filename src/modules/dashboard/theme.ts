// Module-local plum palette for the dashboard hero (1:1 with the prototype's
// Launcher + new Home). Same design family as the login module; kept local per
// CONVENTIONS. Token values transcribed exactly from the prototype's `T`/`ST`/`C`.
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

// Status colours (prototype `ST`).
export const ST = {
  success: '#1A9462',
  successSoft: '#E0F2EA',
  danger: '#D83A2A',
  dangerSoft: '#FBE7E2',
  warning: '#C2810C',
  warningSoft: '#FBF0DC',
} as const;

// Accent tones (prototype `C`) — both plum; "orange"/"teal" are the prototype's
// (misleading) key names, kept for a 1:1 trace back to its source.
export type Tone = { solid: string; soft: string; ink: string };
export const C = {
  orange: { solid: '#7E4A8E', soft: '#EFE6F2', ink: '#5A3066' },
  teal: { solid: '#9A6AA8', soft: '#F1E8F4', ink: '#6B3E78' },
} satisfies Record<string, Tone>;
export const PRIMARY = C.orange.solid;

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
  monoMedium: 'JetBrainsMono_500Medium',
  // prototype mono weights 600/700/800 → 700 (only 400/500/700 ttf are bundled)
  monoBold: 'JetBrainsMono_700Bold',
  serif: 'InstrumentSerif_400Regular',
  serifItalic: 'InstrumentSerif_400Regular_Italic',
} as const;

// Text colour that reads on a given background (prototype `inkOn`).
export const inkOn = (hex: string): string => {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const lin = (c: number): number =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return L > 0.3 ? '#1A1A17' : '#fff';
};
