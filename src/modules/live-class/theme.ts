// Module-local palette for Live Class. There is no Live Class prototype, so this reuses the
// shared plum/lilac design system of the sibling prototype-driven modules (same exact values
// as mentoring/personality/catchup theme.ts) so the screens look like the rest of the app.
import type { AttendanceStatus } from './types';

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
  info: '#7E4A8E',
  infoSoft: '#EFE6F2',
} as const;

export interface Tone {
  solid: string;
  soft: string;
  ink: string;
}

export const C: { plum: Tone; lilac: Tone } = {
  plum: { solid: '#7E4A8E', soft: '#EFE6F2', ink: '#5A3066' },
  lilac: { solid: '#9A6AA8', soft: '#F1E8F4', ink: '#6B3E78' },
};
export const PRIMARY = C.plum;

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
} as const;

export interface StatusMeta {
  bg: string;
  fg: string;
  label: string;
}

// Status pills — web parity: only LIVE (green) and CANCELLED (red) get a pill on a card.
export const LIVE_PILL: StatusMeta = { bg: '#E0F2EA', fg: '#1A9462', label: 'Live' };
export const CANCELLED_PILL: StatusMeta = { bg: ST.dangerSoft, fg: ST.danger, label: 'Cancelled' };

// Attendance (web tOt + dOt): attended → success, partial / joined → warning, not joined → muted.
const ATTENDANCE_LABEL: Record<string, string> = {
  not_joined: 'Not joined',
  joined: 'Joined',
  attended: 'Attended',
  partial: 'Partially attended',
};
export const attendanceLabel = (s: AttendanceStatus | string | null | undefined): string =>
  ATTENDANCE_LABEL[s ?? ''] ?? 'Not joined';
export const attendanceColor = (s: AttendanceStatus | string | null | undefined): string =>
  s === 'attended' ? ST.success : s === 'partial' || s === 'joined' ? ST.warning : T.muted;

export const PROVIDER_LABEL: Record<string, string> = {
  google_meet: 'Google Meet',
  teams: 'Microsoft Teams',
  zoom: 'Zoom',
};
export const providerLabel = (p: string | null | undefined): string =>
  (p && PROVIDER_LABEL[p]) || 'Online meeting';
