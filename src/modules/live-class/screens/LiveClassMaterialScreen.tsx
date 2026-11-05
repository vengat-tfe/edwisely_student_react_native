// Material previewer (§6.2) — a stack screen, so back / swipe-back work natively on both platforms.
//   • images                → <Image contain>
//   • PDF                   → downloaded to cache, rendered via react-native-pdf
//   • Word / PowerPoint     → Office web viewer (view.officeapps.live.com) in a WebView
//   • Excel / CSV / ODS     → read on the device with SheetJS, one table per sheet (QA #35: both
//                             online viewers — Office embed and Google gview — failed on iOS +
//                             Android; this is what the web does too). See components/SheetPreview.
//   • anything else         → "Open externally" fallback
// Download is always offered (§6.2). Same approach as course/MaterialViewer + subjective/FileViewer.
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Linking, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import * as FileSystem from 'expo-file-system';
import Pdf from 'react-native-pdf';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { Touchable } from '@core/components';
import { downloadToDevice, ensureOnline, showToast } from '@core/utils';

import { SheetPreview } from '../components/SheetPreview';
import { Icon } from '../Icons';
import { C, FONTS, T } from '../theme';
import type { LiveClassStackParamList } from '../types';
import { extOf, fileNameOf } from '../utils';

type Route = RouteProp<LiveClassStackParamList, 'LiveClassMaterial'>;

const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'heic'];
const OFFICE_EXTS = ['doc', 'docx', 'ppt', 'pptx'];
const SHEET_EXTS = ['xls', 'xlsx', 'csv', 'ods'];
// react-native-pdf on Android needs explicit width/height; inset the page inside its frame.
const PDF_PAD = 10;

const cacheNameFor = (url: string): string =>
  'lc-preview-' + (fileNameOf(url).replace(/[^\w.-]+/g, '_') || 'file.pdf');

export const LiveClassMaterialScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const { params } = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const url = params.url;
  const name = fileNameOf(url);
  const ext = extOf(url);
  const isImage = IMAGE_EXTS.includes(ext);
  const isPdf = ext === 'pdf';
  const isOffice = OFFICE_EXTS.includes(ext);
  const isSheet = SHEET_EXTS.includes(ext);

  const [pdfLocal, setPdfLocal] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState(false);
  const [pageSize, setPageSize] = useState({ w: 0, h: 0 });
  // The web viewer / sheet reader failed to load the file → show the "Open externally" fallback.
  const [webError, setWebError] = useState(false);

  useEffect(() => {
    if (!isPdf) return undefined;
    let cancelled = false;
    setPdfLocal(null);
    setPdfError(false);
    FileSystem.downloadAsync(url, FileSystem.cacheDirectory + cacheNameFor(url))
      .then((dl) => {
        if (!cancelled) setPdfLocal(dl.uri);
      })
      .catch(() => {
        if (!cancelled) setPdfError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [url, isPdf]);

  // Stable WebView source — an inline object reloads the page on every re-render.
  const webSource = useMemo(
    () => ({
      uri: `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`,
    }),
    [url],
  );

  const openExternally = (): void => {
    void Linking.openURL(url).catch(() => showToast('Couldn’t open the file. Please try again.'));
  };

  const download = (): void => {
    if (!ensureOnline()) return;
    showToast('Downloading…');
    downloadToDevice({ url, filename: name }).catch(() =>
      showToast('Download failed. Please try again.'),
    );
  };

  const body = ((): JSX.Element => {
    if (isImage) return <Image source={{ uri: url }} style={styles.fill} resizeMode="contain" />;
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
              style={{
                width: pageSize.w - PDF_PAD * 2,
                height: pageSize.h - PDF_PAD * 2,
                margin: PDF_PAD,
                backgroundColor: '#fff',
              }}
            />
          ) : (
            <View style={styles.center}>
              <ActivityIndicator color={C.plum.solid} />
            </View>
          )}
        </View>
      );
    }
    if (isSheet) {
      if (webError) {
        return (
          <Fallback label="We couldn’t load a preview of this file." onOpen={openExternally} />
        );
      }
      return <SheetPreview url={url} onError={() => setWebError(true)} />;
    }
    if (isOffice) {
      if (webError) {
        return (
          <Fallback label="We couldn’t load a preview of this file." onOpen={openExternally} />
        );
      }
      return (
        <WebView
          source={webSource}
          style={styles.fill}
          onError={() => setWebError(true)}
          onHttpError={() => setWebError(true)}
          startInLoadingState
          renderLoading={() => (
            <View style={[styles.center, StyleSheet.absoluteFillObject]}>
              <ActivityIndicator color={C.plum.solid} />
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
        <Touchable
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
          style={styles.iconBtn}
        >
          <Icon.chevronLeft size={16} color={T.ink} />
        </Touchable>
        <Text style={styles.title} numberOfLines={1}>
          {name}
        </Text>
        <Touchable accessibilityLabel="Download" onPress={download} style={styles.iconBtn}>
          <Icon.download size={16} color={T.muted} />
        </Touchable>
        <Touchable
          accessibilityLabel="Open externally"
          onPress={openExternally}
          style={styles.iconBtn}
        >
          <Icon.external size={16} color={T.muted} />
        </Touchable>
      </View>
      <View style={[styles.body, { paddingBottom: insets.bottom }]}>{body}</View>
    </View>
  );
};

const Fallback = ({ label, onOpen }: { label: string; onOpen: () => void }): JSX.Element => (
  <View style={[styles.center, styles.fallback]}>
    <Text style={styles.fbText}>{label}</Text>
    <Touchable accessibilityLabel="Open externally" onPress={onOpen} style={styles.fbBtn}>
      <Icon.external size={15} color="#fff" />
      <Text style={styles.fbBtnText}>Open externally</Text>
    </Touchable>
  </View>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.surface },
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
  fallback: { gap: 14, paddingHorizontal: 24 },
  fbText: { fontSize: 13, color: T.muted, textAlign: 'center', lineHeight: 20 },
  fbBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 16,
    height: 42,
    borderRadius: 10,
    backgroundColor: C.plum.solid,
  },
  fbBtnText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: '#fff' },
});
