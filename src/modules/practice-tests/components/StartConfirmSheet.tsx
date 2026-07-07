// "Ready to start?" (topic picker) / "Retake this test?" (results) bottom sheet —
// prototype CourseDetail confirm + ExamResults retake sheets, one component.
import { StyleSheet, Text, View } from 'react-native';

import { GhostButton, PrimaryButton, SheetOverlay, StatCells } from '../components';
import { Icon } from '../Icons';
import { FONTS, T, type Tone } from '../theme';
import { MAX_QUESTIONS } from '../types';

export const StartConfirmSheet = ({
  mode,
  subjectName,
  scopeLabel,
  topicCount,
  tone,
  onCancel,
  onStart,
}: {
  mode: 'start' | 'retake';
  subjectName: string;
  scopeLabel: string;
  topicCount: number;
  tone: Tone;
  onCancel: () => void;
  onStart: () => void;
}): JSX.Element => {
  const HeadIcon = mode === 'start' ? Icon.target : Icon.refresh;
  return (
    <SheetOverlay onClose={onCancel}>
      <View style={styles.headRow}>
        <View style={[styles.headIcon, { backgroundColor: tone.soft }]}>
          <HeadIcon size={mode === 'start' ? 20 : 19} color={tone.solid} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.title}>
            {mode === 'start' ? 'Ready to start?' : 'Retake this test?'}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {subjectName} · {scopeLabel}
          </Text>
        </View>
      </View>
      <View style={{ marginBottom: 13 }}>
        <StatCells
          cells={[
            { v: String(topicCount), l: 'Topics' },
            { v: String(MAX_QUESTIONS), l: 'Max Qs' },
            { v: '∞', l: 'No time cap' },
          ]}
        />
      </View>
      {mode === 'start' ? (
        <View style={styles.bullets}>
          {(
            [
              [Icon.zap, 'Adaptive — questions get harder or easier as you answer'],
              [Icon.target, `Ends at ${MAX_QUESTIONS} questions — no time limit`],
              [Icon.trend, 'Full analytics — topics, Bloom’s, time & trend — after you finish'],
            ] as const
          ).map(([Ic, txt], i) => (
            <View key={i} style={styles.bulletRow}>
              <Ic size={15} color={tone.solid} style={{ flexShrink: 0, marginTop: 1 }} />
              <Text style={styles.bulletText}>{txt}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.retakeBlurb}>
          A fresh adaptive test on the same scope. Questions start at medium and re-adapt — your
          previous result stays saved.
        </Text>
      )}
      <View style={styles.btnRow}>
        <GhostButton
          label="Cancel"
          onPress={onCancel}
          height={48}
          style={{ flex: 1, borderRadius: 13 }}
        />
        <PrimaryButton
          label="Start test"
          onPress={onStart}
          tone={tone}
          lead={Icon.play}
          height={48}
          fontSize={15}
          style={{ flex: 2 }}
        />
      </View>
    </SheetOverlay>
  );
};

const styles = StyleSheet.create({
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 14 },
  headIcon: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  title: { fontSize: 17, fontFamily: FONTS.serif, color: T.ink },
  sub: { fontSize: 12, color: T.muted },
  bullets: { gap: 8, marginBottom: 16 },
  bulletRow: { flexDirection: 'row', gap: 9, alignItems: 'flex-start' },
  bulletText: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 18 },
  retakeBlurb: { fontSize: 12.5, color: T.muted, lineHeight: 19, marginBottom: 16 },
  btnRow: { flexDirection: 'row', gap: 10 },
});
