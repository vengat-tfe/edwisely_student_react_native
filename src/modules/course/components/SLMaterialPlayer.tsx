// Self-learning PLACEHOLDER material player — the prototype's SLMMaterialPlayer, used only
// for content that has no source yet: a catch-up's "explained another way" video and the
// stuck page's "try a different explanation". ⚠️ MOCK: the alternate-explanation videos
// don't exist backend-side; this shows the prototype's placeholder player until they do.
// Real faculty materials open in MaterialViewer (with its `sl` mode) instead.
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import type { SLMaterialRef } from '../selflearn/types';
import { FONTS, ST, T, type Tone } from '../theme';
import { SLButton } from './SLAtoms';

const PAGE_LINES = [92, 100, 84, 96, 70, 100, 60];

export const SLMaterialPlayer = ({
  material: m,
  tone,
  insets,
  kicker,
  note,
  done,
  doneLabel,
  onDone,
  onClose,
}: {
  material: Pick<SLMaterialRef, 'title' | 'kind' | 'mins' | 'by'>;
  tone: Tone;
  insets: EdgeInsets;
  kicker: string;
  note?: string;
  done: boolean;
  doneLabel?: string | null;
  onDone: () => void;
  onClose: () => void;
}): JSX.Element => {
  const isVideo = m.kind === 'Video';
  const MIc = isVideo ? Icon.play : m.kind === 'PDF' ? Icon.book : Icon.docs;
  const [vw, setVw] = useState(0);
  const mins = m.mins || 10;

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <View style={[styles.hIcon, { backgroundColor: tone.soft }]}>
          <MIc size={17} color={tone.solid} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.kicker} numberOfLines={1}>
            {kicker}
          </Text>
          <Text style={styles.title} numberOfLines={1}>
            {m.title}
          </Text>
        </View>
        <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.close}>
          <Icon.x size={15} color={T.muted} />
        </Touchable>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body}>
        {note ? (
          <View style={styles.note}>
            <Icon.target size={14} color={ST.warning} style={{ marginTop: 1 }} />
            <Text style={styles.noteText}>{note}</Text>
          </View>
        ) : null}
        {isVideo ? (
          <>
            <View style={styles.video} onLayout={(e) => setVw(e.nativeEvent.layout.width)}>
              {/* linear-gradient(135deg, #1E2230, #2A2F40) */}
              {vw > 0 ? (
                <Svg style={StyleSheet.absoluteFill} width={vw} height={(vw * 9) / 16}>
                  <Defs>
                    <LinearGradient
                      id="sl-vid"
                      x1="0"
                      y1="0"
                      x2={vw}
                      y2={(vw * 9) / 16}
                      gradientUnits="userSpaceOnUse"
                    >
                      <Stop offset="0" stopColor="#1E2230" />
                      <Stop offset="1" stopColor="#2A2F40" />
                    </LinearGradient>
                  </Defs>
                  <Rect x="0" y="0" width={vw} height={(vw * 9) / 16} fill="url(#sl-vid)" />
                </Svg>
              ) : null}
              <View style={styles.playBtn}>
                <Icon.play size={24} color="#fff" />
              </View>
              <Text style={styles.vidTime}>{mins}:00</Text>
            </View>
            <Text style={styles.caption}>
              {mins} minutes{m.by ? ` · ${m.by}` : ''}. Captions and playback speed are in the
              player menu.
            </Text>
          </>
        ) : (
          [0, 1].map((pg) => (
            <View key={pg} style={styles.page}>
              <View style={[styles.pageHead, { backgroundColor: tone.soft }]} />
              {PAGE_LINES.map((w, r) => (
                <View key={r} style={[styles.pageLine, { width: `${w}%` }]} />
              ))}
            </View>
          ))
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: 16 + insets.bottom }]}>
        <Text style={styles.footNote}>
          {done ? 'Already marked done' : 'Mark it done once you’ve gone through it'}
        </Text>
        <SLButton
          label={doneLabel || (done ? 'Next step' : 'Mark done')}
          color={tone.solid}
          h={42}
          fs={13.5}
          arrow
          arrowSize={14}
          onPress={onDone}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, zIndex: 70, backgroundColor: T.bg },
  // header (padding 14, surface, bottom hairline)
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 14,
    paddingBottom: 14,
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
  kicker: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  title: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  close: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // body (padding 16, gap 12)
  body: { padding: 16, gap: 12 },
  note: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: `${ST.warning}33`,
    backgroundColor: ST.warningSoft,
  },
  noteText: { flex: 1, fontSize: 12, lineHeight: 17, fontFamily: FONTS.sans, color: T.ink },
  video: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 14,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtn: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vidTime: {
    position: 'absolute',
    bottom: 11,
    left: 13,
    fontSize: 11,
    fontFamily: FONTS.mono,
    color: 'rgba(255,255,255,0.7)',
  },
  caption: { fontSize: 12, lineHeight: 18, fontFamily: FONTS.sans, color: T.muted },
  page: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    padding: 22,
    aspectRatio: 1 / 1.3,
  },
  pageHead: { width: '55%', height: 13, borderRadius: 4, marginBottom: 16 },
  pageLine: { height: 8, borderRadius: 3, backgroundColor: T.surfaceAlt, marginBottom: 10 },
  // footer (padding 12/14/16)
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 12,
    paddingHorizontal: 14,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  footNote: { flex: 1, fontSize: 11.5, lineHeight: 16, fontFamily: FONTS.sans, color: T.muted },
});
