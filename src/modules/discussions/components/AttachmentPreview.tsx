// Full-screen attachment preview popup — opened by tapping an attachment. Top bar has
// Download + Cancel (X); the body shows the image inline (contain) or, for non-image
// files, a large file card. Download routes through the shared cross-platform flow.
// Absolute-fill JS overlay (NOT a native <Modal> — project rule).
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Image, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';
import { useTranslation } from '@core/i18n';
import { downloadToDevice, ensureOnline, showToast } from '@core/utils';

import { Icon } from '../Icons';
import { formatFileSize } from '../constants';
import { FONTS, ORANGE } from '../theme';
import type { Attachment } from '../types';

export const AttachmentPreview = ({
  attachment,
  onClose,
}: {
  attachment: Attachment | null;
  onClose: () => void;
}): JSX.Element | null => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(attachment != null);
  const [shown, setShown] = useState<Attachment | null>(attachment);
  const [imgFailed, setImgFailed] = useState(false);
  const [imgLoading, setImgLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const anim = useRef(new Animated.Value(0)).current;
  const visible = attachment != null;

  useEffect(() => {
    if (attachment) {
      setShown(attachment);
      setImgFailed(false);
      setImgLoading(true);
      setMounted(true);
    }
    Animated.timing(anim, { toValue: visible ? 1 : 0, duration: 180, useNativeDriver: true }).start(
      ({ finished }) => {
        if (finished && !visible) setMounted(false);
      },
    );
  }, [attachment, visible, anim]);

  if (!mounted || !shown) return null;

  // No blocking loader — the OS share sheet / Downloads notification is the feedback.
  const download = async (): Promise<void> => {
    // DSC_041: guard against rapid repeat taps so the same file isn't fetched (and the
    // "Saved to Downloads" toast shown) multiple times.
    if (downloading) return;
    if (!ensureOnline()) return;
    setDownloading(true);
    // DSC_041: acknowledge the tap immediately — the fetch/share sheet can take a moment.
    showToast(t('discussions.downloadStarted'));
    try {
      await downloadToDevice({
        url: shown.url,
        filename: shown.filename,
        mimeType: shown.mimeType ?? undefined,
      });
      // Android saves silently to the public Downloads folder (the system
      // notification can be suppressed on Android 13+), so confirm in-app. iOS's
      // share / "Save to Files" sheet is its own confirmation.
      if (Platform.OS === 'android') showToast(t('discussions.downloadSaved'));
    } catch {
      showToast(t('discussions.downloadFailed'));
    } finally {
      setDownloading(false);
    }
  };

  const isImage = shown.isImage && !imgFailed;

  return (
    <Animated.View style={[styles.overlay, { opacity: anim, paddingTop: insets.top }]}>
      {/* top bar */}
      <View style={styles.bar}>
        <Text style={styles.name} numberOfLines={1}>
          {shown.filename}
        </Text>
        <Touchable
          accessibilityLabel={t('discussions.downloading')}
          onPress={() => void download()}
          style={styles.barBtn}
        >
          <Icon.download size={18} color="#FFFFFF" />
        </Touchable>
        <Touchable
          accessibilityLabel={t('discussions.cancel')}
          onPress={onClose}
          style={styles.barBtn}
        >
          <Icon.x size={18} color="#FFFFFF" />
        </Touchable>
      </View>

      {/* body */}
      <View style={styles.body}>
        {isImage ? (
          <>
            {imgLoading ? (
              <ActivityIndicator color="#FFFFFF" style={StyleSheet.absoluteFill} />
            ) : null}
            <Image
              source={{ uri: shown.url }}
              style={styles.image}
              resizeMode="contain"
              onLoadEnd={() => setImgLoading(false)}
              onError={() => {
                setImgFailed(true);
                setImgLoading(false);
              }}
            />
          </>
        ) : (
          <View style={styles.fileCard}>
            <View style={styles.fileGlyph}>
              <Icon.docs size={30} color={ORANGE.solid} />
            </View>
            <Text style={styles.fileName} numberOfLines={2}>
              {shown.filename}
            </Text>
            <Text style={styles.fileMeta}>
              {[shown.ext.toUpperCase(), formatFileSize(shown.sizeBytes)]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            <Touchable
              accessibilityLabel={t('discussions.downloading')}
              onPress={() => void download()}
              style={styles.dlBtn}
            >
              <Icon.download size={16} color="#FFFFFF" />
              <Text style={styles.dlBtnText}>{t('discussions.download')}</Text>
            </Touchable>
            <Text style={styles.hint}>{t('discussions.previewUnavailable')}</Text>
          </View>
        )}
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(10,9,8,0.96)', zIndex: 99 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  name: { flex: 1, minWidth: 0, fontFamily: FONTS.sansSemibold, fontSize: 14, color: '#FFFFFF' },
  barBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 12 },
  image: { width: '100%', height: '100%' },
  fileCard: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 28,
    paddingHorizontal: 26,
    maxWidth: 300,
  },
  fileGlyph: {
    width: 68,
    height: 68,
    borderRadius: 16,
    backgroundColor: ORANGE.soft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  fileName: { fontFamily: FONTS.sansSemibold, fontSize: 15, color: '#FFFFFF', textAlign: 'center' },
  fileMeta: { fontFamily: FONTS.mono, fontSize: 11.5, color: 'rgba(255,255,255,0.6)' },
  dlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    backgroundColor: ORANGE.solid,
    paddingVertical: 11,
    paddingHorizontal: 22,
    borderRadius: 10,
  },
  dlBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: '#FFFFFF' },
  hint: {
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.5)',
    marginTop: 10,
    textAlign: 'center',
  },
});
