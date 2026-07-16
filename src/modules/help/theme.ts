// Module-local palette for the Help Center flow (1:1 with the prototype
// Student_Mobile_CaseStudy_Updated.html, section 15). Plum monochrome — kept
// local per CONVENTIONS "Prototype-driven modules" (won't auto-adapt to dark
// mode / brands). C.orange = primary plum (TONE), C.teal = secondary (TONE2).

export const T = {
  bg: '#FAF8F4',
  surface: '#FFFFFF',
  surfaceAlt: '#F4F1EB',
  ink: '#161614',
  /** Secondary body ink — guide prose (guide.css --ink2). */
  ink2: '#33332E',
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

/** Primary plum ("C.orange" in the prototype). */
export const TONE: Tone = { solid: '#7E4A8E', soft: '#EFE6F2', ink: '#5A3066' };
/** Secondary plum/teal ("C.teal"). */
export const TONE2: Tone = { solid: '#9A6AA8', soft: '#F1E8F4', ink: '#6B3E78' };
export const PRIMARY = TONE.solid;

/** Embedded font families (registered via expo-font / FONT_MAP). */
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

/** WCAG-luminance foreground (ink) color for text/icons ON a colored fill. */
export const inkOn = (hex: string): string => {
  const h = hex.replace('#', '');
  const toLin = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const r = toLin(parseInt(h.slice(0, 2), 16) / 255);
  const g = toLin(parseInt(h.slice(2, 4), 16) / 255);
  const b = toLin(parseInt(h.slice(4, 6), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#1A1A17' : '#FFFFFF';
};

/** Ticket status → pill color pair + label (prototype `stMeta`, extended for the
 *  Freshdesk statuses: pending / waiting map onto the "open" plum look). */
export const ticketStatusMeta = (
  status: 'open' | 'pending' | 'waiting' | 'resolved',
): { fg: string; bg: string; label: string } => {
  switch (status) {
    case 'resolved':
      return { fg: ST.success, bg: ST.successSoft, label: 'Resolved' };
    case 'pending':
      return { fg: ST.warning, bg: ST.warningSoft, label: 'Pending' };
    case 'waiting':
      return { fg: TONE.ink, bg: TONE.soft, label: 'Waiting' };
    default:
      return { fg: TONE.ink, bg: TONE.soft, label: 'Open' };
  }
};
