import type { CrashlyticsWrapper } from './types';

// No-op stub. The root ErrorBoundary already routes errors here. Swap for
// @react-native-firebase/crashlytics behind this interface — no caller changes.
export const crashlyticsStub: CrashlyticsWrapper = {
  recordError: () => {
    /* no-op */
  },
  log: () => {
    /* no-op */
  },
  setUserId: () => {
    /* no-op */
  },
};
