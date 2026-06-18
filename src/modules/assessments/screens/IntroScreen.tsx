// Assessment intro — 1:1 with the prototype's Intro. Dark tone hero, detail grid,
// sections (objective) / adaptive note, instructions, monitored warning, agree gate.
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { cardStyle, Eyebrow, GradientHeader, PrimaryButton, SecHead } from '../components';
import { ADP, OBJ } from '../data/assessments';
import { Icon, type IconName } from '../Icons';
import type { Assessment, AssessmentsStackParamList } from '../types';
import { FONTS, inkOn, ST, T, toneOf } from '../theme';

type Detail = { i: IconName; v: string; l: string };

export const IntroScreen = (): JSX.Element => {
  const navigation = useNavigation<NativeStackNavigationProp<AssessmentsStackParamList>>();
  const insets = useSafeAreaInsets();
  const { params } = useRoute<RouteProp<AssessmentsStackParamList, 'AssessmentsIntro'>>();
  const A: Assessment = params.kind === 'obj' ? OBJ : ADP;
  const tone = toneOf(A.kind);
  const [agreed, setAgreed] = useState(false);

  const details: Detail[] = [];
  if (A.kind === 'obj') details.push({ i: 'docs', v: String(A.questions.length), l: 'questions' });
  else details.push({ i: 'docs', v: 'Adaptive', l: 'question count' });
  details.push({ i: 'clock', v: `${A.durationMin} min`, l: 'duration' });
  if (A.kind === 'obj') details.push({ i: 'target', v: String(A.totalMarks), l: 'total marks' });
  details.push({
    i: 'zap',
    v: `+${A.marksPerQ}${A.negativeMark ? ` / −${A.negativeMark}` : ''}`,
    l: 'marking',
  });

  const start = (): void => {
    if (!agreed) return;
    navigation.navigate(A.kind === 'obj' ? 'ObjectiveExam' : 'AdaptiveExam');
  };

  return (
    <View style={styles.screen}>
      <GradientHeader
        from={tone.ink}
        to={tone.solid}
        style={{ paddingTop: insets.top + 8, paddingHorizontal: 18, paddingBottom: 22 }}
      >
        <View style={styles.heroRow}>
          <Touchable
            accessibilityLabel="Back"
            onPress={() => navigation.goBack()}
            style={styles.heroBack}
          >
            <Icon.chevronLeft size={17} color="#fff" />
          </Touchable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.heroKind}>{A.kindLabel}</Text>
            <Text style={styles.heroCode}>
              {A.course} · {A.code}
            </Text>
          </View>
        </View>
        <Text style={styles.heroEyebrow}>ASSESSMENT</Text>
        <Text style={styles.heroTitle}>{A.title}</Text>
      </GradientHeader>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {/* detail grid */}
        <View style={styles.grid}>
          {details.map((d) => {
            const DI = Icon[d.i];
            return (
              <View key={d.l} style={[cardStyle, styles.detailCard]}>
                <View style={styles.detailHead}>
                  <DI size={14} color={tone.solid} />
                  <Eyebrow>{d.l}</Eyebrow>
                </View>
                <Text style={styles.detailVal}>{d.v}</Text>
              </View>
            );
          })}
        </View>

        {A.kind === 'obj' ? (
          <View style={cardStyle}>
            <Eyebrow>Sections</Eyebrow>
            <View style={{ gap: 9, marginTop: 11 }}>
              {A.sections.map((s, i) => (
                <View key={s.name} style={styles.sectionRow}>
                  <View style={[styles.sectionNum, { backgroundColor: tone.soft }]}>
                    <Text style={[styles.sectionNumText, { color: tone.ink }]}>{i + 1}</Text>
                  </View>
                  <Text style={styles.sectionName}>{s.name}</Text>
                  <Text style={styles.sectionRange}>
                    Q{s.from + 1}–{s.to + 1}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : (
          <View
            style={[
              cardStyle,
              styles.adaptiveNote,
              { backgroundColor: `${tone.solid}0C`, borderColor: `${tone.solid}33` },
            ]}
          >
            <Icon.zap size={17} color={tone.solid} style={{ marginTop: 1 }} />
            <Text style={styles.adaptiveNoteText}>
              Answer correctly and questions get <Text style={styles.bold}>harder</Text>; miss one
              and they ease off. You&apos;ll see your level adapt live.{' '}
              <Text style={styles.bold}>You can&apos;t return to a previous question.</Text>
            </Text>
          </View>
        )}

        <View>
          <SecHead label="Instructions" eyebrow="read before you start" />
          <View style={{ gap: 9 }}>
            {A.instructions.map((ins, i) => (
              <View key={i} style={[cardStyle, styles.insRow]}>
                <View style={[styles.insNum, { backgroundColor: tone.soft }]}>
                  <Text style={[styles.insNumText, { color: tone.ink }]}>{i + 1}</Text>
                </View>
                <Text style={styles.insText}>{ins}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.monitorBox}>
          <Icon.shield size={17} color={ST.warning} style={{ marginTop: 1 }} />
          <Text style={styles.monitorText}>
            This is a <Text style={styles.bold}>monitored</Text> assessment. Leaving the app,
            switching tabs, or losing network is logged. Repeated violations flag your attempt and
            auto-submit it.
          </Text>
        </View>

        <Touchable
          accessibilityLabel="Agree"
          onPress={() => setAgreed((v) => !v)}
          style={styles.agreeRow}
        >
          <View
            style={[
              styles.agreeBox,
              agreed
                ? { backgroundColor: tone.solid, borderWidth: 0 }
                : { borderWidth: 1.5, borderColor: T.line },
            ]}
          >
            {agreed ? <Icon.check size={13} color={inkOn(tone.solid)} /> : null}
          </View>
          <Text style={styles.agreeText}>
            I&apos;ve read the instructions and agree to take this assessment in monitored mode.
          </Text>
        </Touchable>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <PrimaryButton
          label="Start assessment"
          bg={tone.solid}
          height={50}
          fontSize={15}
          full
          disabled={!agreed}
          leading={<Icon.play size={15} color={inkOn(tone.solid)} />}
          onPress={start}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 14 },
  heroBack: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroKind: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: '#fff' },
  heroCode: { fontSize: 9.5, fontFamily: FONTS.mono, color: 'rgba(255,255,255,0.75)' },
  heroEyebrow: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    letterSpacing: 0.5,
    color: 'rgba(255,255,255,0.85)',
  },
  heroTitle: {
    fontFamily: FONTS.serif,
    fontSize: 25,
    color: '#fff',
    lineHeight: 28.5,
    letterSpacing: -0.4,
    marginTop: 6,
  },
  body: { paddingTop: 14, paddingHorizontal: 16, paddingBottom: 24, gap: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  detailCard: { width: '47.8%', flexGrow: 1, paddingVertical: 13, paddingHorizontal: 14 },
  detailHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  detailVal: { fontSize: 16, fontFamily: FONTS.monoBold, color: T.ink, marginTop: 6 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sectionNum: {
    width: 24,
    height: 24,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionNumText: { fontFamily: FONTS.monoBold, fontSize: 12 },
  sectionName: { flex: 1, fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  sectionRange: { fontSize: 11.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  adaptiveNote: { flexDirection: 'row', gap: 11, alignItems: 'flex-start' },
  adaptiveNoteText: { flex: 1, fontSize: 12.5, color: T.ink, lineHeight: 19 },
  bold: { fontFamily: FONTS.sansBold },
  insRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  insNum: {
    width: 24,
    height: 24,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  insNumText: { fontFamily: FONTS.monoBold, fontSize: 11.5 },
  insText: { flex: 1, fontSize: 13, color: T.muted, lineHeight: 20 },
  monitorBox: {
    flexDirection: 'row',
    gap: 11,
    backgroundColor: `${ST.warning}12`,
    borderWidth: 1,
    borderColor: `${ST.warning}44`,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 15,
  },
  monitorText: { flex: 1, fontSize: 12.5, color: T.ink, lineHeight: 19 },
  agreeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 11, padding: 2 },
  agreeBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    marginTop: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  agreeText: { flex: 1, fontSize: 13, color: T.ink, lineHeight: 19 },
  footer: {
    paddingTop: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
});
