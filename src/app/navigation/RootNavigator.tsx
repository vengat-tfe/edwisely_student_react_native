import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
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
import { datadog } from '@core/datadog';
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
// Live Class: list + detail draw a plum gradient header; the material previewer is white.
const LIVE_CLASS_PLUM = new Set(['LiveClassList', 'LiveClassDetail']);
const NESTED_PLUM: Record<string, Set<string>> = {
  assessments: ASSESSMENTS_PLUM,
  gocode: GOCODE_PLUM,
  'live-class': LIVE_CLASS_PLUM,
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
  const profile = useAppSelector(selectAuthProfile);
  const userId = profile?.user_id;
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

  // Tag the Datadog RUM session with the signed-in student — driven by the SAME [isAuthed, userId]
  // signal as the Crashlytics tag above, so login / cold-start restore / logout are all covered.
  // Cleared to anonymous on logout / guest. (Datadog is one shared RUM app; `user_type:'student'`
  // is a constant since this is the student app — ProfileData has no user_type field.)
  useEffect(() => {
    if (isAuthed && userId) {
      datadog.rum.setUser({
        id: String(userId),
        name: profile?.name,
        email: profile?.email,
        extraInfo: {
          user_type: 'student',
          ...(profile?.college_id != null ? { college_id: profile.college_id } : {}),
          ...(profile?.college ? { college: profile.college } : {}),
          ...(profile?.semester != null ? { semester: profile.semester } : {}),
        },
      });
    } else {
      datadog.rum.setUser(null);
    }
  }, [isAuthed, userId, profile]);

  // Realtime (Centrifugo) socket: driven by "authenticated session + app foreground",
  // so it (re)connects on every launch with a valid session and disconnects on logout.
  useRealtimeLifecycle(isAuthed);

  // Push-notification tap (killed / background / foreground banner) → the activity's start page,
  // or the Activity Wall. Waits for the navigator + a logged-in session; logged out → login first.
  const [navReady, setNavReady] = useState(false);
  usePushNotificationRedirect(isAuthed, navReady);
  const onNavReady = useCallback(() => {
    setNavReady(true);
    // Start manual RUM view tracking once the container is ready (navigationRef is now attached).
    // Views are started by @core/datadog, NOT automatic nav tracking, so screen time excludes
    // background time (see DatadogViews). Fire the first view for the launch route.
    datadog.views.onScreenChange(navigationRef.getCurrentRoute());
    syncStatusBar();
  }, []);

  // Feed app foreground/background transitions to the Datadog view tracker so background time is
  // parked under the `background` view and screen views hold only foreground time.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => datadog.views.onAppStateChange(s));
    return () => sub.remove();
  }, []);

  // Drive both the status-bar icon style and the Datadog view off every navigation state change:
  // a new focused route starts a new RUM view (new visit) via the seam.
  const onNavStateChange = useCallback(() => {
    syncStatusBar();
    datadog.views.onScreenChange(navigationRef.getCurrentRoute());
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
      onStateChange={onNavStateChange}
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
