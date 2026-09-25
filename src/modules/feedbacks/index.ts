// PUBLIC BARREL — the ONLY entry point other modules/app/store may import.
// Never import this module's internal files from outside (ESLint-enforced).
//
// Feedbacks (Unit / Subjective / General) is a NATIVE (iOS/UIKit) feature ported from
// the legacy iOS student app; the source lives in nativefeatures/ios/feedbacks/ and is
// linked into the generated Xcode project by plugins/withNativeFeatures.js. Everything
// here is the thin JS seam: the legacy-session hand-off and `useOpenFeedback`.
//
// ⚠️ PLATFORM: iOS-only (no Android port yet) — see services/feedbacksNative.ts.
//
// SERVICE-ONLY MODULE: it has no React Native screen (the flows are native), so it is
// not a `defineModule` with a navEntry and is not in src/modules/index.ts. Callers
// (e.g. the activity wall) use the hook below.
import { registerSessionTeardown } from '@core/hooks';

import { feedbacksNative } from './services/feedbacksNative';

// Wipe the native session on logout — the legacy token is held natively. Registered at
// module scope so it happens exactly once, on first import.
registerSessionTeardown('feedbacks', feedbacksNative.clearSession);

export { feedbacksNative, isFeedbacksNativeAvailable } from './services/feedbacksNative';
export { useOpenFeedback } from './hooks/useOpenFeedback';
export { FEEDBACK_FEATURE_IDS, feedbackParamsForCard, toFeedbackSubjects } from './params';
export type { FeedbackCardFields } from './params';
export type { OpenFeedbackOptions, OpenFeedbackState } from './hooks/useOpenFeedback';
export type {
  FeedbackOpenParams,
  FeedbackType,
  FeedbackSubject,
  FeedbacksSession,
  SemesterFeedbackEntry,
} from './types';
