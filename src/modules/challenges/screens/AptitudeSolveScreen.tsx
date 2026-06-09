// Aptitude solve flow — 1:1 with the prototype's AptitudeSolve. Single MCQ with
// figure, submit → grade + explanation, Celebration on a correct answer, and a
// compact "your progress" panel. No API (fake APTITUDE data).
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Celebration, Chip, PageHeader, PrimaryButton, QuestionFigure } from '../components';
import { APTITUDE, APTITUDE_STATS } from '../data/challenges';
import { Icon } from '../Icons';
import { FONTS, inkOn, ORANGE, ST, T } from '../theme';

const d = APTITUDE;
const Sx = APTITUDE_STATS;
const tone = ORANGE;

export const AptitudeSolveScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const onBack = (): void => navigation.goBack();

  const [sel, setSel] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const correct = sel === d.answer;

  const submit = (): void => {
    if (sel == null) return;
    setSubmitted(true);
    if (sel === d.answer) setCelebrate(true);
  };

  return (
    <View style={styles.screen}>
      <View style={{ paddingTop: insets.top }}>
        <PageHeader
          title="Question of the day"
          subtitle={`Daily · +${d.xp} XP · ${Sx.streak}-day streak`}
          onBack={onBack}
        />
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 13 }}
      >
        {/* meta chips */}
        <View style={styles.chipRow}>
          <Chip bg={tone.soft} color={tone.ink} mono>
            {d.topic}
          </Chip>
          <Chip bg={T.surfaceAlt} color={T.muted} mono>
            {d.difficulty}
          </Chip>
          <Chip
            bg={ORANGE.soft}
            color={ORANGE.ink}
            mono
            icon={<Icon.zap size={10} color={ORANGE.ink} />}
          >
            +{d.xp} XP
          </Chip>
        </View>

        {/* QUESTION hero */}
        <View style={styles.qCard}>
          <View
            style={[
              styles.qHead,
              { backgroundColor: tone.soft, borderBottomColor: `${tone.solid}22` },
            ]}
          >
            <View style={[styles.qHeadIcon, { backgroundColor: tone.solid }]}>
              <Icon.target size={14} color={inkOn(tone.solid)} />
            </View>
            <Text style={[styles.qHeadText, { color: tone.ink }]}>TODAY&apos;S QUESTION</Text>
          </View>
          <View style={{ padding: 16 }}>
            <Text style={styles.qText}>{d.q}</Text>
            {d.fig ? (
              <View style={styles.figBox}>
                <QuestionFigure kind={d.fig} tone={tone} />
                <Text style={styles.figCaption}>Fig 1 · not to scale</Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* options */}
        <View style={{ gap: 9 }}>
          {d.options.map((opt, i) => {
            const chosen = sel === i;
            const isAns = i === d.answer;
            let bg: string = T.surface;
            let bd: string = T.line;
            if (submitted) {
              if (isAns) {
                bg = ST.successSoft;
                bd = ST.success;
              } else if (chosen) {
                bg = `${ST.warning}14`;
                bd = ST.warning;
              }
            } else if (chosen) {
              bd = tone.solid;
              bg = tone.soft;
            }
            const filled = chosen || (submitted && isAns);
            return (
              <Touchable
                key={i}
                accessibilityLabel={opt}
                disabled={submitted}
                onPress={() => setSel(i)}
                style={[styles.opt, { backgroundColor: bg, borderColor: bd }]}
              >
                <View
                  style={[
                    styles.optMark,
                    {
                      borderColor: filled ? 'transparent' : T.line,
                      backgroundColor:
                        submitted && isAns ? ST.success : chosen ? tone.solid : 'transparent',
                    },
                  ]}
                >
                  {submitted && isAns ? (
                    <Icon.check size={14} color="#fff" />
                  ) : (
                    <Text style={[styles.optMarkText, { color: filled ? '#fff' : T.muted }]}>
                      {String.fromCharCode(65 + i)}
                    </Text>
                  )}
                </View>
                <Text style={styles.optText}>{opt}</Text>
              </Touchable>
            );
          })}
        </View>

        {submitted ? (
          <View
            style={[
              styles.explain,
              {
                backgroundColor: correct ? ST.successSoft : `${ST.warning}14`,
                borderColor: `${correct ? ST.success : ST.warning}55`,
              },
            ]}
          >
            <View style={styles.explainHead}>
              {correct ? (
                <>
                  <Icon.check size={15} color={ST.success} />
                  <Text style={[styles.explainTitle, { color: ST.success }]}>
                    Correct! Streak now {Sx.streak + 1} days
                  </Text>
                </>
              ) : (
                <>
                  <Icon.x size={14} color={ST.warning} />
                  <Text style={[styles.explainTitle, { color: ST.warning }]}>Not quite</Text>
                </>
              )}
            </View>
            <Text style={styles.explainText}>{d.explanation}</Text>
          </View>
        ) : null}

        {/* actions */}
        <View style={styles.actions}>
          <View style={{ flex: 1 }}>
            {!submitted ? (
              <PrimaryButton
                label="Submit answer"
                tone={tone}
                disabled={sel == null}
                onPress={submit}
                height={44}
              />
            ) : (
              <PrimaryButton
                label="Back to challenges"
                tone={tone}
                trailingIcon="arrowRight"
                onPress={onBack}
                height={44}
              />
            )}
          </View>
          {!submitted ? (
            <Touchable accessibilityLabel="Skip" onPress={onBack} style={styles.skipBtn}>
              <Text style={styles.skipText}>Skip</Text>
            </Touchable>
          ) : null}
        </View>

        {/* your progress */}
        <View style={styles.progCard}>
          <View style={styles.progHead}>
            <Icon.trend size={15} color={tone.solid} />
            <Text style={styles.progTitle}>Your progress</Text>
            <View style={[styles.rankPill, { backgroundColor: tone.soft }]}>
              <Icon.trophy size={11} color={tone.solid} />
              <Text style={[styles.rankText, { color: tone.ink }]}>
                #{Sx.rankToday} of {Sx.rankTotal}
              </Text>
            </View>
          </View>
          <View style={styles.weekRow}>
            {Sx.week.map((on, i) => (
              <View key={i} style={styles.weekCol}>
                <View
                  style={[
                    styles.weekCell,
                    {
                      backgroundColor: on ? tone.solid : T.surfaceAlt,
                      borderColor: on ? tone.solid : T.line,
                    },
                  ]}
                >
                  {on ? <Icon.check size={10} color={inkOn(tone.solid)} /> : null}
                </View>
                <Text style={styles.weekLabel}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'][i]}</Text>
              </View>
            ))}
          </View>
          <View style={styles.progStats}>
            {[
              { v: String(Sx.streak), l: 'streak' },
              { v: `${Sx.accuracy}%`, l: 'accuracy' },
              { v: String(Sx.solvedTotal), l: 'solved' },
              { v: Sx.avgTime, l: 'avg' },
            ].map((s, i) => (
              <View key={i} style={{ flex: 1 }}>
                <Text style={styles.progStatV}>{s.v}</Text>
                <Text style={styles.progStatL}>{s.l}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>

      <Celebration
        show={celebrate}
        onClose={() => setCelebrate(false)}
        xp={d.xp}
        accent={tone}
        title="Spot on!"
        subtitle={`${d.topic} — nailed it.`}
        streak={Sx.streak + 1}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  qCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 16,
    overflow: 'hidden',
  },
  qHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  qHeadIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qHeadText: { fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5 },
  qText: { fontSize: 17, color: T.ink, lineHeight: 27, fontFamily: FONTS.sansMedium },
  figBox: {
    marginTop: 14,
    paddingTop: 14,
    paddingHorizontal: 14,
    paddingBottom: 10,
    backgroundColor: T.surfaceAlt,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
  },
  figCaption: {
    fontFamily: FONTS.mono,
    fontSize: 10.5,
    color: T.mutedSoft,
    textAlign: 'center',
    marginTop: 8,
  },
  opt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 15,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  optMark: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optMarkText: { fontFamily: FONTS.monoBold, fontSize: 12.5 },
  optText: { flex: 1, fontSize: 14.5, color: T.ink, fontFamily: FONTS.sansMedium },
  explain: { borderWidth: 1, borderRadius: 12, padding: 13 },
  explainHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  explainTitle: { fontFamily: FONTS.sansBold, fontSize: 13.5 },
  explainText: { fontSize: 13, color: T.ink, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: 9 },
  skipBtn: {
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    paddingHorizontal: 16,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipText: { fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: T.muted },
  progCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 15,
  },
  progHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 13 },
  progTitle: { fontFamily: FONTS.sansBold, fontSize: 13, color: T.ink },
  rankPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginLeft: 'auto',
    paddingVertical: 2,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  rankText: { fontFamily: FONTS.monoBold, fontSize: 11 },
  weekRow: { flexDirection: 'row', gap: 5, marginBottom: 13 },
  weekCol: { flex: 1, alignItems: 'center', gap: 4 },
  weekCell: {
    width: '100%',
    height: 24,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekLabel: { fontFamily: FONTS.mono, fontSize: 8.5, color: T.mutedSoft },
  progStats: { flexDirection: 'row', gap: 10 },
  progStatV: { fontFamily: FONTS.monoBold, fontSize: 15, color: T.ink },
  progStatL: {
    fontFamily: FONTS.mono,
    fontSize: 8.5,
    color: T.mutedSoft,
    textTransform: 'uppercase',
  },
});
