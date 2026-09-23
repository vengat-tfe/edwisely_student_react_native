/**
 * FIREBASE SEAM — typed wrapper contracts.
 *
 * Modules call these interfaces via `@core/firebase`, NEVER an SDK. Today the
 * implementations are no-op stubs (Phase C). Later, real @react-native-firebase
 * implementations are dropped in behind these SAME interfaces — a swap in
 * src/core/firebase/index.ts, not a refactor of callers.
 */

export interface FirebaseUser {
  uid: string;
  email: string | null;
  displayName: string | null;
}

export interface AuthWrapper {
  getCurrentUser(): FirebaseUser | null;
  signInWithEmail(email: string, password: string): Promise<FirebaseUser>;
  signOut(): Promise<void>;
  /** Returns an unsubscribe function. */
  onAuthStateChanged(listener: (user: FirebaseUser | null) => void): () => void;
}

export interface FirestoreQueryConstraint {
  field: string;
  op: '==' | '!=' | '<' | '<=' | '>' | '>=' | 'in' | 'array-contains';
  value: unknown;
}

export interface FirestoreWrapper {
  getDoc<T>(path: string): Promise<T | null>;
  setDoc<T>(path: string, data: T): Promise<void>;
  deleteDoc(path: string): Promise<void>;
  queryCollection<T>(path: string, constraints?: FirestoreQueryConstraint[]): Promise<T[]>;
  /**
   * Real-time listener on a SINGLE document. `listener` fires immediately with the current
   * value and again on every server change (null when the doc doesn't exist / is deleted).
   * Returns an unsubscribe function — call it in a cleanup to stop listening.
   */
  onDoc<T>(path: string, listener: (data: T | null) => void): () => void;
  /**
   * Real-time listener on a COLLECTION query. `listener` fires immediately with the current
   * matching docs and again on every server change. Returns an unsubscribe function.
   */
  onCollection<T>(
    path: string,
    listener: (data: T[]) => void,
    constraints?: FirestoreQueryConstraint[],
  ): () => void;
  /**
   * Opaque server-timestamp sentinel to embed in a `setDoc` data object (e.g.
   * `{ answered_at: firebase.firestore.serverTimestamp() }`). The server stamps the real
   * write time — use this instead of a client `Date` for ordering-sensitive fields. The
   * returned value is intentionally opaque (a Firestore FieldValue); callers never inspect it.
   */
  serverTimestamp(): unknown;
}

export interface MessagingWrapper {
  requestPermission(): Promise<boolean>;
  getToken(): Promise<string | null>;
  /** Returns an unsubscribe function. */
  onMessage(listener: (payload: Record<string, unknown>) => void): () => void;
  /** The notification whose TAP cold-started the app (app was killed), else null. One-shot. */
  getInitialNotification(): Promise<Record<string, unknown> | null>;
  /** Message received while the app is BACKGROUNDED / KILLED. Register once, at the JS entry
   *  (outside React). ⚠️ PLATFORM: iOS only wakes JS for it when the push has content-available. */
  setBackgroundMessageHandler(handler: (payload: Record<string, unknown>) => Promise<void>): void;
  /** Tap on a tray notification while the app was BACKGROUNDED. Returns an unsubscribe function. */
  onNotificationOpenedApp(listener: (payload: Record<string, unknown>) => void): () => void;
}

export type AnalyticsParams = Record<string, string | number | boolean | undefined>;

export interface AnalyticsWrapper {
  logEvent(name: string, params?: AnalyticsParams): Promise<void>;
  setUserId(id: string | null): Promise<void>;
  setUserProperty(name: string, value: string | null): Promise<void>;
  logScreenView(screenName: string): Promise<void>;
}

export interface CrashlyticsWrapper {
  recordError(error: Error, context?: Record<string, unknown>): void;
  log(message: string): void;
  setUserId(id: string | null): void;
}

export interface RemoteConfigWrapper {
  setDefaults(defaults: Record<string, string | number | boolean>): Promise<void>;
  fetchAndActivate(): Promise<boolean>;
  getBoolean(key: string): boolean;
  getString(key: string): string;
  getNumber(key: string): number;
}

/** The aggregate surface modules consume via `firebase` from @core/firebase. */
export interface FirebaseServices {
  auth: AuthWrapper;
  firestore: FirestoreWrapper;
  messaging: MessagingWrapper;
  analytics: AnalyticsWrapper;
  crashlytics: CrashlyticsWrapper;
  remoteConfig: RemoteConfigWrapper;
}
