// Full-screen document preview. Renders the real attached file: images inline,
// PDFs/other docs in an in-app WebView. "Download" opens the file externally.
// Falls back to a placeholder only when there's no real URL yet (unsaved attachment).
import { useState } from 'react';
import { Image, Linking, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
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
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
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
                onLoadEnd={() => setLoading(false)}
                onError={() => setLoading(false)}
                originWhitelist={['*']}
                style={styles.fill}
              />
            )}
            {url && !image && loading ? (
              <View style={styles.loading} pointerEvents="none">
                <Text style={styles.pageText}>Loading…</Text>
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
    </Modal>
  );
};

const styles = StyleSheet.create({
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
