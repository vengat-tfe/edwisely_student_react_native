/**
 * FIREBASE SEAM — public barrel. Modules import `firebase` from '@core/firebase'
 * and call typed wrappers. They never touch a Firebase SDK (ESLint bans
 * '@react-native-firebase/*' inside modules).
 *
 * HOW TO GO LIVE (the swap, not a refactor):
 *   1. `npm i @react-native-firebase/app @react-native-firebase/<service> ...`
 *   2. Add the real implementation file next to each stub (e.g. auth.rnfb.ts),
 *      implementing the SAME interface from ./types.
 *   3. Swap the wiring below from `*Stub` to the real impl. Callers are untouched.
 */
import { analyticsStub } from './analytics';
import { authStub } from './auth';
import { crashlyticsRnfb } from './crashlytics.rnfb';
import { firestoreRnfb } from './firestore.rnfb';
import { messagingRnfb } from './messaging.rnfb';
import { remoteConfigStub } from './remoteConfig';
import type { FirebaseServices } from './types';

export const firebase: FirebaseServices = {
  auth: authStub,
  // LIVE: real @react-native-firebase/firestore + messaging (FCM) + crashlytics.
  // auth / analytics / remoteConfig stay stubs until they're actually needed.
  firestore: firestoreRnfb,
  messaging: messagingRnfb,
  analytics: analyticsStub,
  crashlytics: crashlyticsRnfb,
  remoteConfig: remoteConfigStub,
};

export * from './types';
