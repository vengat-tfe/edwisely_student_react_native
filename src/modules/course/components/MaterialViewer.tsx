// Full-screen material viewer (video / link / document) — transcribed from prototype.
import { Linking, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';
import { showToast } from '@core/utils';

import { Icon } from '../Icons';
import { FONTS, T, type Tone } from '../theme';
import type { Material } from '../types';
import { GhostButton, SolidButton } from './atoms';

export const MaterialViewer = ({
  material: m,
  tone,
  insets,
  onClose,
}: {
  material: Material;
  tone: Tone;
  // Real device insets, passed from the parent (a Modal is a separate native root
  // where reading insets returns 0).
  insets: EdgeInsets;
  onClose: () => void;
}): JSX.Element => {
  const MIc = m.icon ?? Icon.docs;
  const isVideo = m.kind === 'Video';
  const isLink = m.kind === 'Link';
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
          <View style={[styles.hIcon, { backgroundColor: tone.soft }]}>
            <MIc size={17} color={tone.solid} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.hTitle} numberOfLines={1}>
              {m.title}
            </Text>
            <Text style={styles.hMeta}>
              {m.kind}
              {m.mins ? ` · ${m.mins} min` : ''}
              {m.by ? ` · ${m.by}` : ''}
            </Text>
          </View>
          <Touchable
            accessibilityLabel="Download"
            onPress={() => showToast('Download started')}
            style={styles.iconBtn}
          >
            <Icon.download size={15} color={T.muted} />
          </Touchable>
          <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.iconBtn}>
            <Icon.x size={15} color={T.muted} />
          </Touchable>
        </View>

        <ScrollView
          style={styles.flex1}
          contentContainerStyle={[styles.body, isLink ? styles.bodyCenter : null]}
          showsVerticalScrollIndicator={false}
        >
          {isVideo ? (
            <View style={styles.video}>
              <View style={styles.playCircle}>
                <Icon.play size={24} color="#fff" />
              </View>
              <Text style={styles.videoTime}>{m.mins ?? 10}:00</Text>
            </View>
          ) : isLink ? (
            <View style={{ alignItems: 'center', paddingVertical: 20, paddingHorizontal: 10 }}>
              <View style={[styles.linkIcon, { backgroundColor: tone.soft }]}>
                <Icon.docs size={26} color={tone.solid} />
              </View>
              <Text style={styles.linkTitle}>External resource</Text>
              <Text style={styles.linkDesc}>This opens an external reading in your browser.</Text>
              <SolidButton
                label="Open link"
                tone={tone.solid}
                onPress={() =>
                  void Linking.openURL('https://example.com').catch(() =>
                    showToast('Could not open the link'),
                  )
                }
                trailingIcon={Icon.arrowRight}
                height={40}
                fontSize={13.5}
              />
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              {[0, 1].map((pg) => (
                <View key={pg} style={styles.page}>
                  <View style={[styles.pageTitleBar, { backgroundColor: tone.soft }]} />
                  {[92, 100, 84, 96, 70, 100, 60].map((w, r) => (
                    <View key={r} style={[styles.pageLine, { width: `${w}%` }]} />
                  ))}
                </View>
              ))}
            </View>
          )}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + 14 }]}>
          <Text style={styles.footerNote}>
            {m.done ? 'Marked as done' : 'Mark as done once you finish'}
          </Text>
          {m.done ? (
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
              onPress={() => showToast('Marked as done')}
            />
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  flex1: { flex: 1 },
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
  body: { padding: 18 },
  bodyCenter: { flexGrow: 1, justifyContent: 'center' },
  video: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 14,
    backgroundColor: '#252A39',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoTime: {
    position: 'absolute',
    bottom: 11,
    left: 13,
    fontSize: 11,
    fontFamily: FONTS.mono,
    color: 'rgba(255,255,255,0.7)',
  },
  linkIcon: {
    width: 56,
    height: 56,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  linkTitle: { fontSize: 14.5, fontFamily: FONTS.sansBold, color: T.ink, marginBottom: 6 },
  linkDesc: {
    fontSize: 12.5,
    color: T.muted,
    lineHeight: 19,
    marginBottom: 16,
    textAlign: 'center',
  },
  page: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    padding: 22,
    aspectRatio: 1 / 1.3,
  },
  pageTitleBar: { width: '55%', height: 13, borderRadius: 4, marginBottom: 16 },
  pageLine: { height: 8, borderRadius: 3, backgroundColor: T.surfaceAlt, marginBottom: 10 },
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
