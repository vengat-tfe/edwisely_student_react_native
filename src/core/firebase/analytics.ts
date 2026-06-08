import type { AnalyticsWrapper } from './types';

// No-op stub. Swap for @react-native-firebase/analytics behind this interface.
export const analyticsStub: AnalyticsWrapper = {
  logEvent: async () => {
    /* no-op */
  },
  setUserId: async () => {
    /* no-op */
  },
  setUserProperty: async () => {
    /* no-op */
  },
  logScreenView: async () => {
    /* no-op */
  },
};
