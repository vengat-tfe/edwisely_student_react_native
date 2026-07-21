import type { FirestoreWrapper } from './types';

// No-op stub. Swap for @react-native-firebase/firestore behind this interface.
export const firestoreStub: FirestoreWrapper = {
  getDoc: async () => null,
  setDoc: async () => {
    /* no-op */
  },
  deleteDoc: async () => {
    /* no-op */
  },
  queryCollection: async () => [],
  // Listeners never fire; return a no-op unsubscribe so cleanup is still safe to call.
  onDoc: () => () => {},
  onCollection: () => () => {},
  serverTimestamp: () => new Date(),
};
