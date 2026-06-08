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
import { crashlyticsStub } from './crashlytics';
import { firestoreStub } from './firestore';
import { messagingStub } from './messaging';
import { remoteConfigStub } from './remoteConfig';
import type { FirebaseServices } from './types';

export const firebase: FirebaseServices = {
  auth: authStub,
  firestore: firestoreStub,
  messaging: messagingStub,
  analytics: analyticsStub,
  crashlytics: crashlyticsStub,
  remoteConfig: remoteConfigStub,
};

export * from './types';
