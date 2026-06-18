// Module-local palette for the Projects flow (1:1 with the prototype). Plum
// monochrome. C.orange = primary plum, C.teal = PT (projects tone). Kept local
// per CONVENTIONS (won't auto-adapt to dark mode / other brands).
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
export const PT: Tone = TEAL; // Projects tone
export const PRIMARY = ORANGE.solid;

export const TEXT_MAX = 2000; // written-response character limit

export const FONTS = {
  sans: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemibold: 'Inter_600SemiBold',
  sansBold: 'Inter_700Bold',
  mono: 'JetBrainsMono_400Regular',
  monoBold: 'JetBrainsMono_700Bold',
  serif: 'InstrumentSerif_400Regular',
  // Android won't synthesize italic from the regular face — reference the bundled
  // italic variant explicitly so `fontStyle: 'italic'` isn't needed.
  serifItalic: 'InstrumentSerif_400Regular_Italic',
} as const;

export const inkOn = (hex: string): string => {
  const h = hex.replace('#', '');
  const toLin = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const r = toLin(parseInt(h.slice(0, 2), 16) / 255);
  const g = toLin(parseInt(h.slice(2, 4), 16) / 255);
  const b = toLin(parseInt(h.slice(4, 6), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#1A1A17' : '#FFFFFF';
};

export const gradeColor = (v: number): string =>
  v >= 80 ? ST.success : v >= 60 ? ST.warning : ST.danger;

// Deterministic per-name avatar tone (mirrors prototype colorForName).
const PEOPLE_C: Tone[] = [
  PT,
  ORANGE,
  { solid: '#8C6BA8', soft: '#EFE6F2', ink: '#5A3066' },
  { solid: '#6E86A6', soft: '#E7EDF3', ink: '#33506b' },
  { solid: '#9A6AA8', soft: '#F1E8F4', ink: '#6B3E78' },
];
export const colorForName = (n = ''): Tone => {
  let h = 0;
  for (let i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0;
  return PEOPLE_C[h % PEOPLE_C.length] as Tone;
};
