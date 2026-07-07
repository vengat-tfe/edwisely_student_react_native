// One in-app file viewer for the whole subjective flow — opens ANY uploaded file in a
// single screen with a back button, instead of bouncing to the OS share sheet (during
// the test) or the browser (from Results, where a raw URL rendered as plain text).
//
// Handles both LOCAL freshly-picked files (file:// — test-time previews) and REMOTE
// URLs (https — Results answer files):
//   • images (png/jpg/…) → rendered inline (contain)
//   • PDFs               → react-native-pdf (remote is downloaded to cache first, which
//                          is fast + reliable and sidesteps content-type issues)
//   • office docs        → Google Docs viewer in a WebView (remote only)
//   • anything else      → placeholder + "Open externally" (share sheet / browser)
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  Linking,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import Pdf from 'react-native-pdf';
import { WebView } from 'react-native-webview';

import { Touchable } from '@core/components';
import { showToast } from '@core/utils';

import { Icon } from './Icons';
import { FONTS, PRIMARY, T } from './theme';

const IMAGE_EXTS = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'bmp'];
const isRemote = (s: string): boolean => /^https?:\/\//i.test(s);
const extOf = (s: string): string => ((s.split('?')[0] ?? '').split('.').pop() ?? '').toLowerCase();
const baseName = (s: string): string => (s.split('?')[0] ?? '').split('/').pop() || 'file';
// A safe local filename for the cached remote download (strip query + odd chars).
const cacheNameFor = (s: string): string =>
  'sv-preview-' + (baseName(s).replace(/[^\w.-]+/g, '_') || 'file.pdf');
// react-native-pdf on Android needs explicit width/height; inset the page inside its frame.
const PDF_PAD = 10;

export const FileViewer = ({
  uri,
  name,
  onClose,
}: {
  /** file:// (local pick) or https:// (remote result). null = closed. */
  uri: string | null;
  /** Original filename, used for the title + type detection (URLs often lack an ext). */
  name?: string;
  onClose: () => void;
}): JSX.Element | null => {
  const insets = useSafeAreaInsets();
  const [pdfLocal, setPdfLocal] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState(false);
  const [pageSize, setPageSize] = useState({ w: 0, h: 0 });

  const ext = uri ? extOf(name || uri) : '';
  const remote = uri ? isRemote(uri) : false;
  const isImage = IMAGE_EXTS.includes(ext);
  const isPdf = ext === 'pdf';
  // Office docs only render via Google's viewer, which needs a public URL.
  const isWebDoc = remote && !isImage && !isPdf;
  const title = name || (uri ? baseName(uri) : 'File');

  // ⚠️ PLATFORM: Android hardware back closes the viewer; no-op on iOS. Hook above the
  // early return so hook order stays stable.
  useEffect(() => {
    if (!uri || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [uri, onClose]);

  // Remote PDF → download to a local file first, then render natively (fast + reliable;
  // avoids the browser's raw-text render and any content-type mismatch). Local PDF renders
  // straight from its file:// uri.
  useEffect(() => {
    if (!uri || !isPdf) {
      setPdfLocal(null);
      setPdfError(false);
      return;
    }
    if (!remote) {
      setPdfLocal(uri);
      setPdfError(false);
      return;
    }
    let cancelled = false;
    setPdfLocal(null);
    setPdfError(false);
    (async () => {
      try {
        const dl = await FileSystem.downloadAsync(
          uri,
          FileSystem.cacheDirectory + cacheNameFor(uri),
        );
        if (!cancelled) setPdfLocal(dl.uri);
      } catch {
        if (!cancelled) setPdfError(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [uri, isPdf, remote]);

  if (!uri) return null;

  const openExternally = async (): Promise<void> => {
    try {
      if (remote) {
        await Linking.openURL(uri);
      } else if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri);
      } else {
        showToast('Can’t open this file on this device.');
      }
    } catch {
      showToast('Couldn’t open the file. Please try again.');
    }
  };

  const body = ((): JSX.Element => {
    if (isImage) {
      return <Image source={{ uri }} style={styles.fill} resizeMode="contain" />;
    }
    if (isPdf) {
      if (pdfError) return <Fallback label="We couldn’t load this PDF." onOpen={openExternally} />;
      return (
        <View
          style={styles.pdfFrame}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            setPageSize((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
          }}
        >
          {pdfLocal && pageSize.w > PDF_PAD * 2 ? (
            <Pdf
              source={{ uri: pdfLocal, cache: true }}
              onError={() => setPdfError(true)}
              trustAllCerts={false}
              horizontal={false}
              enablePaging={false}
              enableAnnotationRendering={false}
              spacing={8}
              // Explicit width/height — Android renders only page 1 without them.
              style={{
                width: pageSize.w - PDF_PAD * 2,
                height: pageSize.h - PDF_PAD * 2,
                margin: PDF_PAD,
                backgroundColor: '#fff',
              }}
            />
          ) : (
            <View style={styles.center}>
              <ActivityIndicator color={PRIMARY.solid} />
            </View>
          )}
        </View>
      );
    }
    if (isWebDoc) {
      const viewer = `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(uri)}`;
      return (
        <WebView
          source={{ uri: viewer }}
          style={styles.fill}
          startInLoadingState
          renderLoading={() => (
            <View style={[styles.center, StyleSheet.absoluteFillObject]}>
              <ActivityIndicator color={PRIMARY.solid} />
            </View>
          )}
        />
      );
    }
    return <Fallback label="Preview isn’t available for this file type." onOpen={openExternally} />;
  })();

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.head}>
        <Touchable accessibilityLabel="Back" onPress={onClose} style={styles.iconBtn}>
          <Icon.back size={16} color={T.ink} />
        </Touchable>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Touchable
          accessibilityLabel="Open externally"
          onPress={openExternally}
          style={styles.iconBtn}
        >
          <Icon.upRight size={16} color={T.muted} />
        </Touchable>
      </View>
      <View style={styles.body}>{body}</View>
    </View>
  );
};

const Fallback = ({ label, onOpen }: { label: string; onOpen: () => void }): JSX.Element => (
  <View style={[styles.center, { padding: 28, gap: 14 }]}>
    <Icon.docs size={44} color={T.line} />
    <Text style={styles.fbText}>{label}</Text>
    <Touchable accessibilityLabel="Open externally" onPress={onOpen} style={styles.fbBtn}>
      <Icon.upRight size={15} color="#fff" />
      <Text style={styles.fbBtnText}>Open externally</Text>
    </Touchable>
  </View>
);

const styles = StyleSheet.create({
  // Opaque full-screen overlay (not a root RN Modal — renders consistently over
  // react-native-screens). zIndex keeps it above the test/results content.
  root: { ...StyleSheet.absoluteFillObject, backgroundColor: T.surface, zIndex: 200 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1, fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  body: { flex: 1, backgroundColor: T.surfaceAlt },
  fill: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pdfFrame: { flex: 1, backgroundColor: '#fff' },
  fbText: { fontSize: 13, color: T.muted, textAlign: 'center', lineHeight: 20 },
  fbBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 16,
    height: 42,
    borderRadius: 10,
    backgroundColor: PRIMARY.solid,
  },
  fbBtnText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: '#fff' },
});
