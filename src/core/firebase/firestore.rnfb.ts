// Real Firestore behind the @core/firebase seam — @react-native-firebase/firestore.
//
// LAZY-require the native module so importing this file never crashes on a binary that
// doesn't yet include Firebase (e.g. before the next `expo prebuild` + rebuild, or a brand
// with no Firebase config): getFirestore() returns null and every call degrades to a no-op
// (null / empty result). After the rebuild it resolves normally. (@core may use the Firebase
// SDK directly — the ESLint ban is only inside src/modules.) The `import type` below is a
// TYPE-ONLY import — it's erased at runtime, so it never triggers the native module load.
//
// Paths are Firestore reference paths. A path with an EVEN number of segments is a document
// (`collection/doc` or `col/doc/sub/doc`); an ODD number is a collection. getDoc/setDoc/
// deleteDoc take a document path; queryCollection takes a collection path.
import { NativeModules } from 'react-native';
import type { FirebaseFirestoreTypes } from '@react-native-firebase/firestore';

import type { FirestoreQueryConstraint, FirestoreWrapper } from './types';

type RNFBFirestore = (typeof import('@react-native-firebase/firestore'))['default'];

const getFirestore = (): RNFBFirestore | null => {
  // require() succeeds even without the native module built in, but then firestore() throws
  // "RNFBAppModule not found". Guard on the native module being present so the seam no-ops.
  if (!NativeModules.RNFBAppModule) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@react-native-firebase/firestore').default as RNFBFirestore;
  } catch {
    return null; // native module not present in this binary yet
  }
};

export const firestoreRnfb: FirestoreWrapper = {
  getDoc: async <T>(path: string) => {
    const f = getFirestore();
    if (!f) return null;
    const snap = await f().doc(path).get();
    // data() is undefined when the doc doesn't exist — normalise to null.
    return (snap.data() as T | undefined) ?? null;
  },
  setDoc: async <T>(path: string, data: T) => {
    const f = getFirestore();
    if (!f) return;
    // merge:true so a partial write updates fields instead of clobbering the whole doc.
    await f()
      .doc(path)
      .set(data as Record<string, unknown>, { merge: true });
  },
  deleteDoc: async (path: string) => {
    const f = getFirestore();
    if (!f) return;
    await f().doc(path).delete();
  },
  queryCollection: async <T>(path: string, constraints?: FirestoreQueryConstraint[]) => {
    const f = getFirestore();
    if (!f) return [];
    let query: FirebaseFirestoreTypes.Query = f().collection(path);
    for (const c of constraints ?? []) {
      query = query.where(c.field, c.op, c.value);
    }
    const snap = await query.get();
    return snap.docs.map((d) => d.data() as T);
  },
  onDoc: <T>(path: string, listener: (data: T | null) => void) => {
    const f = getFirestore();
    if (!f) return () => {};
    return f()
      .doc(path)
      .onSnapshot(
        (snap) => listener((snap?.data() as T | undefined) ?? null),
        // onSnapshot rejects (permission/network) go here — swallow so a listener error
        // never crashes the app; the caller keeps its last-good value.
        () => {},
      );
  },
  onCollection: <T>(
    path: string,
    listener: (data: T[]) => void,
    constraints?: FirestoreQueryConstraint[],
  ) => {
    const f = getFirestore();
    if (!f) return () => {};
    let query: FirebaseFirestoreTypes.Query = f().collection(path);
    for (const c of constraints ?? []) {
      query = query.where(c.field, c.op, c.value);
    }
    return query.onSnapshot(
      (snap) => listener(snap ? snap.docs.map((d) => d.data() as T) : []),
      () => {},
    );
  },
  serverTimestamp: () => {
    const f = getFirestore();
    // No-Firebase binary: fall back to a client Date (the flow that needs this is inert then).
    if (!f) return new Date();
    return f.FieldValue.serverTimestamp();
  },
};
