/**
 * The ONE place every provider is composed. Order matters: gesture/safe-area →
 * keyboard → redux → query → theme → error boundary (inside theme+i18n so the
 * fallback can use them). i18n is initialized as a side-effect import.
 */
import type { ReactNode } from 'react';
import { Dimensions, Platform, StatusBar } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import {
  SafeAreaProvider,
  initialWindowMetrics,
  type Metrics,
} from 'react-native-safe-area-context';
import { Provider as ReduxProvider } from 'react-redux';
import { QueryClientProvider } from '@tanstack/react-query';

import '@core/i18n'; // side-effect: initialize i18next once
import { queryClient } from '@core/api';
import {
  DialogHost,
  ErrorBoundary,
  GlobalErrorHost,
  GuidedAccessExitHost,
  LoaderHost,
  NotificationBanner,
  OfflineBanner,
  ToastHost,
} from '@core/components';
import { ThemeProvider } from '@core/theme';
import { store } from '@store';

interface AppProvidersProps {
  children: ReactNode;
}

// On the New Architecture (bridgeless), `initialWindowMetrics` is often null, which
// reintroduces the safe-area "first render = 0 inset" header flash (header tucks under
// the status bar, then drops down). Fall back to a synchronous estimate so insets are
// correct on frame 1: Android exposes `StatusBar.currentHeight` immediately; iOS uses a
// typical notch inset. The provider corrects to exact values once native measures.
const { width, height } = Dimensions.get('window');
const safeAreaMetrics: Metrics = initialWindowMetrics ?? {
  frame: { x: 0, y: 0, width, height },
  insets: {
    top: Platform.OS === 'android' ? (StatusBar.currentHeight ?? 24) : 47,
    bottom: 0,
    left: 0,
    right: 0,
  },
};

export const AppProviders = ({ children }: AppProvidersProps): JSX.Element => (
  <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider initialMetrics={safeAreaMetrics}>
      <KeyboardProvider>
        <ReduxProvider store={store}>
          <QueryClientProvider client={queryClient}>
            {/* Force light mode app-wide — dark mode isn't designed/supported yet
                (e.g. activity-wall skeletons shimmered dark on dark-mode devices). */}
            <ThemeProvider forcedMode="light">
              <ErrorBoundary>
                <OfflineBanner />
                {children}
                <GlobalErrorHost />
                {/* iOS: blocking "Turn off Guided Access" page after ANY exam exit (armed by the
                    GuidedAccessExamMarker in each exam screen). Before the loader/toast/dialog
                    hosts so those still paint above it. Inert on Android. */}
                <GuidedAccessExitHost />
                {/* LoaderHost before Toast/Dialog so toasts + alerts paint ABOVE the
                    blocking loader (e.g. an error alert after an action fails). */}
                <LoaderHost />
                <ToastHost />
                <DialogHost />
                {/* Top-anchored in-app banner for FOREGROUND FCM messages (mounted last so it
                    paints above screen content). */}
                <NotificationBanner />
              </ErrorBoundary>
            </ThemeProvider>
          </QueryClientProvider>
        </ReduxProvider>
      </KeyboardProvider>
    </SafeAreaProvider>
  </GestureHandlerRootView>
);
