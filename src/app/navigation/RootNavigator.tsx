import { useEffect, useMemo } from 'react';
import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  type Theme as NavTheme,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { setStatusBarBackgroundColor, setStatusBarStyle } from 'expo-status-bar';

import { setUnauthorizedHandler } from '@core/api';
import { WebViewScreen } from '@core/components';
import { env } from '@core/config/env';
import { resolveEnabledModules } from '@core/module';
import { useTheme } from '@core/theme';
import { ALL_MODULES } from '@modules';
import { authLoggedOut, selectIsAuthenticated, useSessionBootstrap } from '@modules/auth';
import { useAppDispatch, useAppSelector } from '@store';

import { SplashScreen } from '../SplashScreen';
import { linking } from './linking';
import { navigationRef } from './navigationRef';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

// SINGLE SOURCE for the status bar. These top-level routes have a purple header →
// solid plum bar (white icons); every other route gets the white bar (dark icons).
// Driven by the navigator's current route, so there are no per-screen focus/blur
// ordering races. ⚠️ PLATFORM: setStatusBarBackgroundColor is Android-only.
// 'subjective' is NOT here: its flow is white-topped (list / test / receipt /
// results); only the instructions hero wants a plum bar, which SubjectiveFlow sets
// itself based on its internal screen state.
const PLUM_ROUTES = new Set(['auth', 'dashboard', 'assignment', 'profile', 'projects']);
// The assessments module mixes dark-hero screens (plum bar) with white exam runners
// (white bar), so we drill into its nested route — these sub-routes keep the plum bar.
const ASSESSMENTS_PLUM = new Set(['AssessmentsHome', 'AssessmentsIntro', 'AssessmentsSubmitted']);
// stu-curiosity-assessment mirrors the prototype's own `DARK` set (inbox / intro /
// results / submitted are dark-hero; the Assessment runner itself is white-topped).
const CURIOSITY_PLUM = new Set(['StuCuriosityAssessmentList', 'Intro', 'Submitted', 'Results']);
const syncStatusBar = (): void => {
  const root = navigationRef.getRootState();
  const top = root?.routes?.[root.index ?? 0];
  const name = top?.name;
  let plum = !!name && PLUM_ROUTES.has(name);
  if (name === 'assessments' || name === 'stu-curiosity-assessment') {
    const nested = top?.state as { index?: number; routes?: { name: string }[] } | undefined;
    const sub = nested?.routes?.[nested.index ?? 0]?.name;
    const plumSet = name === 'assessments' ? ASSESSMENTS_PLUM : CURIOSITY_PLUM;
    plum = !!sub && plumSet.has(sub);
  }
  setStatusBarStyle(plum ? 'light' : 'dark');
  setStatusBarBackgroundColor(plum ? '#5A3066' : '#FFFFFF', false);
};

/**
 * Built dynamically from the registry. Protected modules show only when
 * authenticated; unprotected ones (login) show only when signed out — that is
 * the whole protected-route mechanism, with no per-screen guards.
 */
export const RootNavigator = (): JSX.Element => {
  const { isRestoring } = useSessionBootstrap();
  const isAuthed = useAppSelector(selectIsAuthenticated);
  const dispatch = useAppDispatch();
  const theme = useTheme();

  const modules = useMemo(() => resolveEnabledModules(ALL_MODULES, env.flavor.enabledModules), []);
  const visible = modules.filter((m) => (isAuthed ? m.navEntry.protected : !m.navEntry.protected));
  const screens = visible.length > 0 ? visible : modules;

  useEffect(() => {
    // api refresh-failure seam -> clear session -> navigator swaps to auth stack.
    setUnauthorizedHandler(() => dispatch(authLoggedOut()));
    return () => setUnauthorizedHandler(null);
  }, [dispatch]);

  const navTheme: NavTheme = useMemo(() => {
    const base = theme.mode === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: theme.colors.primary,
        background: theme.colors.background,
        card: theme.colors.surface,
        text: theme.colors.text,
        border: theme.colors.border,
      },
    };
  }, [theme]);

  if (isRestoring) {
    return <SplashScreen />;
  }

  return (
    <NavigationContainer
      ref={navigationRef}
      linking={linking}
      theme={navTheme}
      onReady={syncStatusBar}
      onStateChange={syncStatusBar}
    >
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {screens.map((mod) => (
          // Dynamic registration: the route name is resolved at runtime from the
          // registry, so it cannot be a single literal key here.
          <Stack.Screen
            key={mod.navEntry.name}
            name={mod.navEntry.name as never}
            component={mod.navEntry.navigator}
          />
        ))}
        {/* Shared root route — reachable from any stack (login Terms/Privacy, etc.). */}
        <Stack.Screen name="WebView" component={WebViewScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
};
