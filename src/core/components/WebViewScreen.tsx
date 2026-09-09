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
import { SystemBars } from 'react-native-edge-to-edge';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { WebView } from 'react-native-webview';

import { useTheme } from '@core/theme';

import { Touchable } from './Touchable';

interface WebViewParams {
  title?: string;
  url: string;
}

// Documents (PDF / Office) can't be shown by a bare WebView reliably: Android's system
// WebView can't render a PDF at all (it just spins), and iOS's WKWebView only renders one
// when the server sends `Content-Type: application/pdf` — our S3 files come back as
// octet-stream, so it dumps the raw bytes as text instead. So route every document through
// Google's document viewer, which renders it regardless of platform or Content-Type. Plain
// web pages / images still load directly on both.
// ⚠️ The viewer fetches the file SERVER-SIDE, so the URL must be publicly reachable — an
// auth'd or short-lived signed URL won't render (offer a download in that case instead).
const GVIEW = 'https://docs.google.com/viewer?embedded=true&url=';
const toViewableUrl = (url: string): string => {
  const path = (url.split('?')[0] ?? '').toLowerCase();
  const isDoc = /\.(pdf|docx?|pptx?|xlsx?)$/.test(path);
  return isDoc ? `${GVIEW}${encodeURIComponent(url)}` : url;
};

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

  // This screen sits on a white surface → dark status-bar content. The centralized
  // syncStatusBar (onStateChange) mis-times this on iOS when pushed over a plum
  // screen (the bar's content stays light/invisible), so force it on focus here.
  // The return route's bar is reset by syncStatusBar when we navigate back.
  useFocusEffect(
    useCallback(() => {
      SystemBars.setStyle({ statusBar: 'dark' });
    }, []),
  );

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 12,
            backgroundColor: theme.colors.surface,
            borderBottomColor: theme.colors.border,
          },
        ]}
      >
        <Touchable
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
          hitSlop={8}
          style={[styles.back, { borderColor: theme.colors.border, borderRadius: theme.radii.md }]}
        >
          <BackIcon color={theme.colors.textMuted} />
        </Touchable>
        <Text
          style={[
            styles.title,
            { color: theme.colors.text, fontFamily: theme.typography.fontFamilySerif },
          ]}
          numberOfLines={1}
        >
          {title ?? ''}
        </Text>
      </View>

      <View style={styles.body}>
        <WebView
          source={{ uri: toViewableUrl(url) }}
          onLoadEnd={() => setLoading(false)}
          // Clear the spinner on failure too, so a file that can't load never spins forever.
          onError={() => setLoading(false)}
          onHttpError={() => setLoading(false)}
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
    gap: 12,
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  back: { width: 36, height: 36, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'left', fontSize: 23, lineHeight: 26 },
  body: { flex: 1 },
  web: { flex: 1 },
  spinner: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
});
