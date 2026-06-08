// App-level splash: brand logo centered + app version at the bottom. Shown while
// the session bootstrap runs (token check + getProfile). It's the global gate,
// not a feature module.
import Constants from 'expo-constants';
import { Image, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@core/theme';

import brandLogo from '@brand/assets/icon.png';

export const SplashScreen = (): JSX.Element => {
  const theme = useTheme();
  const version = Constants.expoConfig?.version ?? '';

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <View style={styles.center}>
        <Image source={brandLogo} style={styles.logo} resizeMode="contain" />
      </View>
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
  version: { textAlign: 'center', marginBottom: 24, fontSize: 13 },
});
