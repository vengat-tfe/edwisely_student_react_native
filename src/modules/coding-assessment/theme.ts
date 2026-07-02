// Module-local theme — exact CSS :root values from the prototype.
// Trade-off accepted: pixel-exact but does not auto-adapt to dark mode / other brands.

export const T = {
  bg: '#FAF8F4',
  surface: '#FFFFFF',
  surfaceAlt: '#F4F1EB',
  ink: '#161614',
  muted: '#6A6A65',
  mutedSoft: '#8C8C84',
  line: '#E7E3DB',
  lineSoft: '#F0ECE4',
  primary: '#9A6AA8',
  primarySoft: '#F1E8F4',
  primaryInk: '#6B3E78',
  success: '#1A9462',
  successSoft: '#E0F2EA',
  danger: '#D83A2A',
  dangerSoft: '#FBE7E2',
  warning: '#C2810C',
  warningSoft: '#FBF0DC',
  editorBg: '#1C1A22',
  editorInk: '#E9E4EF',
  editorMuted: '#9A92A6',
  gradStart: '#6B3E78',
  gradEnd: '#C49AD0',
} as const;

export const FONTS = {
  sans: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemiBold: 'Inter_600SemiBold',
  sansBold: 'Inter_700Bold',
  mono: 'JetBrainsMono_400Regular',
  monoBold: 'JetBrainsMono_700Bold',
  serif: 'InstrumentSerif_400Regular',
} as const;

export const diffColor = (d: string): string =>
  d === 'Hard' ? T.danger : d === 'Easy' ? T.success : T.warning;

export const diffBg = (d: string): string =>
  d === 'Hard' ? `${T.danger}1f` : d === 'Easy' ? `${T.success}1f` : `${T.warning}1f`;

export const formatTime = (secs: number): string => {
  const m = Math.floor(secs / 60);
  const s = Math.max(0, secs) % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};
