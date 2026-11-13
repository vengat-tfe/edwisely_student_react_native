// Full-screen material viewer — prototype chrome around REAL files (S3 file_url):
//   • images (png/jpg/…)  → <Image contain>
//   • PDFs                → downloaded to cache, rendered via react-native-pdf
//                           (Android renders only page 1 without explicit sizing)
//   • video               → WebView (HTML5 player)
//   • office docs/other   → Google Docs viewer in a WebView, with an external-open
//                           fallback (pattern mirrors subjective/FileViewer.tsx)
// "Mark done" is local-only — there's no material-progress API yet (⚠️ MOCK, approved).
// Self-learning reuses this viewer with `sl`: its kicker replaces the meta line, an
// optional "why" note sits under the header, and the footer's action reports back to the
// path (prototype SLMMaterialPlayer) instead of only ticking the local flag.
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  Linking,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as FileSystem from 'expo-file-system';
import Pdf from 'react-native-pdf';
import { WebView } from 'react-native-webview';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';
import { storage } from '@core/storage';
import { downloadToDevice, ensureOnline, showToast } from '@core/utils';

import { Icon } from '../Icons';
import { FONTS, ST, T, type Tone } from '../theme';
import type { CoMaterial } from '../types';
import { GhostButton, SolidButton } from './atoms';
import { SLButton, SLTimeSpent } from './SLAtoms';

const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'heic'];
const VIDEO_EXTS = ['mp4', 'mov', 'webm', 'm4v', '3gp', 'mkv'];
// Real downloadable/previewable files. Anything else that's an http(s) URL is a LINK
// (a website / YouTube channel), which we redirect to instead of trying to preview.
const FILE_EXTS = [
  ...IMAGE_EXTS,
  ...VIDEO_EXTS,
  'pdf',
  'ppt',
  'pptx',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'csv',
  'txt',
  'rtf',
  'odt',
  'odp',
];
const OFFICE_EXTS = ['ppt', 'pptx', 'doc', 'docx', 'xls', 'xlsx'];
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
  sl,
}: {
  material: CoMaterial;
  tone: Tone;
  // Real device insets, passed from the parent (a Modal is a separate native root
  // where reading insets returns 0).
  insets: EdgeInsets;
  onClose: () => void;
  /** Self-learning mode — see the header comment. `done` comes from the path's state. */
  sl?: {
    kicker: string;
    note?: string;
    done: boolean;
    doneLabel?: string | null;
    onDone: () => void;
    /** Seconds spent so far, shown live in the header (ISS_002). */
    timeSpent?: () => number;
    /** Where to remember the PDF page, to reopen at it (ISS_041). */
    resumeKey?: string;
  };
}): JSX.Element => {
  const [pdfLocal, setPdfLocal] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [pageSize, setPageSize] = useState({ w: 0, h: 0 });
  const [pageNo, setPageNo] = useState<{ page: number; total: number } | null>(null);
  // Read once: the PDF opens at the page the student left, then scrolls freely.
  const [startPage] = useState(() => (sl?.resumeKey ? (storage.getNumber(sl.resumeKey) ?? 1) : 1));
  const pdfSource = useMemo(() => (pdfLocal ? { uri: pdfLocal, cache: true } : null), [pdfLocal]);
  // No material-progress API yet — "Mark done" persists LOCALLY (MMKV) per material so
  // it survives reopening/app restart (SGC-13: was resetting to "Mark as done" each open).
  const doneKey = `course.matDone.${m.id}`;
  const [done, setDone] = useState<boolean>(() => storage.getBoolean(doneKey) ?? false);
  const markDone = (): void => {
    setDone(true);
    storage.setBoolean(doneKey, true);
  };

  // Rendered as an absolute-fill overlay (NOT a native Modal) so it covers the WHOLE
  // screen incl. the Android nav-bar area (SGC-34: a native transparent Modal can't
  // draw under the nav bar on RN 0.76, so the screen behind peeked through at the
  // bottom). The trade-off: the hardware back button no longer auto-closes it, so wire
  // it here. No-op on iOS (no hardware back).
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  const ext = extOf(m);
  const isImage = IMAGE_EXTS.includes(ext);
  const isPdf = ext === 'pdf';
  const isVideo = VIDEO_EXTS.includes(ext) || ext.includes('video');
  // Deck rows (file_url null) open PPTDeckViewer instead, so this is always a real file.
  const url = m.file_url ?? '';
  // SGC-14: a material whose "file" isn't a real, previewable file (no known file
  // extension) is a LINK (a website / YouTube channel) — redirect instead of showing a
  // broken doc-preview / download. Backend stores these without an http:// prefix and
  // with a URL-ish file_type (e.g. "com/@edwisely4320"), so we key off the extension.
  const isLink = !!url && ext !== '' && !FILE_EXTS.includes(ext);
  // Link URLs may lack a scheme ("youtube.com/…") — Linking needs an absolute URL.
  const openUrl = url && /^https?:\/\//i.test(url) ? url : `https://${url ?? ''}`;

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

  // Links (websites / YouTube) genuinely open in the browser — there's nothing to save.
  const openExternally = (): void => {
    if (!ensureOnline()) return;
    void Linking.openURL(openUrl).catch(() => showToast('Could not open the file'));
  };

  // A real file's "Download" saves it to the device via the shared @core downloader —
  // Android drops it into the public Downloads folder (+ notification), iOS presents a
  // single "Save to Files"/share sheet — instead of opening it in a browser tab.
  const downloadFile = (): void => {
    if (!url || downloading || !ensureOnline()) return;
    const base = m.name?.trim() || 'material';
    const filename = ext && !base.toLowerCase().endsWith(`.${ext}`) ? `${base}.${ext}` : base;
    setDownloading(true);
    showToast('Downloading…');
    void downloadToDevice({ url, filename })
      .then(() => showToast('Download completed'))
      .catch(() => showToast('Download failed'))
      .finally(() => setDownloading(false));
  };

  const fallback = (label: string, btnLabel = 'Open externally'): JSX.Element => (
    <View style={styles.fallback}>
      <View style={[styles.linkIcon, { backgroundColor: tone.soft }]}>
        <Icon.arrowRight size={26} color={tone.solid} />
      </View>
      <Text style={styles.linkTitle}>{m.name}</Text>
      <Text style={styles.linkDesc}>{label}</Text>
      <SolidButton
        label={btnLabel}
        tone={tone.solid}
        onPress={openExternally}
        trailingIcon={Icon.arrowRight}
        height={40}
        fontSize={13.5}
      />
    </View>
  );

  const body = ((): JSX.Element => {
    // MOB_001: external links open INSIDE the app in a WebView (not the system browser).
    // The "Open externally" fallback stays as a last resort if the page refuses to embed.
    if (isLink)
      return (
        <WebView
          source={{ uri: openUrl }}
          style={styles.fill}
          startInLoadingState
          renderLoading={() => (
            <View style={[styles.center, StyleSheet.absoluteFillObject]}>
              <ActivityIndicator color={tone.solid} />
            </View>
          )}
          renderError={() => fallback('We couldn’t open this link in the app.')}
        />
      );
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
          {pdfSource && pageSize.w > PDF_PAD * 2 ? (
            <Pdf
              source={pdfSource}
              page={startPage}
              onPageChanged={(page, total) => {
                setPageNo({ page, total });
                if (sl?.resumeKey) storage.setNumber(sl.resumeKey, page);
              }}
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
          {pageNo ? (
            <View pointerEvents="none" style={styles.pageNo}>
              <Text style={styles.pageNoText}>
                {pageNo.page} / {pageNo.total}
              </Text>
            </View>
          ) : null}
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
    // Self-learning uses Office's viewer for Office files, like the web: Google's page counter
    // stays on "1/11" while the student scrolls (ISS_026).
    const viewer =
      sl && OFFICE_EXTS.includes(ext)
        ? `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`
        : `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(url)}`;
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
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <View style={[styles.hIcon, { backgroundColor: tone.soft }]}>
          <HIcon size={17} color={tone.solid} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          {sl ? (
            <Text style={styles.slKicker} numberOfLines={1}>
              {sl.kicker}
            </Text>
          ) : null}
          <Text style={styles.hTitle} numberOfLines={1}>
            {m.name}
          </Text>
          {sl ? null : <Text style={styles.hMeta}>{meta}</Text>}
        </View>
        {/* A link shows a redirect (→) affordance and opens in the browser; a real file
            shows a download icon and saves to the device (never opens a browser tab). */}
        {sl ? null : (
          <Touchable
            accessibilityLabel={isLink ? 'Open link' : 'Download'}
            onPress={isLink ? openExternally : downloadFile}
            disabled={downloading}
            style={styles.iconBtn}
          >
            {isLink ? (
              <Icon.arrowRight size={15} color={T.muted} />
            ) : (
              <Icon.download size={15} color={T.muted} />
            )}
          </Touchable>
        )}
        {sl?.timeSpent ? <SLTimeSpent secs={sl.timeSpent} /> : null}
        <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.iconBtn}>
          <Icon.x size={15} color={T.muted} />
        </Touchable>
      </View>

      {sl?.note ? (
        <View style={styles.slNote}>
          <Icon.target size={14} color={ST.warning} style={{ marginTop: 1 }} />
          <Text style={styles.slNoteText}>{sl.note}</Text>
        </View>
      ) : null}

      <View style={styles.flex1}>{body}</View>

      {sl ? (
        <View style={[styles.footer, { paddingTop: 12, paddingBottom: insets.bottom + 16 }]}>
          <Text style={[styles.footerNote, { lineHeight: 16 }]}>
            {sl.done ? 'Already marked done' : 'Mark it done once you’ve gone through it'}
          </Text>
          <SLButton
            label={sl.doneLabel || (sl.done ? 'Next step' : 'Mark done')}
            color={tone.solid}
            h={42}
            fs={13.5}
            arrow
            arrowSize={14}
            onPress={() => {
              markDone();
              sl.onDone();
            }}
          />
        </View>
      ) : (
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
            <SolidButton label="Mark done" tone={tone.solid} height={36} onPress={markDone} />
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  // Absolute-fill overlay covering the whole screen (incl. under the nav bar) — see
  // the render comment (SGC-34). zIndex keeps it above the tab ScrollView.
  root: { ...StyleSheet.absoluteFillObject, zIndex: 50, backgroundColor: T.bg },
  flex1: { flex: 1 },
  fill: { flex: 1, backgroundColor: T.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pdfFrame: { flex: 1, backgroundColor: T.bg },
  pageNo: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  pageNoText: { fontFamily: FONTS.monoBold, fontSize: 11.5, color: '#fff' },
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
  footerNote: { flex: 1, fontSize: 11.5, fontFamily: FONTS.sans, color: T.muted },
  // self-learning
  slKicker: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  slNote: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    // Inside the prototype's padded body: 16 from the header, 12 gap to the content.
    marginTop: 16,
    marginBottom: 12,
    marginHorizontal: 16,
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: `${ST.warning}33`,
    backgroundColor: ST.warningSoft,
  },
  slNoteText: { flex: 1, fontSize: 12, lineHeight: 17, fontFamily: FONTS.sans, color: T.ink },
});
