/**
 * Generic in-app browser. Register it as a root route and navigate with
 * `{ title, url }` from anywhere:
 *   navigation.navigate('WebView', { title: 'Terms', url: '...' })
 * Header = back button + dynamic title; a centered spinner shows until the page
 * finishes loading.
 */
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { setStatusBarBackgroundColor, setStatusBarStyle } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { WebView } from 'react-native-webview';

import { useTheme } from '@core/theme';

import { Touchable } from './Touchable';

interface WebViewParams {
  title?: string;
  url: string;
}

const BackIcon = ({ color }: { color: string }): JSX.Element => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
    <Path
      d="M15 6l-6 6 6 6"
      stroke={color}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export const WebViewScreen = (): JSX.Element => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { title, url } = (useRoute().params ?? { url: 'about:blank' }) as WebViewParams;
  const [loading, setLoading] = useState(true);

  // Light header → dark icons + white status bar while focused; revert to the app
  // default (white icons + plum status bar) when leaving.
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('dark');
      setStatusBarBackgroundColor('#FFFFFF', false);
      return () => {
        setStatusBarStyle('light');
        setStatusBarBackgroundColor('#5A3066', false);
      };
    }, []),
  );

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 6,
            backgroundColor: theme.colors.surface,
            borderBottomColor: theme.colors.border,
          },
        ]}
      >
        <Touchable
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
          hitSlop={8}
          style={styles.back}
        >
          <BackIcon color={theme.colors.text} />
        </Touchable>
        <Text style={[styles.title, { color: theme.colors.text }]} numberOfLines={1}>
          {title ?? ''}
        </Text>
        {/* Spacer to keep the title visually centered against the back button. */}
        <View style={styles.back} />
      </View>

      <View style={styles.body}>
        <WebView
          source={{ uri: url }}
          onLoadEnd={() => setLoading(false)}
          startInLoadingState={false}
          style={styles.web}
        />
        {loading ? (
          <View style={styles.spinner} pointerEvents="none">
            <ActivityIndicator size="large" color={theme.colors.primary} />
          </View>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 10,
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '600' },
  body: { flex: 1 },
  web: { flex: 1 },
  spinner: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
});
