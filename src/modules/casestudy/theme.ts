// Module-local palette for the Case Study lab (1:1 with the prototype). Its
// primary "tone" is the secondary plum (the prototype's C.teal); the student's
// own chat bubbles use the primary plum (C.orange). Kept local per CONVENTIONS.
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

/** Case-study tone (prototype `C.teal`) — the module's primary accent. */
export const TONE = { solid: '#9A6AA8', soft: '#F1E8F4', ink: '#6B3E78' } as const;
/** Primary plum (prototype `C.orange`) — used for the student's own messages. */
export const ORANGE = { solid: '#7E4A8E', soft: '#EFE6F2', ink: '#5A3066' } as const;

export const FONTS = {
  sans: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemibold: 'Inter_600SemiBold',
  sansBold: 'Inter_700Bold',
  mono: 'JetBrainsMono_400Regular',
  monoBold: 'JetBrainsMono_700Bold',
  serif: 'InstrumentSerif_400Regular',
} as const;

export interface Tone {
  solid: string;
  soft: string;
  ink: string;
}

/** WCAG-luminance foreground color for text/icons on a colored fill. */
export const inkOn = (hex: string): string => {
  const h = hex.replace('#', '');
  const toLin = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const r = toLin(parseInt(h.slice(0, 2), 16) / 255);
  const g = toLin(parseInt(h.slice(2, 4), 16) / 255);
  const b = toLin(parseInt(h.slice(4, 6), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#1A1A17' : '#FFFFFF';
};
