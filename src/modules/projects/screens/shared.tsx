// Shared chrome for the Projects stack screens: a centered loader/error panel and
// the per-screen status-bar hook. Kept here so every container screen styles its
// loading/error state identically and drives the status bar the same way.
import { useCallback } from 'react';
import { Platform, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { setStatusBarBackgroundColor, setStatusBarStyle } from 'expo-status-bar';

import { ErrorState, Loader } from '@core/components';

import { T } from '../theme';

export const Centered = ({
  loading,
  error,
  onRetry,
}: {
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
}): JSX.Element => (
  <View style={{ flex: 1, backgroundColor: T.bg }}>
    {loading ? <Loader /> : <ErrorState error={error} onRetry={onRetry} />}
  </View>
);

/**
 * Status-bar content color for a Projects screen. List/Detail sit under the plum
 * hero → light (white) icons; Submit/Feedback are cream surfaces and need dark
 * (black) icons so the clock/WiFi/battery stay readable. Plum bg (#5A3066) matches
 * RootNavigator's other plum routes (Android only).
 *
 * RootNavigator owns a SINGLE per-route status-bar value and re-syncs it on every
 * navigation state change — and the `projects` route resolves to the plum/white-icon
 * bar there. Because this module mixes plum and cream screens, that root value is
 * wrong for the cream ones. Rather than special-case the module inside RootNavigator,
 * we keep the fix self-contained here: re-assert the correct bar on the NEXT FRAME
 * after each state change, so our value lands after the root's synchronous sync and
 * wins. Cleaned up on blur; leaving the module lets the root reset the bar normally.
 */
export const useProjectsStatusBar = (lightSurface: boolean): void => {
  const navigation = useNavigation();
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const apply = (): void => {
        if (!active) return;
        setStatusBarStyle(lightSurface ? 'dark' : 'light');
        if (Platform.OS === 'android') {
          setStatusBarBackgroundColor(lightSurface ? '#FFFFFF' : '#5A3066', false);
        }
      };
      apply();
      // Re-assert after the root navigator's onStateChange handler runs (it fires
      // synchronously on the same state change; rAF defers us to the next frame).
      const unsub = navigation.addListener('state', () => {
        requestAnimationFrame(apply);
      });
      return () => {
        active = false;
        unsub();
      };
    }, [lightSurface, navigation]),
  );
};
