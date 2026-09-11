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

// Live countdown for the in-test header. Compact MM:SS under an hour, otherwise
// HH:MM:SS — hours are never wrapped/prefixed with days, however large the value.
export const formatTime = (secs: number): string => {
  const total = Math.max(0, Math.floor(secs));
  const pad = (n: number): string => String(n).padStart(2, '0');
  const s = total % 60;
  const m = Math.floor(total / 60) % 60;
  const h = Math.floor(total / 3600);
  if (h > 0) return `${pad(h)}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
};

// Human-readable total duration for static labels: "45 min", "1h 30m", "3d 18h" (SGC-5).
// Under an hour reads as "45 min" — the compound forms keep the compact h/m units, where
// spelling out "1h 30 min" would read worse than "1h 30m".
export const formatDurationMin = (min: number): string => {
  const total = Math.max(0, Math.round(min));
  if (total < 60) return `${total} min`;
  const d = Math.floor(total / 1440);
  const h = Math.floor((total % 1440) / 60);
  const m = total % 60;
  const parts: string[] = [];
  // "1hr", not "1h" — a lone "h" beside a big numeral reads as part of the number at a glance.
  if (d) parts.push(`${d}d`);
  if (h) parts.push(`${h}hr`);
  if (m) parts.push(`${m}m`);
  return parts.join(' ');
};
