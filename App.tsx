import { useEffect, useState } from 'react';
import { Text as RNText, TextInput as RNTextInput } from 'react-native';
import { useFonts } from 'expo-font';
import * as NativeSplash from 'expo-splash-screen';

import { RootNavigator } from '@app/navigation';
import { AppProviders } from '@app/providers/AppProviders';
import { datadog } from '@core/datadog';
import { FONT_MAP } from '@core/theme';

void NativeSplash.preventAutoHideAsync();

// Initialise Datadog (RUM + Logs + Trace) ONCE at startup — BEFORE the auth/session bootstrap in
// RootNavigator — so RUM captures the splash + login. Fire-and-forget + idempotent; no-ops until a
// rebuilt binary contains the native SDK, and never throws (the seam swallows its own errors).
datadog.init();

// GLOBAL default font: any <Text>/<TextInput> WITHOUT an explicit fontFamily now
// uses the app's Inter instead of the device's system font. A per-style
// fontFamily still wins (serif/mono etc.). This is the ONE place that fixes the
// "device font" fallback app-wide — no need to set fontFamily on every style.
// (defaultProps isn't in RN's TS types, so we cast to set it.)
type WithDefaults = { defaultProps?: { style?: unknown } };
const setDefaultFont = (Comp: WithDefaults): void => {
  Comp.defaultProps = Comp.defaultProps ?? {};
  Comp.defaultProps.style = [{ fontFamily: 'Inter_400Regular' }, Comp.defaultProps.style];
};
setDefaultFont(RNText as unknown as WithDefaults);
setDefaultFont(RNTextInput as unknown as WithDefaults);

export default function App(): JSX.Element | null {
  // Preload all custom fonts ONCE, before any screen renders. The native splash
  // stays up until they're ready (or a 4s safety timeout fires, so it can never
  // hang if a font fails to load).
  const [fontsLoaded, fontError] = useFonts(FONT_MAP);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setTimedOut(true), 4000);
    return () => clearTimeout(t);
  }, []);

  const ready = fontsLoaded || Boolean(fontError) || timedOut;

  useEffect(() => {
    if (ready) void NativeSplash.hideAsync();
  }, [ready]);

  if (!ready) return null; // native splash remains visible

  return (
    <AppProviders>
      {/* Status bar is managed centrally in RootNavigator (plum on login/dashboard/
          assignment/subjective/profile/projects, white everywhere else). */}
      <RootNavigator />
    </AppProviders>
  );
}
