import type { AuthWrapper } from './types';

// No-op stub. Swap for @react-native-firebase/auth behind this same interface.
export const authStub: AuthWrapper = {
  getCurrentUser: () => null,
  signInWithEmail: async () => {
    throw new Error('[firebase seam] auth.signInWithEmail not implemented (stub).');
  },
  signOut: async () => {
    /* no-op */
  },
  onAuthStateChanged: (listener) => {
    listener(null);
    return () => {
      /* unsubscribe no-op */
    };
  },
};
