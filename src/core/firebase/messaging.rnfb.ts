// Real messaging (FCM) behind the @core/firebase seam — @react-native-firebase/messaging.
//
// LAZY-require the native module so importing this file never crashes on a binary that
// doesn't yet include Firebase (e.g. before the next `expo prebuild` + rebuild, or a brand
// with no Firebase config): getMessaging() returns null and every call degrades to a no-op
// / null token. After the rebuild it resolves normally. (@core may use the Firebase SDK
// directly — the ESLint ban is only inside src/modules.)
import { NativeModules, PermissionsAndroid, Platform } from 'react-native';

import type { MessagingWrapper } from './types';

type RNFBMessaging = (typeof import('@react-native-firebase/messaging'))['default'];

const getMessaging = (): RNFBMessaging | null => {
  // The JS package is in node_modules, so require() SUCCEEDS even when the native Firebase
  // module isn't built into this binary — but then calling messaging() throws "RNFBAppModule
  // not found". Guard on the native module actually being present (it isn't on a build made
  // before the Firebase config was added) so the whole seam degrades to a no-op instead.
  if (!NativeModules.RNFBAppModule) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@react-native-firebase/messaging').default as RNFBMessaging;
  } catch {
    return null; // native module not present in this binary yet
  }
};

export const messagingRnfb: MessagingWrapper = {
  requestPermission: async () => {
    const m = getMessaging();
    if (!m) return false;
    try {
      // Android 13+ (API 33): showing notifications requires the POST_NOTIFICATIONS RUNTIME
      // grant. messaging().requestPermission() does NOT trigger that system dialog on Android
      // (it just resolves authorized), so without this the permission stays denied and every
      // notification is silently dropped. Request it explicitly here.
      // ⚠️ PLATFORM: PermissionsAndroid is Android-only; iOS uses messaging().requestPermission() below.
      if (Platform.OS === 'android') {
        const postNotif = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
        if (typeof Platform.Version === 'number' && Platform.Version >= 33 && postNotif) {
          const res = await PermissionsAndroid.request(postNotif);
          return res === PermissionsAndroid.RESULTS.GRANTED;
        }
        return true; // < Android 13: notifications are allowed without a runtime prompt
      }
      // iOS: the real permission prompt (alert/badge/sound).
      const status = await m().requestPermission();
      return (
        status === m.AuthorizationStatus.AUTHORIZED || status === m.AuthorizationStatus.PROVISIONAL
      );
    } catch {
      return false;
    }
  },
  // FCM registration token. Works without notification permission (permission only gates
  // DISPLAYING notifications); returns null if the native module isn't built in yet.
  getToken: async () => {
    const m = getMessaging();
    if (!m) return null;
    try {
      return await m().getToken();
    } catch {
      return null;
    }
  },
  onMessage: (listener) => {
    const m = getMessaging();
    if (!m) return () => {};
    try {
      return m().onMessage(async (msg) => listener(msg as unknown as Record<string, unknown>));
    } catch {
      return () => {};
    }
  },
  // Background / killed-state receive. Must be registered at the JS entry (index.ts), outside React.
  // ⚠️ PLATFORM: Android runs it for every background message (a headless JS task when killed). iOS
  // only wakes JS for it when the APNs payload has `content-available: 1` — a plain notification
  // push is shown by iOS without running any JS, so there's nothing to hook until the user taps it.
  setBackgroundMessageHandler: (handler) => {
    const m = getMessaging();
    if (!m) return;
    try {
      m().setBackgroundMessageHandler((msg) => handler(msg as unknown as Record<string, unknown>));
    } catch {
      /* native module missing — no-op */
    }
  },
  // Same API on iOS + Android: the tray notification the user tapped to LAUNCH a killed app.
  getInitialNotification: async () => {
    const m = getMessaging();
    if (!m) return null;
    try {
      const msg = await m().getInitialNotification();
      return (msg as unknown as Record<string, unknown> | null) ?? null;
    } catch {
      return null;
    }
  },
  // Same API on iOS + Android: a tray-notification tap that brought a BACKGROUNDED app forward.
  onNotificationOpenedApp: (listener) => {
    const m = getMessaging();
    if (!m) return () => {};
    try {
      return m().onNotificationOpenedApp((msg) =>
        listener(msg as unknown as Record<string, unknown>),
      );
    } catch {
      return () => {};
    }
  },
};
