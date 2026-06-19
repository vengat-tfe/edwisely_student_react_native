// In-app video player. Plays a remote video URL inside a full-screen modal using a
// WebView (already in the native build) with an HTML5 <video> element — no extra
// native dependency. Used for the video résumé.
import { ActivityIndicator, Modal, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { useState } from 'react';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { FONTS } from '../theme';

const html = (url: string): string =>
  `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" /></head>` +
  `<body style="margin:0;background:#000;display:flex;align-items:center;justify-content:center;height:100vh;">` +
  `<video src="${url}" controls autoplay playsinline webkit-playsinline style="width:100%;height:100%;object-fit:contain;background:#000;"></video>` +
  `</body></html>`;

export const VideoModal = ({
  url,
  onClose,
}: {
  url: string | null;
  onClose: () => void;
}): JSX.Element | null => {
  const [loading, setLoading] = useState(true);
  if (!url) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.bar}>
          <Text style={styles.title} numberOfLines={1}>
            Video résumé
          </Text>
          <Touchable accessibilityLabel="Close video" onPress={onClose} style={styles.closeBtn}>
            <Icon.x size={16} color="#fff" />
          </Touchable>
        </View>
        <View style={styles.player}>
          <WebView
            source={{ html: html(url) }}
            onLoadEnd={() => setLoading(false)}
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            allowsFullscreenVideo
            style={styles.web}
          />
          {loading ? (
            <View style={styles.spinner} pointerEvents="none">
              <ActivityIndicator size="large" color="#fff" />
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#000' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 52,
    paddingBottom: 12,
    paddingHorizontal: 16,
  },
  title: { flex: 1, color: '#fff', fontSize: 15, fontFamily: FONTS.sansSemibold },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  player: { flex: 1, backgroundColor: '#000' },
  web: { flex: 1, backgroundColor: '#000' },
  spinner: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
});
