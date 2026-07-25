// Renders one message attachment cross-platform (iOS + Android):
//   • image  → inline thumbnail (tap → save/preview via the shared download flow)
//   • video  → a file card with a play glyph
//   • other  → a file card (name · size) with a download action
// Downloads route through the shared `downloadToDevice` (Android → public Downloads +
// notification; iOS → share/"Save to Files" sheet). The S3 URL may force-download in a
// browser, so native always fetches the bytes locally — never opens the URL in a WebView.
import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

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
  // Natural aspect ratio for a full-width image tile — so it shows fully, not cropped.
  const [aspect, setAspect] = useState<number | null>(null);
  const isVideo = VIDEO_EXT.includes(attachment.ext);

  useEffect(() => {
    if (!fullWidth || !attachment.isImage || !attachment.url) return;
    let alive = true;
    Image.getSize(
      attachment.url,
      (w, h) => alive && w > 0 && h > 0 && setAspect(w / h),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [fullWidth, attachment.isImage, attachment.url]);

  // No blocking loader — the OS share sheet (iOS) / Downloads notification (Android) is the
  // feedback; a loader over the share sheet was disturbing.
  const save = async (): Promise<void> => {
    if (!ensureOnline()) return;
    try {
      await downloadToDevice({
        url: attachment.url,
        filename: attachment.filename,
        mimeType: attachment.mimeType ?? undefined,
      });
    } catch {
      showToast(t('discussions.downloadFailed'));
    }
  };

  const onTap = (): void => (onPress ? onPress(attachment) : void save());

  if (attachment.isImage && !failed) {
    return (
      <Touchable
        accessibilityLabel={attachment.filename}
        onPress={onTap}
        style={[styles.imageWrap, fullWidth ? styles.imageWrapFull : null]}
      >
        <Image
          source={{ uri: attachment.url }}
          style={fullWidth ? [styles.imageFull, { aspectRatio: aspect ?? 1.6 }] : styles.image}
          resizeMode="cover"
          onError={() => setFailed(true)}
        />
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
      <Icon.download size={16} color={T.muted} />
    </Touchable>
  );
};

const styles = StyleSheet.create({
  imageWrap: {
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: T.line,
    maxWidth: 220,
  },
  image: { width: 220, height: 160, backgroundColor: T.surfaceAlt },
  imageFull: { width: '100%', backgroundColor: T.surfaceAlt },
  imageWrapFull: { maxWidth: '100%', alignSelf: 'stretch' },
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
