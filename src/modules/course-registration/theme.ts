// Tokens for the course-registration DASHBOARD CARD.
//
// The card is the one React Native piece of this feature — the flow it opens is native
// UIKit (nativefeatures/ios/courseregistration/). The legacy iOS entry points were
// UITableViewCells on a blue/Poppins dashboard, so they could not be reused, and
// copying their palette would leave a blue card sitting in a plum dashboard.
//
// So: the CONTENT is the legacy card's (title, description, status, countdown, "Enroll
// now", the enrolled state) and the STYLING is this dashboard's. The values below are
// transcribed from `@modules/dashboard/theme.ts` rather than imported, because a module
// may not reach past another module's barrel (ESLint boundaries/no-private) and the
// dashboard's barrel exports only its module definition.
//
// ⚠️ If the dashboard palette changes, update these to match — they are a deliberate
// copy of `T` / `ST` / `C.orange` / `FONTS` there.
export const CR_T = {
  surface: '#FFFFFF',
  surfaceAlt: '#F4F1EB',
  ink: '#161614',
  muted: '#6A6A65',
  mutedSoft: '#8C8C84',
  line: '#E7E3DB',
  chip: '#F2EFE8',
  success: '#1A9462',
  successSoft: '#E0F2EA',
  danger: '#D83A2A',
  warning: '#C2810C',
} as const;

/** Dashboard accent (`C.orange` — plum despite the key name). */
export const CR_TONE = {
  solid: '#7E4A8E',
  soft: '#EFE6F2',
  ink: '#5A3066',
} as const;

/**
 * App font families. The legacy card used Poppins; this one uses Inter to match its
 * neighbours on the home screen. The NATIVE flow it opens still renders in Poppins,
 * exactly as before — only this entry card follows the app's design system.
 */
export const CR_FONTS = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  mono: 'JetBrainsMono_500Medium',
  monoBold: 'JetBrainsMono_700Bold',
} as const;
