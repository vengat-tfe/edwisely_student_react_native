// Renders one message attachment cross-platform (iOS + Android):
//   • image  → inline thumbnail (tap → save/preview via the shared download flow)
//   • video  → a file card with a play glyph
//   • other  → a file card (name · size) with a download action
// Downloads route through the shared `downloadToDevice` (Android → public Downloads +
// notification; iOS → share/"Save to Files" sheet). The S3 URL may force-download in a
// browser, so native always fetches the bytes locally — never opens the URL in a WebView.
import { useState } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';
import { useTranslation } from '@core/i18n';
import { downloadToDevice, ensureOnline, showToast } from '@core/utils';

import { Icon } from '../Icons';
import { formatFileSize } from '../constants';
import { FONTS, ORANGE, T, type Tone } from '../theme';
import type { Attachment } from '../types';

const VIDEO_EXT = ['mp4', 'webm', 'mov', 'm4v', 'ogg', 'ogv'];

export const AttachmentView = ({
  attachment,
  tone = ORANGE,
  onPress,
  fullWidth = false,
}: {
  attachment: Attachment;
  tone?: Tone;
  /** Tap handler — when provided (chat), opens the preview popup; else downloads directly. */
  onPress?: (a: Attachment) => void;
  /** Stretch to the container width (e.g. the Files list) instead of the chat-bubble cap. */
  fullWidth?: boolean;
}): JSX.Element => {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const isVideo = VIDEO_EXT.includes(attachment.ext);

  // No blocking loader — the OS share sheet (iOS) / Downloads notification (Android) is the
  // feedback; a loader over the share sheet was disturbing.
  const save = async (): Promise<void> => {
    // DSC_041: ignore rapid repeat taps while a download is already in flight, so a file
    // isn't fetched (and "Saved to Downloads" shown) several times over.
    if (downloading) return;
    if (!ensureOnline()) return;
    setDownloading(true);
    // DSC_041: acknowledge the tap immediately — the fetch/share sheet can take a moment.
    showToast(t('discussions.downloadStarted'));
    try {
      await downloadToDevice({
        url: attachment.url,
        filename: attachment.filename,
        mimeType: attachment.mimeType ?? undefined,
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

  const onTap = (): void => (onPress ? onPress(attachment) : void save());

  if (attachment.isImage && !failed) {
    // Images render as a compact file card with a small thumbnail — same shape as the
    // PDF/doc card — everywhere (chat bubble AND the channel-details Files list), so
    // they don't dominate the layout (design parity). `fullWidth` only stretches the
    // card to the container. Tap → full-screen preview; a load failure falls through
    // to the generic file card below.
    return (
      <Touchable
        accessibilityLabel={attachment.filename}
        onPress={onTap}
        style={[styles.fileRow, fullWidth ? styles.fileRowFull : null]}
      >
        <View style={styles.thumbTile}>
          <Image
            source={{ uri: attachment.url }}
            style={styles.thumb}
            resizeMode="cover"
            onError={() => setFailed(true)}
          />
        </View>
        <View style={styles.fileMeta}>
          <Text style={styles.fileName} numberOfLines={1}>
            {attachment.filename}
          </Text>
          <Text style={styles.fileSub}>
            {[attachment.ext.toUpperCase(), formatFileSize(attachment.sizeBytes)]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
        {/* DSC_034: in chat (onPress = open preview) the tap already opens a preview with
            its own Download button, so the trailing download glyph is misleading — show it
            only in direct-download contexts (the Files list, where there's no onPress). */}
        {!onPress ? <Icon.download size={16} color={T.muted} /> : null}
      </Touchable>
    );
  }

  return (
    <Touchable
      accessibilityLabel={attachment.filename}
      onPress={onTap}
      style={[styles.fileRow, fullWidth ? styles.fileRowFull : null]}
    >
      <View style={[styles.fileTile, { backgroundColor: tone.soft }]}>
        {isVideo ? (
          <Icon.play size={16} color={tone.solid} />
        ) : (
          <Icon.docs size={16} color={tone.solid} />
        )}
      </View>
      <View style={styles.fileMeta}>
        <Text style={styles.fileName} numberOfLines={1}>
          {attachment.filename}
        </Text>
        <Text style={styles.fileSub}>
          {[attachment.ext.toUpperCase(), formatFileSize(attachment.sizeBytes)]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>
      {/* DSC_034: see above — hide the trailing download glyph in chat (tap opens preview). */}
      {!onPress ? <Icon.download size={16} color={T.muted} /> : null}
    </Touchable>
  );
};

const styles = StyleSheet.create({
  // Compact image thumbnail inside the file card (same footprint as the doc icon tile).
  thumbTile: {
    width: 34,
    height: 34,
    borderRadius: 9,
    overflow: 'hidden',
    backgroundColor: T.surfaceAlt,
  },
  thumb: { width: '100%', height: '100%' },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 11,
    minWidth: 200,
    maxWidth: 260,
  },
  fileRowFull: { maxWidth: '100%', minWidth: 0, alignSelf: 'stretch' },
  fileTile: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileMeta: { flex: 1, minWidth: 0 },
  fileName: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: T.ink },
  fileSub: { fontFamily: FONTS.mono, fontSize: 10, color: T.mutedSoft, marginTop: 1 },
});
