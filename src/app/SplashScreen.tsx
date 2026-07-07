// App-level splash: brand logo centered + app version at the bottom. Shown while
// the session bootstrap runs (token check + getProfile). It's the global gate,
// not a feature module.
import { useEffect, useState } from 'react';
import Constants from 'expo-constants';
import { Image, StyleSheet, Text, View } from 'react-native';

import { firebase } from '@core/firebase';
import { useTheme } from '@core/theme';

import brandLogo from '@brand/assets/icon.png';

export const SplashScreen = (): JSX.Element => {
  const theme = useTheme();
  const version = Constants.expoConfig?.version ?? '';
  const [fcmToken, setFcmToken] = useState<string | null>(null);

  // Acquire + PRINT the FCM registration token. TEMP: also shown on-screen (selectable) so it
  // can be copied on-device; logged to Metro too. A later API will POST this to the backend —
  // this is just the acquisition point. getToken() returns null on a binary without Firebase
  // built in yet (before the next prebuild + rebuild), so this is a safe no-op until then.
  useEffect(() => {
    let alive = true;
    void (async () => {
      await firebase.messaging.requestPermission(); // iOS prompt; Android no-op for token
      const token = await firebase.messaging.getToken();
      // eslint-disable-next-line no-console
      console.log('[FCM] token:', token ?? '(unavailable — Firebase not in this binary yet)');
      if (alive) setFcmToken(token);
    })();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <View style={styles.center}>
        <Image source={brandLogo} style={styles.logo} resizeMode="contain" />
      </View>
      {/* DEV-ONLY: the FCM token is shown (selectable) so it can be copied on-device during
          development. NEVER shown in a production/release build — __DEV__ is false there. */}
      {__DEV__ && fcmToken ? (
        <Text selectable style={[styles.fcm, { color: theme.colors.textMuted }]}>
          FCM: {fcmToken}
        </Text>
      ) : null}
      {version ? (
        <Text style={[styles.version, { color: theme.colors.textMuted }]}>v{version}</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 140, height: 140 },
  fcm: { textAlign: 'center', marginHorizontal: 24, marginBottom: 8, fontSize: 10 },
  version: { textAlign: 'center', marginBottom: 24, fontSize: 13 },
});
