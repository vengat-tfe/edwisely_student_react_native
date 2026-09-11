// ALWAYS-FORCE in-app update check (both platforms), with a TRUE (un-escapable) force on Android.
//
//  • ANDROID — Google Play In-App Updates (Play Core, via sp-react-native-in-app-updates). Play's
//    IMMEDIATE flow is full-screen but Google ALWAYS shows a top-corner ✕, and tapping it returns
//    RESULT_CANCELED — Play gives no flag to remove it. So IMMEDIATE alone is NOT mandatory. To force
//    it: the moment a newer build is live we (a) set `forceUpdate = true` so RootNavigator renders our
//    OWN blocking <ForceUpdateScreen/> in place of the app, and (b) launch the native IMMEDIATE flow
//    OVER it. If the user completes it → the app updates/restarts. If they tap Play's ✕ → the native
//    flow closes and they land on our blocking screen (NOT the app); its "Update Now" button re-launches
//    the IMMEDIATE flow. There is no path into the app without updating.
//
//  • iOS — the same checkNeedsUpdate() does an iTunes Lookup by bundle id + a semver compare of the
//    App Store version vs the installed one (no native in-app update on iOS). If the store is newer we
//    set `forceUpdate = true`; the screen's button opens the App Store.
//
// NO-OP UNTIL A 2ND VERSION IS LIVE ON BOTH STORES: on a first release the iTunes Lookup returns
// resultCount 0 → shouldUpdate:false, and Play Core reports no update. So nothing blocks a first release.
//
// FAIL-OPEN: every failure path (network/timeout, Play Core unavailable, debug/sideloaded build) is
// swallowed — a failed check must NEVER block app usage. The app is only blocked when a real update is
// live and the force screen is shown.
//
// Runs ONCE, post-interactive (mounted from RootNavigator after its splash gate) — async, non-blocking.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';
import Constants from 'expo-constants';
import DeviceInfo from 'react-native-device-info';
import SpInAppUpdates, { IAUUpdateKind } from 'sp-react-native-in-app-updates';

import { logger } from '@core/utils';

export interface AppUpdateState {
  /** True when a mandatory update is live → RootNavigator shows the blocking <ForceUpdateScreen/>. */
  forceUpdate: boolean;
  /** The mandatory-update action for the screen's button: iOS opens the App Store; Android re-launches
   *  Play's native IMMEDIATE flow. */
  triggerUpdate: () => void;
}

export const useAppUpdate = (): AppUpdateState => {
  const [forceUpdate, setForceUpdate] = useState(false);
  const inAppRef = useRef<SpInAppUpdates | null>(null);

  const startAndroidImmediate = useCallback((): void => {
    void inAppRef.current
      ?.startUpdate({ updateType: IAUUpdateKind.IMMEDIATE })
      .catch((err) =>
        logger.info('[app-update] startUpdate failed', err instanceof Error ? err.message : err),
      );
  }, []);

  const triggerUpdate = useCallback((): void => {
    if (Platform.OS === 'android') {
      startAndroidImmediate();
      return;
    }
    // iOS → open the App Store via the per-brand numeric id (app.config → extra.appStoreId).
    const appStoreId = String(Constants.expoConfig?.extra?.appStoreId ?? '');
    void Linking.openURL(`itms-apps://apps.apple.com/app/id${appStoreId}`).catch(() => {});
  }, [startAndroidImmediate]);

  useEffect(() => {
    let alive = true;
    const inApp = new SpInAppUpdates(false);
    inAppRef.current = inApp;

    void (async () => {
      try {
        // Installed native version per platform (iOS CFBundleShortVersionString / Android versionName)
        // — these diverge across brands, so read the native value, not the JS manifest one.
        const curVersion = DeviceInfo.getVersion();
        const res = await inApp.checkNeedsUpdate({ curVersion });
        if (!alive || !res.shouldUpdate) return;

        // Block on BOTH platforms (RootNavigator swaps to ForceUpdateScreen).
        setForceUpdate(true);
        // Android: also launch Play's native IMMEDIATE flow OVER the blocking screen straight away.
        if (Platform.OS === 'android') startAndroidImmediate();
      } catch (err) {
        // Fail-open: never block the app because a version check failed.
        logger.info('[app-update] check skipped', err instanceof Error ? err.message : String(err));
      }
    })();

    return () => {
      alive = false;
    };
  }, [startAndroidImmediate]);

  return { forceUpdate, triggerUpdate };
};
