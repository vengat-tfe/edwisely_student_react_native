// Real Crashlytics behind the @core/firebase seam — @react-native-firebase/crashlytics.
//
// LAZY-require the native module so importing this file never crashes on a binary that
// doesn't yet include Firebase (e.g. before the next `expo prebuild` + rebuild, or a brand
// with no Firebase config): getCrashlytics() returns null and every call degrades to a no-op.
// After the rebuild it resolves normally. (@core may use the Firebase SDK directly — the
// ESLint ban is only inside src/modules.)
import { NativeModules } from 'react-native';

import type { CrashlyticsWrapper } from './types';

type RNFBCrashlytics = (typeof import('@react-native-firebase/crashlytics'))['default'];

const getCrashlytics = (): RNFBCrashlytics | null => {
  // require() succeeds even without the native module built in, but then crashlytics() throws
  // "RNFBAppModule not found". Guard on the native module being present so the seam no-ops.
  if (!NativeModules.RNFBAppModule) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@react-native-firebase/crashlytics').default as RNFBCrashlytics;
  } catch {
    return null; // native module not present in this binary yet
  }
};

export const crashlyticsRnfb: CrashlyticsWrapper = {
  recordError: (error, context) => {
    const c = getCrashlytics();
    if (!c) return;
    try {
      // Attach context as custom keys (Crashlytics only accepts scalar values).
      if (context) {
        for (const [key, value] of Object.entries(context)) {
          c().setAttribute(key, typeof value === 'string' ? value : JSON.stringify(value));
        }
      }
      c().recordError(error);
    } catch {
      /* swallow — crash reporting must never throw into the app */
    }
  },
  log: (message) => {
    const c = getCrashlytics();
    if (!c) return;
    try {
      c().log(message);
    } catch {
      /* swallow */
    }
  },
  setUserId: (id) => {
    const c = getCrashlytics();
    if (!c) return;
    try {
      c().setUserId(id ?? '');
    } catch {
      /* swallow */
    }
  },
};
