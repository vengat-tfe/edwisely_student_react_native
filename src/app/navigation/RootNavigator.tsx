import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  type Theme as NavTheme,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useFonts } from 'expo-font';
import { SystemBars } from 'react-native-edge-to-edge';

import { setUnauthorizedHandler } from '@core/api';
import { WebViewScreen } from '@core/components';
import { env } from '@core/config/env';
import { firebase } from '@core/firebase';
import { resolveEnabledModules } from '@core/module';
import { useRealtimeLifecycle } from '@core/realtime';
import { FONT_MAP, useTheme } from '@core/theme';
import { ForceUpdateScreen, useAppUpdate } from '@core/update';
import { ALL_MODULES } from '@modules';
import {
  authLoggedOut,
  selectAuthProfile,
  selectIsAuthenticated,
  useSessionBootstrap,
} from '@modules/auth';
import { useAppDispatch, useAppSelector } from '@store';

import { SplashScreen } from '../SplashScreen';
import { linking } from './linking';
import { navigationRef } from './navigationRef';
import type { RootStackParamList } from './types';
import { usePushNotificationRedirect } from './usePushNotificationRedirect';

const Stack = createNativeStackNavigator<RootStackParamList>();

// SINGLE SOURCE for the status bar ICON STYLE. The bar itself is transparent
// (edge-to-edge, see app.config.ts androidStatusBar) so each screen's header paints
// the status-bar area and slides with the transition — we only pick light/dark ICONS
// per route here (plum headers → light icons; white surfaces → dark icons). Driven by
// the navigator's current route, so there are no per-screen focus/blur ordering races.
// 'subjective' is NOT here: its flow is white-topped (list / test / receipt /
// results); only the instructions hero wants light icons, which SubjectiveFlow sets
// itself based on its internal screen state.
const PLUM_ROUTES = new Set([
  'auth',
  'dashboard',
  'assignment',
  'profile',
  'projects',
  // Every Live Interactive Teaching screen (join / survey / lesson, all phases)
  // draws a purple/teal PageHeader at the very top → white-icon plum bar.
  'live-interactive-teaching',
]);
// The assessments module mixes dark-hero screens (plum bar) with white exam runners
// (white bar), so we drill into its nested route — these sub-routes keep the plum bar.
const ASSESSMENTS_PLUM = new Set(['AssessmentsHome', 'AssessmentsIntro', 'AssessmentsSubmitted']);
const GOCODE_PLUM = new Set(['GoCodeHome']);
const NESTED_PLUM: Record<string, Set<string>> = {
  assessments: ASSESSMENTS_PLUM,
  gocode: GOCODE_PLUM,
};
const syncStatusBar = (): void => {
  const root = navigationRef.getRootState();
  const top = root?.routes?.[root.index ?? 0];
  const name = top?.name;
  let plum = !!name && PLUM_ROUTES.has(name);
  const nestedSet = name ? NESTED_PLUM[name] : undefined;
  if (nestedSet) {
    const nested = top?.state as { index?: number; routes?: { name: string }[] } | undefined;
    const sub = nested?.routes?.[nested.index ?? 0]?.name;
    // First frame on entry the nested state isn't populated yet; the initial screen of
    // both mixed modules is a plum hero, so default to plum until the nested route resolves.
    plum = sub ? nestedSet.has(sub) : true;
  }
  SystemBars.setStyle({ statusBar: plum ? 'light' : 'dark' });
};

/**
 * Built dynamically from the registry. Protected modules show only when
 * authenticated; unprotected ones (login) show only when signed out — that is
 * the whole protected-route mechanism, with no per-screen guards.
 */
export const RootNavigator = (): JSX.Element => {
  const { isRestoring } = useSessionBootstrap();
  // Runtime font fallback: the .ttf families are ALSO embedded natively via the expo-font config
  // plugin, but if a build ships without them (stale native project / prebuild not re-run) every
  // screen silently falls back to the system font. Loading FONT_MAP from assets here guarantees
  // the prototype fonts regardless of the native binary. Same family names → nothing else changes.
  const [fontsLoaded, fontError] = useFonts(FONT_MAP);
  const isAuthed = useAppSelector(selectIsAuthenticated);
  const userId = useAppSelector(selectAuthProfile)?.user_id;
  const dispatch = useAppDispatch();
  const theme = useTheme();
  // Always-force store update check (runs once, async, non-blocking). Flips to true when a mandatory
  // update is live → the blocking ForceUpdateScreen is shown below (Android also launches Play's native
  // IMMEDIATE flow over it). No-op until a 2nd version is live on both stores.
  const { forceUpdate, triggerUpdate } = useAppUpdate();

  // Tag Crashlytics reports (fatal crashes + ANRs) with the signed-in student so a report
  // is traceable to a user. ONE place: login, cold-start restore, and logout all flow
  // through the auth store, so this single effect covers every session transition. Cleared
  // to anonymous on logout / guest.
  useEffect(() => {
    firebase.crashlytics.setUserId(isAuthed && userId ? String(userId) : null);
  }, [isAuthed, userId]);

  // Realtime (Centrifugo) socket: driven by "authenticated session + app foreground",
  // so it (re)connects on every launch with a valid session and disconnects on logout.
  useRealtimeLifecycle(isAuthed);

  // Push-notification tap (killed / background / foreground banner) → the activity's start page,
  // or the Activity Wall. Waits for the navigator + a logged-in session; logged out → login first.
  const [navReady, setNavReady] = useState(false);
  usePushNotificationRedirect(isAuthed, navReady);
  const onNavReady = useCallback(() => {
    setNavReady(true);
    syncStatusBar();
  }, []);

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

  // Hold the splash until fonts are ready; on a load error, proceed anyway (system-font fallback)
  // rather than hang forever.
  if (isRestoring || (!fontsLoaded && !fontError)) {
    return <SplashScreen />;
  }

  // A mandatory store update is available → block the whole app behind the update screen. It's
  // rendered INSTEAD of the navigator (no route/back to dismiss). On Android it also sits behind Play's
  // native IMMEDIATE flow, so tapping Play's ✕ lands here instead of the app.
  if (forceUpdate) {
    return <ForceUpdateScreen onUpdate={triggerUpdate} />;
  }

  return (
    <NavigationContainer
      ref={navigationRef}
      linking={linking}
      theme={navTheme}
      onReady={onNavReady}
      onStateChange={syncStatusBar}
    >
      {/* GC_015 — disable the iOS left→right swipe-back gesture app-wide (module-to-module
          level here; each module stack also sets gestureEnabled:false). */}
      <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: false }}>
        {screens.map((mod) => (
          // Dynamic registration: the route name is resolved at runtime from the
          // registry, so it cannot be a single literal key here.
          <Stack.Screen
            key={mod.navEntry.name}
            name={mod.navEntry.name as never}
            component={mod.navEntry.navigator}
            options={mod.navEntry.options}
          />
        ))}
        {/* Shared root route — reachable from any stack (login Terms/Privacy, etc.). */}
        <Stack.Screen name="WebView" component={WebViewScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
};
