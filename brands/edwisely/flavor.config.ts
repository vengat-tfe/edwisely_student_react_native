// Runtime flavor config for the Edwisely Student brand.
import { defineFlavor } from '@core/config/flavor';

export const flavorConfig = defineFlavor({
  brandId: 'edwisely', //College Ids of
  collegeIds: [
    21, 27, 29, 32, 36, 40, 41, 45, 46, 56, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 83, 84, 87,
  ],
  theme: {
    // Colors are SHARED from @core/theme (baseColors) — not repeated per brand.
    // This brand uses the shared palette as-is, so no overrides here.
    //
    // 🔖 REFERENCE (dummy_color_brand_wise): if a future brand needs a different
    // color, override ONLY that token here, e.g.:
    //   colors: { light: { primary: '#RRGGBB' }, dark: { primary: '#RRGGBB' } },
    colors: {},
  },
  login: {
    // Short name shown UPPERCASE on the login header; first letter fills the logo box.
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
    'profile',
    'attendance',
    'gocode',
    'playground',
    'catchup',
    'outcomes',
    'course',
    'course-registration',
    'assignment',
    'planner',
    'timetable',
    'around',
    'assessments',
    'coding-assessment',
    'activitywall',
    'live-interactive-teaching',
    'live-class',
    'help',
    'practice-tests',
    'discussions',
    'stu-curiosity-assessment',
    'mentoring',
  ],
  // NOTE: base URL is environment-driven (see @core/config/environments), not here.
  featureFlags: {
    biometricLogin: true,
    offlineBanner: true,
    needAttendance: true,
    needCourseRegistration: true,
  },
  // Freshchat "Chat with us" widget id — pairs with the environment-level loader
  // src in @core/config/environments.
  freshchat: { widgetId: '43c81822-58f7-47cc-b08b-bb22a2f97e4c' },
});

export default flavorConfig;
