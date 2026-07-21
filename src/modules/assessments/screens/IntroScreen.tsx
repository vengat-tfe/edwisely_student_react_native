// Assessment intro — 1:1 with the prototype's Intro. Dark tone hero, detail grid,
// sections (objective) / adaptive note, instructions, monitored warning, agree gate.
// Objective tests with a `testId` load real metadata (getObjectiveTestDetails) and
// gate Start on test/student status; the adaptive flow stays on fake data.
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader, Touchable } from '@core/components';
import { showAlert } from '@core/utils';

import { cardStyle, Eyebrow, GradientHeader, PrimaryButton, SecHead } from '../components';
import { ADP, OBJ } from '../data/assessments';
import { useAdaptiveInit } from '../hooks/useAdaptiveRunner';
import { objErrorMessage, useObjectiveDetails } from '../hooks/useObjectiveTest';
import { Icon, type IconName } from '../Icons';
import type { AdaptiveInit, AdaptiveQ } from '../services/adaptiveApi';
import type { AssessmentsStackParamList, ObjTestVM } from '../types';
import { FONTS, inkOn, ST, T, toneOf } from '../theme';

type Detail = { i: IconName; v: string; l: string };
type SectionRow = { name: string; range: string };

// The API has no instructions list — show a generic monitored-test set for objective.
const OBJ_INSTRUCTIONS = [
  'Read each question carefully before selecting your answer.',
  'Use the palette and Prev / Next to move between questions.',
  'Mark questions for review and revisit them before you submit.',
  'The timer runs continuously and the test auto-submits when it ends.',
  'Do not switch apps or tabs — it is logged and may auto-submit your test.',
];

// Adaptive has no instructions from the API either — keep these duration-agnostic (the real
// duration + marking are shown in the detail grid, so don't hard-code "20 minutes" / "no
// negative marking" like the mock does).
const ADP_INSTRUCTIONS = [
  'This is an adaptive test: the difficulty of each question adjusts to your performance.',
  'The total time is fixed, but the number of questions is not predetermined — they keep coming until time runs out.',
  'You cannot go back to a previous question. Submit each question to receive the next one.',
  'The timer runs continuously and the test auto-submits when it ends.',
  'Do not switch apps or tabs — it is logged and may auto-submit your test.',
];

interface IntroView {
  kindLabel: string;
  course: string;
  code: string;
  title: string;
  details: Detail[];
  sections: SectionRow[] | null;
  adaptiveNote: boolean;
  instructions: string[];
  startEnabled: boolean;
  startLabel: string;
  gate: string | null; // non-null ⇒ blocked (shown instead of the agree gate)
}

// Cumulative Q ranges from per-section counts (API gives counts, not index ranges).
const objSections = (vm: ObjTestVM): SectionRow[] => {
  let start = 1;
  return vm.sections.map((s) => {
    const end = start + Math.max(0, s.questionCount) - 1;
    const row = { name: s.name, range: s.questionCount > 0 ? `Q${start}–${end}` : '—' };
    start = end + 1;
    return row;
  });
};

const objMarking = (vm: ObjTestVM): string => {
  if (vm.sections.length === 0) return '—';
  const first = vm.sections[0]!;
  const uniform = vm.sections.every(
    (s) => s.marks === first.marks && s.negativeMarks === first.negativeMarks,
  );
  if (!uniform) return 'Varies';
  return `+${first.marks}${first.negativeMarks ? ` / −${Math.abs(first.negativeMarks)}` : ''}`;
};

const objGate = (vm: ObjTestVM): { gate: string | null; startLabel: string } => {
  if (vm.alreadySubmitted || vm.studentStatus === 'submitted')
    return { gate: 'You have already submitted this test.', startLabel: 'Submitted' };
  if (vm.testStatus === 'scheduled')
    return { gate: 'This test has not started yet.', startLabel: 'Not started' };
  if (vm.testStatus === 'ended' || vm.testStatus === 'released')
    return { gate: 'This test has closed.', startLabel: 'Closed' };
  if (vm.testStatus !== 'live')
    return { gate: 'This test is not available right now.', startLabel: 'Unavailable' };
  return { gate: null, startLabel: vm.resume ? 'Resume assessment' : 'Start assessment' };
};

const viewFromObjective = (vm: ObjTestVM): IntroView => {
  const { gate, startLabel } = objGate(vm);
  return {
    kindLabel: 'Objective Test',
    course: vm.subject,
    code: vm.faculty,
    title: vm.title,
    details: [
      { i: 'docs', v: String(vm.totalQuestions), l: 'questions' },
      { i: 'clock', v: `${Math.round(vm.durationSec / 60)} min`, l: 'duration' },
      { i: 'target', v: String(vm.totalMarks), l: 'total marks' },
      { i: 'zap', v: objMarking(vm), l: 'marking' },
    ],
    sections: objSections(vm),
    adaptiveNote: false,
    instructions: OBJ_INSTRUCTIONS,
    startEnabled: gate == null,
    startLabel,
    gate,
  };
};

// Per-question marking from the first served question (adaptive marks are per question).
const adpMarking = (q: AdaptiveQ | null): string => {
  if (!q) return '—';
  return `+${q.marks}${q.negativeMarks ? ` / −${Math.abs(q.negativeMarks)}` : ''}`;
};

// Real adaptive (init/getTest). Question count is "Adaptive" (not predetermined); duration +
// marking come from the API. The API carries no `code`/instructions, so those stay generic.
const viewFromAdaptive = (init: AdaptiveInit): IntroView => ({
  kindLabel: 'Adaptive Test',
  course: init.subjectName,
  code: '',
  title: init.name || 'Adaptive assessment',
  details: [
    { i: 'docs', v: 'Adaptive', l: 'question count' },
    { i: 'clock', v: `${Math.round(init.durationSec / 60)} min`, l: 'duration' },
    { i: 'zap', v: adpMarking(init.first), l: 'marking' },
  ],
  sections: null,
  adaptiveNote: true,
  instructions: ADP_INSTRUCTIONS,
  startEnabled: true,
  startLabel: 'Start assessment',
  gate: null,
});

// Fake adaptive (or objective-without-testId) — mirrors the original prototype data.
const viewFromFake = (kind: 'obj' | 'adp'): IntroView => {
  const A = kind === 'obj' ? OBJ : ADP;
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
  return {
    kindLabel: A.kindLabel,
    course: A.course,
    code: A.code,
    title: A.title,
    details,
    sections:
      A.kind === 'obj'
        ? A.sections.map((s) => ({ name: s.name, range: `Q${s.from + 1}–${s.to + 1}` }))
        : null,
    adaptiveNote: A.kind === 'adp',
    instructions: A.instructions,
    startEnabled: true,
    startLabel: 'Start assessment',
    gate: null,
  };
};

export const IntroScreen = (): JSX.Element => {
  const navigation = useNavigation<NativeStackNavigationProp<AssessmentsStackParamList>>();
  const insets = useSafeAreaInsets();
  const { params } = useRoute<RouteProp<AssessmentsStackParamList, 'AssessmentsIntro'>>();
  const isRealObjective = params.kind === 'obj' && params.testId != null;
  const isRealAdaptive = params.kind === 'adp' && params.testId != null;
  const testId = params.testId ?? 0;
  const detailsQ = useObjectiveDetails(isRealObjective ? testId : 0);
  const initQ = useAdaptiveInit(isRealAdaptive ? testId : 0);
  const tone = toneOf(params.kind);
  const [agreed, setAgreed] = useState(false);

  // The real fetch in play for this screen (objective details or adaptive init), or null.
  const realQ = isRealObjective ? detailsQ : isRealAdaptive ? initQ : null;

  const heroTitle = isRealObjective
    ? (detailsQ.data?.title ?? 'Assessment')
    : isRealAdaptive
      ? (initQ.data?.name ?? 'Assessment')
      : undefined;

  // ANY error opening the test (403/404/409/422 — attempts exceeded, closed, not found,
  // …, or offline) is terminal: the student can't proceed. Show the backend/offline
  // message in an OK alert and CLOSE the page on OK — no inline "something went wrong".
  // Guarded so it fires once.
  const alertedRef = useRef(false);
  useEffect(() => {
    if (!realQ?.isError || alertedRef.current) return;
    alertedRef.current = true;
    showAlert(objErrorMessage(realQ.error), () => navigation.goBack());
  }, [realQ, navigation]);

  const hero = (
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
          <Text style={styles.heroKind}>
            {isRealObjective ? 'Objective Test' : isRealAdaptive ? 'Adaptive Test' : ''}
          </Text>
        </View>
      </View>
      <Text style={styles.heroEyebrow}>ASSESSMENT</Text>
      {heroTitle ? <Text style={styles.heroTitle}>{heroTitle}</Text> : null}
    </GradientHeader>
  );

  // Loading / error only apply to a real fetch (objective details or adaptive init). Both just
  // show the loader — on error the alert above closes the page, so there's no inline error state.
  if (realQ && (realQ.isPending || realQ.isError)) {
    return (
      <View style={styles.screen}>
        {hero}
        <Loader />
      </View>
    );
  }

  const v: IntroView =
    isRealObjective && detailsQ.data
      ? viewFromObjective(detailsQ.data)
      : isRealAdaptive && initQ.data
        ? viewFromAdaptive(initQ.data)
        : viewFromFake(params.kind);

  const start = (): void => {
    if (!v.startEnabled || (v.gate == null && !agreed)) return;
    // REPLACE so the Intro is dropped from the stack — returning from the test skips it.
    if (params.kind === 'adp')
      navigation.replace('AdaptiveExam', { testId, origin: params.origin });
    // REPLACE (not navigate) so the instructions screen is removed from the stack — coming
    // back from the test (submit / exit / a "closed" error) skips the Intro entirely.
    else
      navigation.replace('ObjectiveExam', {
        testId,
        title: detailsQ.data?.title,
        doe: detailsQ.data?.doe,
        origin: params.origin,
      });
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
            <Text style={styles.heroKind}>{v.kindLabel}</Text>
            <Text style={styles.heroCode}>
              {v.course}
              {v.code ? ` · ${v.code}` : ''}
            </Text>
          </View>
        </View>
        <Text style={styles.heroEyebrow}>ASSESSMENT</Text>
        <Text style={styles.heroTitle}>{v.title}</Text>
      </GradientHeader>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {/* detail grid */}
        <View style={styles.grid}>
          {v.details.map((d) => {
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

        {v.sections ? (
          <View style={cardStyle}>
            <Eyebrow>Sections</Eyebrow>
            <View style={{ gap: 9, marginTop: 11 }}>
              {v.sections.map((s, i) => (
                <View key={`${s.name}-${i}`} style={styles.sectionRow}>
                  <View style={[styles.sectionNum, { backgroundColor: tone.soft }]}>
                    <Text style={[styles.sectionNumText, { color: tone.ink }]}>{i + 1}</Text>
                  </View>
                  <Text style={styles.sectionName}>{s.name}</Text>
                  <Text style={styles.sectionRange}>{s.range}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : v.adaptiveNote ? (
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
        ) : null}

        <View>
          <SecHead label="Instructions" eyebrow="read before you start" />
          <View style={{ gap: 9 }}>
            {v.instructions.map((ins, i) => (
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

        {v.gate ? (
          <View style={styles.gateBox}>
            <Icon.bell size={15} color={ST.danger} style={{ marginTop: 1 }} />
            <Text style={styles.gateText}>{v.gate}</Text>
          </View>
        ) : (
          <Touchable
            accessibilityLabel="Agree"
            onPress={() => setAgreed((x) => !x)}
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
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <PrimaryButton
          label={v.startLabel}
          bg={tone.solid}
          height={50}
          fontSize={15}
          full
          disabled={!v.startEnabled || (v.gate == null && !agreed)}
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
  gateBox: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: `${ST.danger}10`,
    borderWidth: 1,
    borderColor: `${ST.danger}40`,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 15,
  },
  gateText: { flex: 1, fontSize: 13, color: T.ink, lineHeight: 19, fontFamily: FONTS.sansSemibold },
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
