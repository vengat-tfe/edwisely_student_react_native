import { useEffect, useState } from 'react';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import * as NativeSplash from 'expo-splash-screen';

import { RootNavigator } from '@app/navigation';
import { AppProviders } from '@app/providers/AppProviders';
import { FONT_MAP } from '@core/theme';

void NativeSplash.preventAutoHideAsync();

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
      {/* Prototype: login + dashboard use a SOLID dark-plum status bar (C.orange.ink
          = #5A3066) with white icons — not the diagonal hero gradient. Painting it
          opaque keeps it uniform. Light-bg screens (WebView) flip this on focus. */}
      <StatusBar style="light" backgroundColor="#5A3066" translucent={false} />
      <RootNavigator />
    </AppProviders>
  );
}
