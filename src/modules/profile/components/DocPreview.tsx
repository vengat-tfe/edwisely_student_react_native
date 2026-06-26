// Full-screen document preview. Renders the real attached file: images inline,
// PDFs/other docs in an in-app WebView. "Download" opens the file externally.
// Falls back to a placeholder only when there's no real URL yet (unsaved attachment).
import { useEffect, useState } from 'react';
import {
  BackHandler,
  Image,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';

import { Touchable } from '@core/components';
import { showToast } from '@core/utils';

import { Icon } from '../Icons';
import { FONTS, ST, T, TEAL } from '../theme';
import { SolidButton } from './form';

const isUrl = (s: string): boolean => /^https?:\/\//.test(s);
const extOf = (s: string): string => ((s.split('?')[0] ?? '').split('.').pop() ?? '').toLowerCase();
const isImageExt = (e: string): boolean =>
  ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic'].includes(e);
const nameOf = (s: string): string => (isUrl(s) ? (s.split('/').pop()?.split('?')[0] ?? s) : s);

export const DocPreview = ({
  file,
  onClose,
}: {
  file: string | null;
  onClose: () => void;
}): JSX.Element | null => {
  const [loading, setLoading] = useState(true);
  const [slow, setSlow] = useState(false);
  // ⚠️ PLATFORM: Android hardware back closes the preview; no-op on iOS. Hook stays
  // above the early return so hook order is stable.
  useEffect(() => {
    if (!file || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [file, onClose]);
  // Anti-stuck: the Android Google-viewer (and a slow/unreachable S3 URL) can spin
  // forever. After 8s, stop the spinner and surface the "Open externally" fallback.
  useEffect(() => {
    if (!file) return;
    setLoading(true);
    setSlow(false);
    const t = setTimeout(() => {
      setLoading(false);
      setSlow(true);
    }, 8000);
    return () => clearTimeout(t);
  }, [file]);
  if (!file) return null;
  const url = isUrl(file);
  const ext = extOf(file);
  const image = url && isImageExt(ext);
  const badge = (ext || 'file').slice(0, 4).toUpperCase();
  // Android WebView can't render a raw PDF (it triggers a download and never loads).
  // Wrap it in Google's viewer so it renders inline; iOS shows the PDF natively.
  const docUri =
    Platform.OS === 'android'
      ? `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(file)}`
      : file;

  return (
    // Absolute-fill JS overlay instead of a root RN <Modal>.
    <View style={styles.overlayRoot}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card}>
          <View style={styles.head}>
            <View style={styles.pdfBadge}>
              <Text style={styles.pdfBadgeText}>{badge}</Text>
            </View>
            <Text style={styles.fileName} numberOfLines={1}>
              {nameOf(file)}
            </Text>
            <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.iconBtn}>
              <Icon.x size={14} color={T.muted} />
            </Touchable>
          </View>

          <View style={styles.page}>
            {!url ? (
              <View style={styles.placeholder}>
                <Icon.docs size={40} color={T.line} />
                <Text style={styles.pageText}>
                  This file will be viewable once the attachment finishes uploading.
                </Text>
              </View>
            ) : image ? (
              <Image source={{ uri: file }} style={styles.fill} resizeMode="contain" />
            ) : (
              <WebView
                source={{ uri: docUri }}
                onLoadEnd={() => {
                  setLoading(false);
                  setSlow(false);
                }}
                onError={() => {
                  setLoading(false);
                  setSlow(true);
                }}
                originWhitelist={['*']}
                startInLoadingState
                style={styles.fill}
              />
            )}
            {url && !image && loading ? (
              <View style={styles.loading} pointerEvents="none">
                <Text style={styles.pageText}>Loading…</Text>
              </View>
            ) : null}
            {url && !image && slow ? (
              <View style={[styles.loading, styles.slowOverlay]}>
                <Icon.docs size={36} color={T.line} />
                <Text style={styles.pageText}>
                  Preview is taking a while. Tap Download to open it in your browser.
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.actions}>
            <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>Close</Text>
            </Touchable>
            <View style={{ flex: 1 }}>
              <SolidButton
                label="Download"
                tone={TEAL}
                onPress={() => {
                  if (url) void Linking.openURL(file);
                  else showToast('Available after the attachment finishes uploading');
                }}
                leadingIcon={Icon.arrowDown}
                height={42}
                fontSize={13}
              />
            </View>
          </View>
        </Pressable>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  overlayRoot: { ...StyleSheet.absoluteFillObject, zIndex: 100 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(18,16,14,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: T.surface,
    borderRadius: 16,
    overflow: 'hidden',
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  pdfBadge: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: ST.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pdfBadgeText: { fontSize: 7.5, fontFamily: FONTS.monoBold, color: ST.danger },
  fileName: { flex: 1, fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink },
  iconBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  page: {
    backgroundColor: '#fff',
    margin: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    height: 320,
    overflow: 'hidden',
  },
  fill: { flex: 1, backgroundColor: '#fff' },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  loading: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  slowOverlay: { backgroundColor: '#fff', gap: 10, paddingHorizontal: 24 },
  pageText: { fontSize: 12.5, color: T.muted, textAlign: 'center', lineHeight: 19 },
  actions: { flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingBottom: 14 },
  closeBtn: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
});
