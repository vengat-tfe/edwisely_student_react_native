// Full-screen document preview. Renders the real attached file: images inline,
// PDFs natively (react-native-pdf — same engine on iOS + Android, no Google viewer).
// The PDF is downloaded to a local file first (fast, avoids the S3-fetch latency the
// old Google gview hung on). "Download" opens the file externally. Falls back to a
// placeholder for unsaved attachments and for non-PDF/non-image types. (BG: doc preview)
import { useEffect, useRef, useState } from 'react';
import { BackHandler, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as FileSystem from 'expo-file-system';
import Pdf from 'react-native-pdf';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Skeleton, Touchable } from '@core/components';
import { showToast } from '@core/utils';

import { downloadAndSaveFile, mimeForName, saveLocalFile } from '../download';
import { Icon } from '../Icons';
import { FONTS, ST, T, TEAL } from '../theme';
import { SolidButton } from './form';

const isUrl = (s: string): boolean => /^https?:\/\//.test(s);
const extOf = (s: string): string => ((s.split('?')[0] ?? '').split('.').pop() ?? '').toLowerCase();
const isImageExt = (e: string): boolean =>
  ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic'].includes(e);
const nameOf = (s: string): string => (isUrl(s) ? (s.split('/').pop()?.split('?')[0] ?? s) : s);
// A safe local filename for the cached download (strip query + non-filename chars).
const cacheNameFor = (s: string): string =>
  'preview-' + (nameOf(s).replace(/[^\w.-]+/g, '_') || 'doc.pdf');
// Inset around the rendered PDF inside its frame, on all four sides.
const PDF_PAD = 12;

export const DocPreview = ({
  file,
  onClose,
}: {
  file: string | null;
  onClose: () => void;
}): JSX.Element | null => {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [slow, setSlow] = useState(false);
  const [localUri, setLocalUri] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Measured size of the page area. Android's PDF renderer needs explicit width/height —
  // with only flex it lays out just the first page of a multi-page document.
  const [pageSize, setPageSize] = useState({ w: 0, h: 0 });
  // The "taking a while" fallback timer. Kept in a ref so onLoadComplete/onError can
  // cancel it — otherwise it fires 8s after open and covers an already-rendered PDF.
  const slowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearSlowTimer = (): void => {
    if (slowTimer.current) {
      clearTimeout(slowTimer.current);
      slowTimer.current = null;
    }
  };
  const url = !!file && isUrl(file);
  const ext = file ? extOf(file) : '';
  const image = url && isImageExt(ext);
  const pdf = url && ext === 'pdf';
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
  // Download the PDF to a local file first, then render it natively. This is fast and
  // reliable (no Google viewer fetching S3 server-side, no CORS/auth hang). An 8s safety
  // timeout still surfaces the "Open externally" fallback if the network is unusable.
  useEffect(() => {
    if (!file || !pdf) return;
    let cancelled = false;
    setLoading(true);
    setSlow(false);
    setLocalUri(null);
    clearSlowTimer();
    // Fallback only if the DOWNLOAD itself stalls. Once bytes are local, the native
    // renderer is near-instant and onLoadComplete clears this timer.
    slowTimer.current = setTimeout(() => {
      if (!cancelled) {
        setLoading(false);
        setSlow(true);
      }
    }, 8000);
    (async () => {
      try {
        const dl = await FileSystem.downloadAsync(
          file,
          FileSystem.cacheDirectory + cacheNameFor(file),
        );
        if (!cancelled) setLocalUri(dl.uri);
      } catch {
        if (!cancelled) {
          clearSlowTimer();
          setLoading(false);
          setSlow(true);
        }
      }
    })();
    return () => {
      cancelled = true;
      clearSlowTimer();
    };
  }, [file, pdf]);
  // Save the attachment to a real device location (Android: chosen folder / Downloads,
  // iOS: Save to Files) — never open a browser. Reuses the already-downloaded local PDF
  // when present so it doesn't fetch twice.
  const onDownload = async (): Promise<void> => {
    if (!file || !url) {
      showToast('Available after the attachment finishes uploading');
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      const name = nameOf(file);
      const mime = mimeForName(name);
      const res = localUri
        ? await saveLocalFile(localUri, name, mime)
        : await downloadAndSaveFile(file, name, mime);
      // Only claim success on a confirmed Android save. iOS ('shared') hands off to the
      // share sheet with no outcome signal, so we don't show a misleading "Saved".
      if (res === 'saved') showToast('Saved to your device');
      else if (res === false) showToast('Download was cancelled');
    } catch {
      showToast('Could not save the file');
    } finally {
      setSaving(false);
    }
  };

  if (!file) return null;
  const badge = (ext || 'file').slice(0, 4).toUpperCase();

  return (
    // Absolute-fill JS overlay instead of a root RN <Modal>. A tall bottom sheet built
    // from plain Views — NOT a <Pressable> wrapping the PDF: on Android a parent Pressable
    // swallows the vertical drag so the PDF can't scroll past page 1. Tap-to-dismiss lives
    // only on the dim strip ABOVE the sheet.
    <View style={styles.overlayRoot}>
      <View style={styles.backdrop}>
        <Pressable style={styles.dismissArea} onPress={onClose} />
        <View style={styles.sheet}>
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

          <View
            style={styles.page}
            onLayout={(e) => {
              const { width, height } = e.nativeEvent.layout;
              setPageSize((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
            }}
          >
            {!url ? (
              <View style={styles.placeholder}>
                <Icon.docs size={40} color={T.line} />
                <Text style={styles.pageText}>
                  This file will be viewable once the attachment finishes uploading.
                </Text>
              </View>
            ) : image ? (
              <Image source={{ uri: file }} style={styles.fill} resizeMode="contain" />
            ) : pdf ? (
              localUri && pageSize.w > PDF_PAD * 2 ? (
                <Pdf
                  source={{ uri: localUri, cache: true }}
                  onLoadComplete={() => {
                    clearSlowTimer();
                    setLoading(false);
                    setSlow(false);
                  }}
                  onError={() => {
                    clearSlowTimer();
                    setLoading(false);
                    setSlow(true);
                  }}
                  trustAllCerts={false}
                  // Show every page, scrollable, on BOTH platforms. Do NOT set
                  // fitPolicy={0} (fit-width): on Android that renders only the first page
                  // of a multi-page PDF in a fixed-height box. Default fit keeps all pages.
                  horizontal={false}
                  enablePaging={false}
                  // Perf only — safe, doesn't affect paging/layout.
                  enableAnnotationRendering={false}
                  spacing={8}
                  // Explicit width/height — Android renders only page 1 without them.
                  // Inset by PDF_PAD on every side (margin) so the page doesn't touch the
                  // frame — works without changing the parent's alignment.
                  style={{
                    width: pageSize.w - PDF_PAD * 2,
                    height: pageSize.h - PDF_PAD * 2,
                    margin: PDF_PAD,
                    backgroundColor: '#fff',
                  }}
                />
              ) : null
            ) : (
              // Non-PDF, non-image (e.g. .doc/.xls) — can't render inline on either platform.
              <View style={styles.placeholder}>
                <Icon.docs size={40} color={T.line} />
                <Text style={styles.pageText}>
                  Preview isn’t available for this file type. Tap Download to open it.
                </Text>
              </View>
            )}
            {pdf && loading && !slow ? <PageSkeleton /> : null}
            {pdf && slow ? (
              <View style={[styles.loading, styles.slowOverlay]}>
                <Icon.docs size={36} color={T.line} />
                <Text style={styles.pageText}>
                  Preview is taking a while. Tap Download to open it in your browser.
                </Text>
              </View>
            ) : null}
          </View>

          <View style={[styles.actions, { paddingBottom: insets.bottom + 14 }]}>
            <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>Close</Text>
            </Touchable>
            <View style={{ flex: 1 }}>
              <SolidButton
                label={saving ? 'Saving…' : 'Download'}
                tone={TEAL}
                disabled={saving}
                onPress={onDownload}
                leadingIcon={Icon.arrowDown}
                height={42}
                fontSize={13}
              />
            </View>
          </View>
        </View>
      </View>
    </View>
  );
};

// A document-page-shaped shimmer shown while the PDF downloads/renders — a title bar,
// a subtitle, then paragraph lines (last line short), mirroring a real page so there's
// no jarring blank/spinner. Covers the page area (white) until onLoadComplete.
const SKEL_LINES = ['100%', '94%', '97%', '88%', '92%', '70%'] as const;
const PageSkeleton = (): JSX.Element => (
  <View style={styles.skel} pointerEvents="none">
    <Skeleton width="58%" height={18} radius={5} color={T.surfaceAlt} />
    <Skeleton width="38%" height={11} radius={4} color={T.surfaceAlt} style={{ marginTop: 9 }} />
    <View style={styles.skelGap} />
    {SKEL_LINES.map((w, i) => (
      <Skeleton
        key={i}
        width={w}
        height={9}
        radius={3}
        color={T.surfaceAlt}
        style={{ marginTop: i === 0 ? 0 : 9 }}
      />
    ))}
    <View style={styles.skelGap} />
    {SKEL_LINES.slice(0, 4).map((w, i) => (
      <Skeleton
        key={`b${i}`}
        width={w}
        height={9}
        radius={3}
        color={T.surfaceAlt}
        style={{ marginTop: i === 0 ? 0 : 9 }}
      />
    ))}
  </View>
);

const styles = StyleSheet.create({
  overlayRoot: { ...StyleSheet.absoluteFillObject, zIndex: 100 },
  skel: { ...StyleSheet.absoluteFillObject, backgroundColor: '#fff', padding: 18 },
  skelGap: { height: 16 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(18,16,14,0.55)',
    justifyContent: 'flex-end',
  },
  // Tap-to-dismiss strip above the sheet (the only Pressable — keeps gestures off the PDF).
  dismissArea: { flex: 1, minHeight: 40 },
  sheet: {
    height: '92%',
    backgroundColor: T.surface,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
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
    flex: 1,
    backgroundColor: '#fff',
    margin: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    overflow: 'hidden',
  },
  fill: { flex: 1, backgroundColor: '#fff' },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  loading: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  slowOverlay: { backgroundColor: '#fff', gap: 10, paddingHorizontal: 24 },
  pageText: { fontSize: 12.5, color: T.muted, textAlign: 'center', lineHeight: 19 },
  actions: { flexDirection: 'row', gap: 8, paddingHorizontal: 14 },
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
