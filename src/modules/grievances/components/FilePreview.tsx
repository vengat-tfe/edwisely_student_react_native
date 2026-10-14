// In-app preview of a freshly-picked (LOCAL file://) supporting file, so the student can check
// it before submitting. Overlay, not a root RN Modal (renders consistently over
// react-native-screens and keeps the global toast/loader hosts above it).
//   • images → shown inline (contain)
//   • PDFs   → react-native-pdf, native on both platforms
//   • Word / Excel / PowerPoint → no reliable local in-app renderer, so "Open externally"
//     hands the file to the OS (share sheet).
// ⚠️ PLATFORM: external open is the share sheet on iOS and the app chooser on Android — the
// wording/targets differ per OS, and neither shows an in-app preview of Office files.
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Sharing from 'expo-sharing';
import Pdf from 'react-native-pdf';

import { Touchable } from '@core/components';
import { showToast } from '@core/utils';

import { Icon } from '../Icons';
import type { PickedFile } from '../pickers';
import { C, FONTS, T } from '../theme';

// react-native-pdf on Android needs explicit width/height; inset the page inside its frame.
const PDF_PAD = 10;

export const FilePreview = ({
  file,
  onClose,
}: {
  file: PickedFile | null;
  onClose: () => void;
}): JSX.Element | null => {
  const insets = useSafeAreaInsets();
  const [pdfError, setPdfError] = useState(false);
  const [pageSize, setPageSize] = useState({ w: 0, h: 0 });

  // ⚠️ PLATFORM: Android hardware back closes the preview; no-op on iOS. Declared above the
  // early return so hook order stays stable.
  useEffect(() => {
    if (!file || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [file, onClose]);

  useEffect(() => setPdfError(false), [file]);

  if (!file) return null;

  const isImage = file.mimeType.startsWith('image/');
  const isPdf = file.mimeType === 'application/pdf';

  const openExternally = async (): Promise<void> => {
    try {
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, { mimeType: file.mimeType });
      } else {
        showToast('Can’t open this file on this device.');
      }
    } catch {
      showToast('Couldn’t open the file. Please try again.');
    }
  };

  const body = ((): JSX.Element => {
    if (isImage) {
      return <Image source={{ uri: file.uri }} style={styles.fill} resizeMode="contain" />;
    }
    if (isPdf && !pdfError) {
      return (
        <View
          style={styles.pdfFrame}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            setPageSize((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
          }}
        >
          {pageSize.w > PDF_PAD * 2 ? (
            <Pdf
              source={{ uri: file.uri, cache: true }}
              onError={() => setPdfError(true)}
              horizontal={false}
              enablePaging={false}
              enableAnnotationRendering={false}
              spacing={8}
              // Explicit width/height — Android renders only page 1 without them.
              style={{
                width: pageSize.w - PDF_PAD * 2,
                height: pageSize.h - PDF_PAD * 2,
                margin: PDF_PAD,
                backgroundColor: '#FFFFFF',
              }}
            />
          ) : (
            <View style={styles.center}>
              <ActivityIndicator color={C.accent} />
            </View>
          )}
        </View>
      );
    }
    return (
      <View style={[styles.center, { padding: 28, gap: 14 }]}>
        <Icon.docs size={44} color={T.line} />
        <Text style={styles.fbText}>
          {isPdf
            ? 'We couldn’t load this PDF.'
            : 'This file type can’t be previewed here. Open it in another app to check it.'}
        </Text>
        <Touchable
          accessibilityLabel="Open externally"
          onPress={() => void openExternally()}
          style={styles.fbBtn}
        >
          <Icon.upRight size={15} color="#FFFFFF" />
          <Text style={styles.fbBtnText}>Open externally</Text>
        </Touchable>
      </View>
    );
  })();

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.head}>
        <Touchable accessibilityLabel="Close preview" onPress={onClose} style={styles.iconBtn}>
          <Icon.chevL size={16} color={T.ink} />
        </Touchable>
        <Text style={styles.title} numberOfLines={1}>
          {file.name}
        </Text>
        <Touchable
          accessibilityLabel="Open externally"
          onPress={() => void openExternally()}
          style={styles.iconBtn}
        >
          <Icon.upRight size={16} color={T.muted} />
        </Touchable>
      </View>
      <View style={styles.body}>{body}</View>
    </View>
  );
};

const styles = StyleSheet.create({
  // Opaque full-screen overlay; zIndex keeps it above the form and the category sheet.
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
  title: { flex: 1, fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  body: { flex: 1, backgroundColor: T.surfaceAlt },
  fill: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pdfFrame: { flex: 1, backgroundColor: '#FFFFFF' },
  fbText: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.muted,
    textAlign: 'center',
    lineHeight: 20,
  },
  fbBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 16,
    height: 42,
    borderRadius: 10,
    backgroundColor: C.accent,
  },
  fbBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: '#FFFFFF' },
});
