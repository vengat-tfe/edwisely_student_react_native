// Runtime flavor config for the DEFAULT/template brand. Clone this for a new brand.
import { defineFlavor } from '@core/config/flavor';

export const flavorConfig = defineFlavor({
  brandId: 'default',
  collegeIds: [], // set the college id(s) this brand serves
  theme: {
    // Colors are SHARED from @core/theme (baseColors). New brands usually leave
    // this empty and inherit the shared palette.
    //
    // 🔖 REFERENCE (dummy_color_brand_wise): to give THIS brand a different color,
    // override ONLY that token here (everything else stays shared), e.g.:
    //   colors: { light: { primary: '#RRGGBB' }, dark: { primary: '#RRGGBB' } },
    colors: {},
  },
  login: {
    // Brand display name. A trailing '.ai' (case-insensitive) turns ON AI branding
    // (AI labels + '.ai' in the logo); omit it for a plain name. See @core/config/brandStrings.
    displayName: 'Edwisely.ai',
    // Shown after the static "Secure sign-in · " text on the login screen.
    domain: 'edwisely.ai',
  },
  enabledModules: [
    'auth',
    'dashboard',
    'casestudy',
    'subjective',
    'challenges',
    'projects',
    'personality',
    'attendance',
    'course-registration',
    'planner',
    'timetable',
    'around',
    'assessments',
    'activitywall',
    'live-survey',
    'discussions',
    'live-interactive-teaching',
  ],
  // NOTE: base URL is environment-driven (see @core/config/environments), not here.
  featureFlags: {
    biometricLogin: false,
    offlineBanner: true,
    needAttendance: true,
    needCourseRegistration: false,
  },
});

export default flavorConfig;
