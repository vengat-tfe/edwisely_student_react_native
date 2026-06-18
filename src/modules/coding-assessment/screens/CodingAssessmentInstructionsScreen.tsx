// Test overview: stats, problem list, instructions, agree checkbox, start CTA.
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { EmptyState, Loader, Screen, Touchable } from '@core/components';
import { useTranslation } from '@core/i18n';
import { useAppDispatch } from '@store/hooks';

import { Icon } from '../components/icons';
import { useCodingAssessmentDetail } from '../hooks/useCodingAssessment';
import { initSession } from '../store/slice';
import { T, FONTS, diffColor } from '../theme';
import type { CodingAssessmentStackParamList, Language, Problem } from '../types';

type Props = NativeStackScreenProps<CodingAssessmentStackParamList, 'CodingAssessmentInstructions'>;

export const CodingAssessmentInstructionsScreen = ({ route, navigation }: Props): JSX.Element => {
  const { id } = route.params;
  const { data: test, isLoading } = useCodingAssessmentDetail(id);
  const dispatch = useAppDispatch();
  const { t } = useTranslation();
  const [agreed, setAgreed] = useState(false);

  if (isLoading) {
    return (
      <Screen scroll={false} style={styles.screen}>
        <Loader label={t('codingAssessment.loading')} color={T.primary} />
      </Screen>
    );
  }

  if (!test) {
    return (
      <Screen scroll={false} style={styles.screen}>
        <EmptyState title={t('states.emptyTitle')} body={t('states.emptyBody')} />
      </Screen>
    );
  }

  if (test.alreadyStarted) {
    return (
      <Screen scroll={false} style={styles.screen}>
        <View style={styles.alreadyStartedWrap}>
          <View style={styles.alreadyStartedBox}>
            <Text style={styles.alreadyStartedTitle}>Test has already started</Text>
            <Text style={styles.alreadyStartedSub}>
              This test is already in progress. Please contact your instructor for assistance.
            </Text>
            <View style={styles.alreadyStartedActions}>
              <Touchable onPress={() => navigation.goBack()} style={styles.cancelBtn}>
                <Text style={styles.cancelBtnTx}>Cancel</Text>
              </Touchable>
              <View style={[styles.goToTestBtn, styles.goToTestBtnDisabled]}>
                <Text style={styles.goToTestBtnTx}>Go to test</Text>
              </View>
            </View>
          </View>
        </View>
      </Screen>
    );
  }

  const handleStart = () => {
    if (!agreed) return;
    const defaultLang = test.languages[0] as Language;
    dispatch(
      initSession({
        testId: test.id,
        numericTestId: parseInt(test.id, 10) || 0,
        collegeSubjectMappingId: test.collegeSubjectMappingId,
        secs: test.durationMin * 60,
        langs: test.problems.map(() => defaultLang),
        codes: test.problems.map((p: Problem) => p.starter?.[defaultLang] ?? ''),
      }),
    );
    navigation.navigate('CodingAssessmentTest', { id: test.id });
  };

  const STATS = [
    { icon: 'code', label: t('codingAssessment.problems'), value: String(test.problems.length) },
    { icon: 'target', label: t('codingAssessment.totalMarks'), value: String(test.totalMarks) },
    {
      icon: 'clock',
      label: t('codingAssessment.duration'),
      value: `${test.durationMin} ${t('codingAssessment.min')}`,
    },
    {
      icon: 'terminal',
      label: t('codingAssessment.languages'),
      value: String(test.languages.length),
    },
  ];

  return (
    <Screen scroll={false} padded={false} style={styles.screen}>
      {/* Gradient header */}
      <View style={styles.gradHead}>
        <View style={styles.hex} />
        <View style={styles.headRow}>
          <Touchable onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Icon name="back" size={18} color="#fff" />
          </Touchable>
          <View>
            <Text style={styles.eyebrow}>{t('codingAssessment.codingTest')}</Text>
            <Text style={styles.eyebrowSub}>
              {test.course} · {test.code}
            </Text>
          </View>
        </View>
        <Text style={styles.gradEyebrow}>{t('codingAssessment.instructionsSubtitle')}</Text>
        <Text style={styles.gradTitle}>{test.title}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Stats grid */}
        <View style={styles.statGrid}>
          {STATS.map((s) => (
            <View key={s.label} style={styles.stat}>
              <View style={styles.statLabel}>
                <Icon name={s.icon} size={14} color={T.primary} />
                <Text style={styles.statLabelTx}>{s.label}</Text>
              </View>
              <Text style={styles.statValue}>{s.value}</Text>
            </View>
          ))}
        </View>

        {/* Problems card */}
        <View style={styles.card}>
          <Text style={styles.cardEyebrow}>{t('codingAssessment.problems').toUpperCase()}</Text>
          <View style={{ gap: 10 }}>
            {test.problems.map((p: Problem, i: number) => (
              <View key={p.id} style={styles.problemRow}>
                <View style={styles.problemNum}>
                  <Text style={styles.problemNumTx}>{i + 1}</Text>
                </View>
                <Text style={styles.problemTitle} numberOfLines={1}>
                  {p.title}
                </Text>
                <Text style={[styles.problemDiff, { color: diffColor(p.difficulty) }]}>
                  {p.difficulty}
                </Text>
                <Text style={styles.problemPts}>
                  {p.marks} {t('codingAssessment.pts')}
                </Text>
              </View>
            ))}
          </View>
          <View style={styles.langsRow}>
            <Text style={styles.langsLabel}>{t('codingAssessment.languages').toUpperCase()}</Text>
            {test.languages.map((l: Language) => (
              <View key={l} style={styles.langChip}>
                <Text style={styles.langChipTx}>{l}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* How it works */}
        <View style={styles.insHead}>
          <Text style={styles.insHeadTitle}>{t('codingAssessment.howItWorks')}</Text>
          <Text style={styles.insHeadSub}>· {t('codingAssessment.readBefore')}</Text>
        </View>
        {test.instructions.map((ins: string, i: number) => (
          <View key={i} style={styles.insCard}>
            <View style={styles.insNum}>
              <Text style={styles.insNumTx}>{i + 1}</Text>
            </View>
            <Text style={styles.insTx}>{ins}</Text>
          </View>
        ))}

        {/* Warning banner */}
        <View style={styles.warnBanner}>
          <Icon name="shield" size={18} color={T.warning} />
          <Text style={styles.warnTx}>
            {'This is a '}
            <Text style={{ fontFamily: FONTS.sansBold }}>timed</Text>
            {', '}
            <Text style={{ fontFamily: FONTS.sansBold }}>monitored</Text>
            {` test. The ${test.durationMin}-minute clock starts when you begin and auto-submits at 0:00. Tab switches and outside copy/paste are flagged.`}
          </Text>
        </View>

        {/* Agree row */}
        <Touchable
          onPress={() => setAgreed((v) => !v)}
          style={[styles.agreeRow, agreed && styles.agreeRowOn]}
        >
          <View style={[styles.checkbox, agreed && styles.checkboxOn]}>
            {agreed && <Icon name="check" size={13} color="#fff" strokeWidth={2.4} />}
          </View>
          <Text style={styles.agreeTx}>{t('codingAssessment.agree')}</Text>
        </Touchable>
      </ScrollView>

      {/* Sticky CTA */}
      <View style={styles.stickyCta}>
        <Touchable
          onPress={handleStart}
          style={[styles.startBtn, !agreed && styles.startBtnDisabled]}
          disabled={!agreed}
        >
          <Icon name="code" size={16} color="#fff" />
          <Text style={styles.startBtnTx}>{t('codingAssessment.startCodingTest')}</Text>
        </Touchable>
      </View>
    </Screen>
  );
};

const styles = StyleSheet.create({
  screen: { backgroundColor: T.bg, flex: 1 },
  gradHead: {
    backgroundColor: T.gradStart,
    paddingTop: 22,
    paddingHorizontal: 18,
    paddingBottom: 22,
    overflow: 'hidden',
  },
  hex: {
    position: 'absolute',
    top: -28,
    right: -32,
    width: 180,
    height: 180,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.09)',
    transform: [{ rotate: '20deg' }],
  },
  headRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { fontSize: 15, fontFamily: FONTS.sansBold, color: '#fff', letterSpacing: -0.1 },
  eyebrowSub: {
    fontSize: 11.5,
    fontFamily: FONTS.mono,
    color: 'rgba(255,255,255,0.82)',
    marginTop: 2,
  },
  gradEyebrow: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: 'rgba(255,255,255,0.82)',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: 15,
  },
  gradTitle: {
    fontSize: 25,
    fontFamily: FONTS.serif,
    color: '#fff',
    marginTop: 4,
    letterSpacing: -0.4,
    lineHeight: 30,
  },
  scroll: { padding: 16, paddingBottom: 24 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 11, marginBottom: 11 },
  stat: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: T.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: T.line,
    padding: 13,
  },
  statLabel: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  statLabelTx: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  statValue: {
    fontSize: 19,
    fontFamily: FONTS.monoBold,
    color: T.ink,
    marginTop: 7,
    letterSpacing: -0.3,
  },
  card: {
    backgroundColor: T.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: T.line,
    padding: 15,
    marginBottom: 4,
  },
  cardEyebrow: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 11,
  },
  problemRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  problemNum: {
    width: 24,
    height: 24,
    borderRadius: 7,
    backgroundColor: T.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  problemNumTx: { fontFamily: FONTS.monoBold, fontSize: 12, color: T.primaryInk },
  problemTitle: { flex: 1, fontSize: 13, fontFamily: FONTS.sansSemiBold, color: T.ink },
  problemDiff: { fontSize: 10, fontFamily: FONTS.monoBold },
  problemPts: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft },
  langsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginTop: 12 },
  langsLabel: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: T.muted, letterSpacing: 0.4 },
  langChip: {
    backgroundColor: T.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  langChipTx: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.primaryInk },
  insHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    marginTop: 20,
    marginBottom: 11,
  },
  insHeadTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink, letterSpacing: -0.1 },
  insHeadSub: {
    fontSize: 10.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  insCard: {
    flexDirection: 'row',
    gap: 11,
    alignItems: 'flex-start',
    backgroundColor: T.surface,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: T.line,
    padding: 12,
    marginBottom: 9,
  },
  insNum: {
    width: 22,
    height: 22,
    borderRadius: 7,
    backgroundColor: T.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  insNumTx: { fontFamily: FONTS.monoBold, fontSize: 11, color: T.primaryInk },
  insTx: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 19 },
  warnBanner: {
    flexDirection: 'row',
    gap: 11,
    backgroundColor: 'rgba(194,129,12,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(194,129,12,0.32)',
    borderRadius: 12,
    padding: 12,
    marginTop: 6,
    marginBottom: 11,
  },
  warnTx: { flex: 1, fontSize: 12.5, color: T.ink, lineHeight: 19 },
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
  agreeRowOn: { borderColor: T.primary, backgroundColor: T.primarySoft },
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
  checkboxOn: { backgroundColor: T.primary, borderWidth: 0 },
  agreeTx: { flex: 1, fontSize: 12.5, color: T.ink, lineHeight: 19 },
  stickyCta: { padding: 13, borderTopWidth: 1, borderTopColor: T.line, backgroundColor: T.surface },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 13,
    backgroundColor: T.primary,
  },
  startBtnDisabled: { opacity: 0.55 },
  startBtnTx: { fontSize: 15, fontFamily: FONTS.sansSemiBold, color: '#fff' },
  alreadyStartedWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  alreadyStartedBox: {
    backgroundColor: T.dangerSoft,
    borderRadius: 18,
    padding: 28,
    alignItems: 'center',
    width: '100%',
    maxWidth: 360,
    borderWidth: 1,
    borderColor: `${T.danger}40`,
  },
  alreadyStartedTitle: {
    fontSize: 20,
    fontFamily: FONTS.sansBold,
    color: T.danger,
    textAlign: 'center',
    marginBottom: 10,
    letterSpacing: -0.3,
  },
  alreadyStartedSub: {
    fontSize: 13.5,
    fontFamily: FONTS.sans,
    color: T.muted,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  alreadyStartedActions: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  cancelBtn: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
  },
  cancelBtnTx: { fontSize: 15, fontFamily: FONTS.sansBold, color: T.ink },
  goToTestBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 13,
    backgroundColor: T.danger,
    alignItems: 'center',
  },
  goToTestBtnDisabled: { opacity: 0.35 },
  goToTestBtnTx: { fontSize: 15, fontFamily: FONTS.sansBold, color: '#fff' },
});
