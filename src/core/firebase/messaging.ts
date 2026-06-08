import type { MessagingWrapper } from './types';

// No-op stub. Swap for @react-native-firebase/messaging behind this interface.
export const messagingStub: MessagingWrapper = {
  requestPermission: async () => false,
  getToken: async () => null,
  onMessage: () => () => {
    /* unsubscribe no-op */
  },
};
