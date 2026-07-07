// Full-screen material viewer — prototype chrome around REAL files (S3 file_url):
//   • images (png/jpg/…)  → <Image contain>
//   • PDFs                → downloaded to cache, rendered via react-native-pdf
//                           (Android renders only page 1 without explicit sizing)
//   • video               → WebView (HTML5 player)
//   • office docs/other   → Google Docs viewer in a WebView, with an external-open
//                           fallback (pattern mirrors subjective/FileViewer.tsx)
// "Mark done" is local-only — there's no material-progress API yet (⚠️ MOCK, approved).
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, StyleSheet, Text, View } from 'react-native';
import * as FileSystem from 'expo-file-system';
import Pdf from 'react-native-pdf';
import { WebView } from 'react-native-webview';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { DialogHost, ToastHost, Touchable } from '@core/components';
import { ensureOnline, showToast } from '@core/utils';

import { Icon } from '../Icons';
import { FONTS, T, type Tone } from '../theme';
import type { CoMaterial } from '../types';
import { GhostButton, SolidButton } from './atoms';

const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'heic'];
const VIDEO_EXTS = ['mp4', 'mov', 'webm', 'm4v', '3gp', 'mkv'];
// react-native-pdf on Android needs explicit width/height; inset the page inside its frame.
const PDF_PAD = 10;

const extOf = (m: CoMaterial): string => {
  const ft = (m.file_type ?? '').toLowerCase().trim();
  if (ft) return ft;
  const clean = (m.file_url ?? '').split(/[?#]/)[0] ?? '';
  const dot = clean.lastIndexOf('.');
  return dot >= 0 ? clean.slice(dot + 1).toLowerCase() : '';
};
const cacheNameFor = (url: string): string => {
  const base = (url.split(/[?#]/)[0] ?? '').split('/').pop() ?? 'file.pdf';
  return 'course-material-' + (base.replace(/[^\w.-]+/g, '_') || 'file.pdf');
};

export const MaterialViewer = ({
  material: m,
  tone,
  insets,
  onClose,
}: {
  material: CoMaterial;
  tone: Tone;
  // Real device insets, passed from the parent (a Modal is a separate native root
  // where reading insets returns 0).
  insets: EdgeInsets;
  onClose: () => void;
}): JSX.Element => {
  const [pdfLocal, setPdfLocal] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [pageSize, setPageSize] = useState({ w: 0, h: 0 });
  // No material-progress API yet — "Mark done" is a local visual state (⚠️ MOCK).
  const [done, setDone] = useState(false);

  const ext = extOf(m);
  const isImage = IMAGE_EXTS.includes(ext);
  const isPdf = ext === 'pdf';
  const isVideo = VIDEO_EXTS.includes(ext) || ext.includes('video');
  const url = m.file_url;

  const meta = [
    (m.file_type ?? 'file').toUpperCase(),
    m.readtime ? `${m.readtime} min` : null,
    m.faculty_name?.trim() || null,
  ]
    .filter(Boolean)
    .join(' · ');
  const HIcon = isVideo ? Icon.play : isPdf ? Icon.book : Icon.docs;

  // Remote PDF → download to cache first, then render natively (reliable on both
  // platforms; avoids content-type mismatches).
  useEffect(() => {
    if (!isPdf || !url) {
      setPdfLocal(null);
      setPdfError(false);
      return;
    }
    let cancelled = false;
    setPdfLocal(null);
    setPdfError(false);
    (async () => {
      try {
        const dl = await FileSystem.downloadAsync(
          url,
          FileSystem.cacheDirectory + cacheNameFor(url),
        );
        if (!cancelled) setPdfLocal(dl.uri);
      } catch {
        if (!cancelled) setPdfError(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [url, isPdf]);

  const openExternally = (): void => {
    if (!ensureOnline()) return;
    void Linking.openURL(url).catch(() => showToast('Could not open the file'));
  };

  const fallback = (label: string): JSX.Element => (
    <View style={styles.fallback}>
      <View style={[styles.linkIcon, { backgroundColor: tone.soft }]}>
        <Icon.docs size={26} color={tone.solid} />
      </View>
      <Text style={styles.linkTitle}>{m.name}</Text>
      <Text style={styles.linkDesc}>{label}</Text>
      <SolidButton
        label="Open externally"
        tone={tone.solid}
        onPress={openExternally}
        trailingIcon={Icon.arrowRight}
        height={40}
        fontSize={13.5}
      />
    </View>
  );

  const body = ((): JSX.Element => {
    if (isImage) {
      // Faculty uploads are presigned S3 links that can EXPIRE (403) — fall back.
      if (imgError) return fallback('We couldn’t load this image — the link may have expired.');
      return (
        <Image
          source={{ uri: url }}
          style={styles.fill}
          resizeMode="contain"
          onError={() => setImgError(true)}
        />
      );
    }
    if (isPdf) {
      if (pdfError) return fallback('We couldn’t load this PDF.');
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
              <ActivityIndicator color={tone.solid} />
            </View>
          )}
        </View>
      );
    }
    if (isVideo) {
      return (
        <WebView
          source={{ uri: url }}
          style={styles.fill}
          allowsInlineMediaPlayback
          allowsFullscreenVideo
          startInLoadingState
          renderLoading={() => (
            <View style={[styles.center, StyleSheet.absoluteFillObject]}>
              <ActivityIndicator color={tone.solid} />
            </View>
          )}
        />
      );
    }
    // Office docs & anything else — Google's viewer needs a public URL.
    const viewer = `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(url)}`;
    return (
      <WebView
        source={{ uri: viewer }}
        style={styles.fill}
        startInLoadingState
        renderLoading={() => (
          <View style={[styles.center, StyleSheet.absoluteFillObject]}>
            <ActivityIndicator color={tone.solid} />
          </View>
        )}
        renderError={() => fallback('Preview isn’t available for this file type.')}
      />
    );
  })();

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
          <View style={[styles.hIcon, { backgroundColor: tone.soft }]}>
            <HIcon size={17} color={tone.solid} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.hTitle} numberOfLines={1}>
              {m.name}
            </Text>
            <Text style={styles.hMeta}>{meta}</Text>
          </View>
          <Touchable accessibilityLabel="Download" onPress={openExternally} style={styles.iconBtn}>
            <Icon.download size={15} color={T.muted} />
          </Touchable>
          <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.iconBtn}>
            <Icon.x size={15} color={T.muted} />
          </Touchable>
        </View>

        <View style={styles.flex1}>{body}</View>

        <View style={[styles.footer, { paddingBottom: insets.bottom + 14 }]}>
          <Text style={styles.footerNote}>
            {done ? 'Marked as done' : 'Mark as done once you finish'}
          </Text>
          {done ? (
            <GhostButton
              label="Done"
              tone={tone}
              leadingIcon={Icon.check}
              height={36}
              onPress={onClose}
            />
          ) : (
            <SolidButton
              label="Mark done"
              tone={tone.solid}
              height={36}
              onPress={() => setDone(true)}
            />
          )}
        </View>
        {/* JS overlays render BELOW a native Modal — mount extra hosts INSIDE so
            offline alerts/toasts show above this sheet (CLAUDE.md overlay rule). */}
        <ToastHost />
        <DialogHost />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  flex1: { flex: 1 },
  fill: { flex: 1, backgroundColor: T.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pdfFrame: { flex: 1, backgroundColor: T.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  hIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  hMeta: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    marginTop: 1,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    paddingHorizontal: 24,
  },
  linkIcon: {
    width: 56,
    height: 56,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  linkTitle: {
    fontSize: 14.5,
    fontFamily: FONTS.sansBold,
    color: T.ink,
    marginBottom: 6,
    textAlign: 'center',
  },
  linkDesc: {
    fontSize: 12.5,
    color: T.muted,
    lineHeight: 19,
    marginBottom: 16,
    textAlign: 'center',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  footerNote: { flex: 1, fontSize: 11.5, color: T.muted },
});
