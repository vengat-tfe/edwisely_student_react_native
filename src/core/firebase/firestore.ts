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
};
