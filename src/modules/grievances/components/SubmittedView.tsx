// "Grievance submitted" confirmation — the prototype's `renderSubmitted`.
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LEVEL_LABEL, SLA } from '../data';
import { Icon } from '../Icons';
import { C, FONTS, T } from '../theme';
import type { Grievance } from '../types';
import { ActionBar, B, Btn, Card } from './atoms';

export const SubmittedView = ({
  g,
  onHome,
  onTrack,
}: {
  g: Grievance;
  onHome: () => void;
  onTrack: () => void;
}): JSX.Element => {
  const insets = useSafeAreaInsets();
  const recipient =
    g.routedTo === 'counsellor' ? 'your counsellor' : `the ${LEVEL_LABEL[g.routedTo]}`;
  const steps: [string, string][] = [
    ['Acknowledgement', `Within ${SLA.ackDays} working days, from ${recipient}.`],
    [
      'Review & action',
      'They may ask you for more information. Any action taken is listed on your grievance.',
    ],
    [
      'Escalation if needed',
      'If it needs a higher level it moves up, and you’ll see where it is. If nobody responds in time, you can escalate it yourself.',
    ],
    [
      'You confirm',
      `Target: resolved within ${SLA.resolveDays} days. You confirm it’s resolved, or reopen it.`,
    ],
  ];

  return (
    <View style={styles.fill}>
      <View style={{ height: insets.top, backgroundColor: T.surface }} />
      <ScrollView
        contentContainerStyle={{ paddingBottom: 92 + insets.bottom }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.doneWrap}>
          <View style={styles.doneMark}>
            <Icon.check size={28} color={C.accent} />
          </View>
          <Text style={styles.doneH}>Grievance submitted</Text>
          <Text style={styles.doneP}>
            Reference <B color={T.ink}>{g.id}</B> · sent to <B color={T.ink}>{recipient}</B>
            {g.routedTo !== 'counsellor' ? ', confidentially' : ''}.
          </Text>
          <Card style={styles.nextList}>
            <Text style={styles.kick}>What happens next</Text>
            {steps.map((s, i) => (
              <View key={s[0]} style={[styles.nextRow, i > 0 && styles.nextRowBorder]}>
                <View style={styles.nextN}>
                  <Text style={styles.nextNText}>{i + 1}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.nextT}>{s[0]}</Text>
                  <Text style={styles.nextD}>{s[1]}</Text>
                </View>
              </View>
            ))}
          </Card>
        </View>
      </ScrollView>
      <ActionBar>
        <Btn
          tone="ghost"
          label="Help center"
          onPress={onHome}
          height={46}
          fontSize={14}
          radius={10}
          style={{ minWidth: 88 }}
        />
        <Btn
          tone="accent"
          label="Track it"
          icon="arrowR"
          onPress={onTrack}
          height={46}
          fontSize={14}
          radius={10}
          style={{ flex: 1 }}
        />
      </ActionBar>
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },
  // .done-wrap
  doneWrap: { paddingTop: 30, paddingHorizontal: 22, paddingBottom: 24, alignItems: 'center' },
  doneMark: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: C.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneH: {
    fontFamily: FONTS.serif,
    fontSize: 28,
    letterSpacing: -0.5,
    lineHeight: 34,
    marginTop: 14,
    marginBottom: 6,
    color: T.ink,
  },
  doneP: {
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: T.muted,
    lineHeight: 21,
    textAlign: 'center',
  },
  // .a-card-kick (inline margin-bottom: 6)
  kick: {
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: T.mutedSoft,
    marginBottom: 6,
  },
  // .next-list
  nextList: { alignSelf: 'stretch', marginTop: 20 },
  nextRow: { flexDirection: 'row', gap: 11, paddingVertical: 10 },
  nextRowBorder: { borderTopWidth: 1, borderTopColor: T.lineSoft },
  nextN: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: C.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 2,
  },
  nextNText: { fontFamily: FONTS.monoBold, fontSize: 11, color: C.accentInk },
  nextT: { fontFamily: FONTS.sansBold, fontSize: 13.5, color: T.ink },
  nextD: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted, lineHeight: 19, marginTop: 2 },
});
