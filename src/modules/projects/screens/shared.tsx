// Shared chrome for the Projects stack screens: a centered loader/error panel and
// the per-screen status-bar hook. Kept here so every container screen styles its
// loading/error state identically and drives the status bar the same way.
import { useCallback } from 'react';
import { Platform, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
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
 * hero → light (white) icons; Submit/Feedback are light cream surfaces and need
 * dark (black) icons so the clock/WiFi/battery stay readable. Re-applied on focus
 * so popping back from a pushed screen restores the right bar. RootNavigator
 * deliberately leaves the `projects` route alone, so these hooks fully own the bar
 * while inside the module; leaving the module lets its onStateChange reset it.
 * Plum bg (#5A3066) matches RootNavigator's other plum routes (Android only).
 */
export const useProjectsStatusBar = (lightSurface: boolean): void => {
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle(lightSurface ? 'dark' : 'light');
      if (Platform.OS === 'android') {
        setStatusBarBackgroundColor(lightSurface ? '#FFFFFF' : '#5A3066', false);
      }
    }, [lightSurface]),
  );
};
