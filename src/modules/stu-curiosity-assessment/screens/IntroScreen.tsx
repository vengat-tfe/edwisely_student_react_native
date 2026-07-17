// Intro — details + instructions before starting (prototype "Intro").
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader, Touchable } from '@core/components';
import { showToast } from '@core/utils';

import { Eyebrow, HeroBackground, cardStyle } from '../components';
import { useCuriosityAttemptPreview } from '../hooks/useStuCuriosityAssessment';
import { Icon, type IconProps } from '../Icons';
import { FONTS, PRIMARY, ST, T } from '../theme';
import type { StuCuriosityAssessmentStackParamList } from '../types';

type Nav = NativeStackNavigationProp<StuCuriosityAssessmentStackParamList, 'Intro'>;
type Route = RouteProp<StuCuriosityAssessmentStackParamList, 'Intro'>;

const buildSteps = (questionCount: number): { title: string; body: string }[] => [
  {
    title: 'Read the passage first',
    body: 'A short primer opens the assessment. Read it through before you ask.',
  },
  {
    title: `Ask up to ${questionCount} question${questionCount !== 1 ? 's' : ''}`,
    body: 'Type questions that probe the idea. Strong ones compare concepts or stress-test a defense.',
  },
  {
    title: 'Each question is AI-scored',
    body: 'As you go, you see a score out of 10 and a breakdown across relevance, depth, and Bloom level.',
  },
  {
    title: 'Full feedback in your results',
    body: 'Coaching and a stronger rewrite for each question are revealed once you submit — not during the attempt.',
  },
  {
    title: 'Timed — end any time',
    body: 'End the assessment whenever you’re done; answered questions are scored.',
  },
];

export const IntroScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const { data, isLoading, isError, error } = useCuriosityAttemptPreview(params.assessmentId);
  const [agreed, setAgreed] = useState(false);
  const redirectedRef = useRef(false);

  // An invalid/expired id (403/404/409) — block the screen and bounce back
  // instead of the global error popup, same pattern as the live/results calls.
  useEffect(() => {
    if (isError && !redirectedRef.current) {
      redirectedRef.current = true;
      showToast(typeof error.details === 'string' ? error.details : 'Something went wrong.');
      navigation.goBack();
    }
  }, [isError, error, navigation]);

  if (isError || isLoading || !data) {
    return (
      <View style={styles.screen}>
        <Loader
          label="Loading assessment…"
          color={PRIMARY.solid}
          labelStyle={{ fontFamily: FONTS.serif }}
        />
      </View>
    );
  }

  // Attempt/Best score aren't returned by the preview endpoint (no attempt
  // exists yet before the student starts) — omitted rather than shown blank.
  const details: { icon: (p: IconProps) => JSX.Element; label: string; value: string }[] = [
    { icon: Icon.book, label: 'Questions', value: `${data.question_count} to ask` },
    { icon: Icon.clock, label: 'Est. time', value: `${Math.round(data.timelimit / 60)} min` },
  ];

  return (
    <View style={styles.screen}>
      <View style={[styles.hero, { paddingTop: insets.top + 16 }]}>
        <HeroBackground />
        <View style={styles.heroTopRow}>
          <Touchable
            accessibilityLabel="Back"
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
          >
            <Icon.chevronLeft size={17} color="#fff" />
          </Touchable>
          <View style={{ flex: 1, minWidth: 0 }}>
            {/* Not returned by the preview endpoint yet — blank until it is. */}
            <Text style={styles.heroKind}>{''}</Text>
            <Text style={styles.heroCourse}>{''}</Text>
          </View>
        </View>
        <Text style={styles.heroEyebrow}>ASSESSMENT</Text>
        <Text style={styles.heroTitle}>{data.name}</Text>
        <Text style={styles.heroTagline}>
          Don&rsquo;t answer — <Text style={styles.heroTaglineItalic}>ask</Text>. This assessment
          scores the quality of the questions you raise about the passage.
        </Text>
      </View>

      <ScrollView
        style={styles.flex1}
        contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 16 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.detailsGrid}>
          {details.map((d) => (
            <View key={d.label} style={[cardStyle({ padding: 13 }), styles.detailCell]}>
              <View style={styles.detailHead}>
                <d.icon size={14} color={PRIMARY.solid} />
                <Eyebrow>{d.label}</Eyebrow>
              </View>
              <Text style={styles.detailValue}>{d.value}</Text>
            </View>
          ))}
        </View>

        <View style={cardStyle()}>
          <Eyebrow>What we measure</Eyebrow>
          <View style={styles.measureRow}>
            {[
              ['Relevance', 'To the passage'],
              ['Depth', 'Beyond definitions'],
              ["Bloom's", 'Cognitive level'],
            ].map(([title, sub]) => (
              <View key={title} style={styles.measureCell}>
                <Text style={styles.measureTitle}>{title}</Text>
                <Text style={styles.measureSub}>{sub}</Text>
              </View>
            ))}
          </View>
        </View>

        <View>
          <View style={styles.stepsHead}>
            <Text style={styles.stepsTitle}>How it works</Text>
            <Text style={styles.stepsEyebrow}>· instructions</Text>
          </View>
          <View style={{ gap: 9 }}>
            {buildSteps(data.question_count).map((step, i) => (
              <View key={step.title} style={[cardStyle(), styles.stepRow]}>
                <View style={styles.stepIndex}>
                  <Text style={styles.stepIndexText}>{i + 1}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.stepTitle}>{step.title}</Text>
                  <Text style={styles.stepBody}>{step.body}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.warnBanner}>
          <Icon.shield size={15} color={ST.warning} style={{ marginTop: 2 }} />
          <Text style={styles.warnText}>
            This is a <Text style={styles.warnTextBold}>timed, monitored</Text> test. The countdown
            starts when you open the passage and runs until you submit.{' '}
            <Text style={styles.warnTextBold}>There&rsquo;s no pause</Text> — end the assessment
            when you&rsquo;re ready.
          </Text>
        </View>

        <Touchable
          accessibilityLabel="Agree to the instructions"
          onPress={() => setAgreed((v) => !v)}
          style={[styles.agreeRow, agreed && styles.agreeRowOn]}
        >
          <View style={[styles.checkbox, agreed && styles.checkboxOn]}>
            {agreed ? <Icon.check size={13} color="#fff" /> : null}
          </View>
          <Text style={styles.agreeText}>
            I&rsquo;ve read the instructions and am ready to begin this assessment. I understand
            that a live countdown timer will start when I proceed.
          </Text>
        </Touchable>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Touchable
          accessibilityLabel={params.attempted ? 'Resume assessment' : 'Start assessment'}
          disabled={!agreed}
          onPress={() => navigation.navigate('Assessment', { assessmentId: String(data.id) })}
          style={[styles.startBtn, !agreed && styles.startBtnDisabled]}
        >
          <Icon.play size={15} color="#fff" />
          <Text style={styles.startBtnText}>
            {params.attempted ? 'Resume assessment' : 'Start assessment'}
          </Text>
        </Touchable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  flex1: { flex: 1 },
  hero: { overflow: 'hidden', paddingBottom: 22, paddingHorizontal: 18 },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 14 },
  backBtn: {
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
  heroCourse: {
    fontFamily: FONTS.mono,
    fontSize: 9.5,
    color: 'rgba(255,255,255,0.75)',
    marginTop: 1,
  },
  heroEyebrow: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: 'rgba(255,255,255,0.85)',
    letterSpacing: 0.5,
  },
  heroTitle: {
    fontFamily: FONTS.serif,
    fontSize: 26,
    color: '#fff',
    letterSpacing: -0.4,
    marginTop: 6,
    lineHeight: 30,
  },
  heroTagline: { fontSize: 12.5, color: 'rgba(255,255,255,0.88)', marginTop: 7, lineHeight: 18 },
  heroTaglineItalic: { fontFamily: FONTS.serifItalic, letterSpacing: 0.3 },
  detailsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  detailCell: { width: '47.5%' },
  detailHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  detailValue: { fontSize: 16, fontFamily: FONTS.sansBold, color: T.ink, marginTop: 6 },
  measureRow: { flexDirection: 'row', gap: 8, marginTop: 11 },
  measureCell: {
    flex: 1,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 11,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
  },
  measureTitle: { fontFamily: FONTS.serif, fontSize: 14, color: T.ink },
  measureSub: {
    fontSize: 9.5,
    color: T.mutedSoft,
    marginTop: 3,
    textAlign: 'center',
    lineHeight: 13,
  },
  stepsHead: { flexDirection: 'row', alignItems: 'baseline', gap: 7, marginBottom: 10 },
  stepsTitle: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: FONTS.sansBold,
    color: T.ink,
    letterSpacing: -0.1,
  },
  stepsEyebrow: {
    fontSize: 10.5,
    color: T.mutedSoft,
    fontFamily: FONTS.mono,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  stepRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  stepIndex: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: PRIMARY.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepIndexText: { fontFamily: FONTS.monoBold, fontSize: 12, color: PRIMARY.ink },
  stepTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  stepBody: { fontSize: 12.5, color: T.muted, marginTop: 2, lineHeight: 18 },
  warnBanner: {
    flexDirection: 'row',
    gap: 11,
    backgroundColor: `${ST.warning}1A`,
    borderWidth: 1,
    borderColor: `${ST.warning}52`,
    borderRadius: 12,
    padding: 12,
  },
  warnText: { flex: 1, fontSize: 12.5, color: T.ink, lineHeight: 19 },
  warnTextBold: { fontFamily: FONTS.sansBold },
  agreeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    padding: 13,
  },
  agreeRowOn: { borderColor: PRIMARY.solid, backgroundColor: PRIMARY.soft },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    marginTop: 1,
    borderWidth: 1.5,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  checkboxOn: { backgroundColor: PRIMARY.solid, borderWidth: 0 },
  agreeText: { flex: 1, fontSize: 12.5, color: T.ink, lineHeight: 19 },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 50,
    borderRadius: 9,
    backgroundColor: PRIMARY.solid,
  },
  startBtnDisabled: { opacity: 0.55 },
  startBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 15, color: '#fff' },
});
