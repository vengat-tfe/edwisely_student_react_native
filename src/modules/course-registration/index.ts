// PUBLIC BARREL — the ONLY entry point other modules/app/store may import.
// Never import this module's internal files from outside (ESLint-enforced).
//
// Course registration is a NATIVE (iOS/UIKit) feature ported from the legacy iOS
// student app; the source lives in nativefeatures/ios/courseregistration/ and is linked
// into the generated Xcode project by plugins/withNativeFeatures.js. Everything here is
// the thin JS seam: session hand-off, the dashboard card, and a launcher route.
//
// Visibility is gated by `useFeature('courseRegistration')` (API-mirrored, brand
// default) — see FEATURE_HANDLING.md. Being in `enabledModules` only mounts the route.
import { registerSessionTeardown } from '@core/hooks';
import { defineModule } from '@core/module';

import { CourseRegistrationNavigator } from './routes';
import { courseRegistrationNative } from './services/courseRegistrationNative';

// Wipe the native session on logout. The native layer mirrors the student's name, roll
// number and cohort ids into iOS UserDefaults (so the ported Swift can read them
// unchanged), which survives a logout — this is the only path that clears it.
// Registered here, at module scope, so it happens exactly once on first import.
registerSessionTeardown('course-registration', courseRegistrationNative.clearSession);

const courseRegistrationModule = defineModule({
  id: 'course-registration',
  navEntry: {
    name: 'course-registration',
    navigator: CourseRegistrationNavigator,
    protected: true, // requires an authenticated session
  },
  // No slice: the native side owns all in-flow state, and the window/enrolment reads
  // are server state (TanStack Query), not Redux.
});

export default courseRegistrationModule;

// Public surface:
export {
  courseRegistrationNative,
  isCourseRegistrationNativeAvailable,
} from './services/courseRegistrationNative';
export {
  courseRegistrationApi,
  readCourseRegistrationWindow,
  COURSE_REGISTRATION_STATS_KEY,
} from './services/courseRegistrationApi';
export { refreshCourseRegistration } from './queries';
export {
  CourseRegistrationSessionError,
  fetchLegacySession,
  isCourseRegistrationSessionError,
} from './services/legacySessionApi';
export type { LegacySession } from './services/legacySessionApi';
export { useOpenCourseRegistration } from './hooks/useOpenCourseRegistration';
export { useLaunchCourseRegistration } from './hooks/useLaunchCourseRegistration';
export { useCourseRegistrationClosed } from './hooks/useCourseRegistrationClosed';
export { useCourseRegistrationCard } from './hooks/useCourseRegistrationCard';
export { CourseRegistrationSection } from './components/CourseRegistrationSection';
export type {
  CourseRegistrationOpenParams,
  CourseRegistrationPhase,
  CourseRegistrationSession,
  CourseRegistrationStackParamList,
  CourseRegistrationWindow,
} from './types';
