// Shared chrome for the Projects stack screens: a centered loader/error panel and
// the per-screen status-bar hook. Kept here so every container screen styles its
// loading/error state identically and drives the status bar the same way.
import { useCallback } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { SystemBars } from 'react-native-edge-to-edge';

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
 * Status-bar ICON style for a Projects screen. List/Detail sit under the plum hero →
 * light (white) icons; Submit/Feedback are cream surfaces and need dark (black) icons
 * so the clock/WiFi/battery stay readable. The bar background is transparent
 * (edge-to-edge) — the screen's own header/surface paints behind it.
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
        // Icon style only — the bar is transparent (edge-to-edge); each screen's own
        // header/surface paints the status-bar area. Light surface → dark icons; plum
        // hero → light icons.
        SystemBars.setStyle({ statusBar: lightSurface ? 'dark' : 'light' });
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
