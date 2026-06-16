import { useCallback, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { showToast } from '@core/utils';

/**
 * "Press back again to exit" — intercepts the Android hardware back button on a
 * root screen (one with nothing to navigate back to). First press shows a toast;
 * a second press within `windowMs` exits the app.
 *
 * Attach it to a root screen only (e.g. the home/dashboard); it's active just
 * while that screen is focused (`useFocusEffect`), so deeper screens still get
 * normal back navigation.
 *
 * ⚠️ PLATFORM: Android-only — iOS has no hardware back / app-exit concept, so the
 * hook is a no-op there.
 */
export const useDoubleBackExit = (message = 'Press back again to exit', windowMs = 2000): void => {
  const lastPress = useRef(0);

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return;
      const onBack = (): boolean => {
        const now = Date.now();
        if (now - lastPress.current < windowMs) {
          BackHandler.exitApp();
          return true;
        }
        lastPress.current = now;
        showToast(message);
        return true; // consume — don't exit on the first press
      };
      const sub = BackHandler.addEventListener('hardwareBackPress', onBack);
      return () => sub.remove();
    }, [message, windowMs]),
  );
};
