// Test overview: stats, problem list, instructions, agree checkbox, start CTA.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQueryClient } from '@tanstack/react-query';

import { EmptyState, Loader, Screen, Touchable } from '@core/components';
import { env } from '@core/config/env';
import { useTranslation } from '@core/i18n';
import { showAlert, showToast } from '@core/utils';
import { useAppDispatch } from '@store/hooks';

import { Icon } from '../components/icons';
import { codingAssessmentKeys, useCodingAssessmentDetail } from '../hooks/useCodingAssessment';
import { codingAssessmentApi } from '../services/codingAssessmentApi';
import { initSession } from '../store/slice';
import { T, FONTS, diffColor, formatDurationMin } from '../theme';
import type { CodingAssessmentStackParamList, CodingTest, Language, Problem } from '../types';
import type { PreFlightFailure } from 'react-native-exam-guard';
import { requestExamAdmin, runPreFlightCheck } from 'react-native-exam-guard';

type Props = NativeStackScreenProps<CodingAssessmentStackParamList, 'CodingAssessmentInstructions'>;

export const CodingAssessmentInstructionsScreen = ({ route, navigation }: Props): JSX.Element => {
  const { id, attempted } = route.params;
  const { data: test, isLoading, error } = useCodingAssessmentDetail(id);
  const dispatch = useAppDispatch();
  const qc = useQueryClient();
  const { t } = useTranslation();
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    if (error) {
      showToast(error instanceof Error ? error.message : 'Failed to load assessment');
      navigation.goBack();
    }
  }, [error, navigation]);
  const [preflightChecking, setPreflightChecking] = useState(false);
  const [preflightFailures, setPreflightFailures] = useState<PreFlightFailure[]>([]);
  const [loadingProblems, setLoadingProblems] = useState(false);

  // Re-fetch getTestDetails + getTestProblems every time this screen regains focus for an
  // id it's ALREADY fetched before — e.g. tapping "Start Test"/"Resume Test" on Activity Wall
  // again for the same activity after a faculty change (extended duration/end-time) — so a
  // real re-entry never shows stale cached data (e.g. the OLD duration).
  //
  // "Already fetched before" is read off the QUERY CACHE, not a per-mount ref: React
  // Navigation unmounts/remounts this screen on every Activity Wall → Instructions
  // navigation, so a component-local ref can't tell "genuine first-ever visit" apart from
  // "returning after leaving and coming back" — both look like a fresh mount. The cache,
  // however, persists across that remount: no cached data yet ⇒ this id's getTestDetails
  // has never actually been called ⇒ skip (the query's own initial fetch covers it, and
  // getTestDetails counts toward the student's attempt limit server-side, so a genuine
  // first-ever visit must NOT double-call it); cached data already present ⇒ some earlier
  // visit already fetched it ⇒ invalidate so this focus gets current data.
  useFocusEffect(
    useCallback(() => {
      if (qc.getQueryData(codingAssessmentKeys.detail(id)) === undefined) return;
      void qc.invalidateQueries({ queryKey: codingAssessmentKeys.detail(id) });
    }, [qc, id]),
  );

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

  const doStart = (problems: Problem[]) => {
    const defaultLang = test.languages[0] as Language;
    dispatch(
      initSession({
        testId: test.id,
        numericTestId: parseInt(test.id, 10) || 0,
        collegeSubjectMappingId: test.collegeSubjectMappingId,
        // Resuming an already-started test: seed from the API's actual time left,
        // not a fresh full-duration countdown.
        secs: test.remainingTimeSecs ?? test.durationMin * 60,
        langs: problems.map(() => defaultLang),
        codes: problems.map((p: Problem) => p.starter?.[defaultLang] ?? ''),
      }),
    );
    navigation.navigate('CodingAssessmentTest', { id: test.id });
  };

  const handleStart = async () => {
    if (!agreed) return;
    // Re-fetch the problem set right now rather than trusting whatever Instructions
    // loaded earlier (the student may have sat on this screen a while) — this is the
    // Test screen's actual source of truth, so it must be current at the moment of
    // starting. getTestDetails is deliberately NOT re-hit here (see getTestProblems).
    setLoadingProblems(true);
    let problems = test.problems;
    try {
      problems = await codingAssessmentApi.getTestProblems(id);
      qc.setQueryData<CodingTest>(codingAssessmentKeys.detail(id), (old: CodingTest | undefined) =>
        old ? { ...old, problems } : old,
      );
    } catch (e) {
      setLoadingProblems(false);
      showAlert(
        e instanceof Error ? e.message : 'Failed to load problems. Please try again.',
        undefined,
        'Unable to Start',
      );
      return;
    }
    setLoadingProblems(false);
    // ⚠️ ENV: pre-flight is skipped entirely on staging (APP_ENV=staging) so QA/testing can run
    // this module on an emulator — the library's EMULATOR_DETECTED / no-secure-lock / Device
    // Admin failures otherwise block entry outright on every emulator, staging or not. Real
    // devices are unaffected either way. Production always runs the full check below — this
    // branch must never widen to include it.
    if (env.appEnv !== 'production') {
      doStart(problems);
      return;
    }
    // Always run pre-flight so device requirements + permissions are satisfied BEFORE entering the
    // exam screen (entering first and discovering a missing permission is bad UX). The library
    // itself relaxes ONLY the USB-debugging / developer-options / ADB checks in dev builds
    // (isDevBuild) — every real check (secure lock, Device Admin, AI apps, VPN…) still runs in dev
    // and release alike.
    setPreflightChecking(true);
    try {
      const result = await runPreFlightCheck();
      // SIRI_CHECK (iOS) is dropped — the library pushes it UNCONDITIONALLY (no API to read Siri's
      // state), so it always "fails" and could never be cleared: the alert re-appears on every
      // Retry even after the student has turned Siri off, and (since it's always present) the
      // pre-flight can never pass on iOS. It's an honor-system reminder, not a verifiable gate.
      // Mirrors the subjective pre-flight (SubjectiveScreen.collectPreflightFailures). Guided
      // Access — the real, detectable iOS lock — still gates.
      const failures = result.failures.filter((f) => f.code !== 'SIRI_CHECK');
      if (failures.length === 0) {
        doStart(problems);
      } else {
        setPreflightFailures(failures);
      }
    } catch {
      doStart(problems);
    } finally {
      setPreflightChecking(false);
    }
  };

  // Device Admin is the one pre-flight failure the app can resolve directly. The library's
  // cross-platform seam fires the Android Device Admin activation dialog (no-op on iOS, where
  // Guided Access is manual). After granting, the user taps "Retry check". Everything else is a
  // Settings/user action → instruction-only.
  const handleGrantAdmin = () => {
    requestExamAdmin();
  };

  const STATS = [
    { icon: 'code', label: t('codingAssessment.problems'), value: String(test.problems.length) },
    { icon: 'target', label: t('codingAssessment.totalMarks'), value: String(test.totalMarks) },
    {
      icon: 'clock',
      label: t('codingAssessment.duration'),
      value: formatDurationMin(test.durationMin),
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

        {/* Warning banner — an open-book test isn't proctored the same way, so the
            "timed, monitored" warning doesn't apply and would be misleading. */}
        {test.proctoringConfig?.mode !== 'open_book' && (
          <View style={styles.warnBanner}>
            <Icon name="shield" size={18} color={T.warning} />
            <Text style={styles.warnTx}>
              {'This is a '}
              <Text style={{ fontFamily: FONTS.sansBold }}>timed</Text>
              {', '}
              <Text style={{ fontFamily: FONTS.sansBold }}>monitored</Text>
              {
                ' test. Network drops are monitored. Repeated violations flag your attempt for malpractice review and auto-submit it.'
              }
            </Text>
          </View>
        )}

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
          style={[
            styles.startBtn,
            (!agreed || preflightChecking || loadingProblems) && styles.startBtnDisabled,
          ]}
          disabled={!agreed || preflightChecking || loadingProblems}
        >
          {preflightChecking || loadingProblems ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Icon name="code" size={16} color="#fff" />
          )}
          <Text style={styles.startBtnTx}>
            {loadingProblems
              ? 'Loading test…'
              : preflightChecking
                ? 'Checking device…'
                : t(
                    test.alreadyStarted || attempted
                      ? 'codingAssessment.resumeCodingTest'
                      : 'codingAssessment.startCodingTest',
                  )}
          </Text>
        </Touchable>
      </View>

      {/* Preflight failure modal */}
      <Modal
        visible={preflightFailures.length > 0}
        transparent
        animationType="fade"
        onRequestClose={() => setPreflightFailures([])}
      >
        <View style={styles.preflightOverlay}>
          <View style={styles.preflightSheet}>
            <View style={styles.preflightHeader}>
              <Icon name="shield" size={20} color={T.danger} />
              <Text style={styles.preflightTitle}>Device check failed</Text>
            </View>
            <Text style={styles.preflightSub}>
              Resolve the issues below before starting the test.
            </Text>
            <ScrollView style={styles.preflightList} showsVerticalScrollIndicator={false}>
              {preflightFailures.map((f) => (
                <View key={f.code} style={styles.preflightItem}>
                  <View style={styles.preflightDot} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.preflightMsg}>{f.message}</Text>
                    <Text style={styles.preflightInstruction}>{f.instruction}</Text>
                    {f.code === 'DEVICE_ADMIN_OFF' ? (
                      <Touchable onPress={handleGrantAdmin} style={styles.preflightGrantBtn}>
                        <Icon name="shield" size={13} color="#fff" />
                        <Text style={styles.preflightGrantTx}>Grant Device Admin</Text>
                      </Touchable>
                    ) : null}
                  </View>
                </View>
              ))}
            </ScrollView>
            <View style={styles.preflightActions}>
              <Touchable onPress={() => setPreflightFailures([])} style={styles.preflightDismiss}>
                <Text style={styles.preflightDismissTx}>Dismiss</Text>
              </Touchable>
              <Touchable
                onPress={async () => {
                  setPreflightFailures([]);
                  await handleStart();
                }}
                style={styles.preflightRetry}
              >
                <Text style={styles.preflightRetryTx}>Retry check</Text>
              </Touchable>
            </View>
          </View>
        </View>
      </Modal>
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
  preflightOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  preflightSheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 32,
    maxHeight: '80%',
  },
  preflightHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 6,
  },
  preflightTitle: {
    fontSize: 17,
    fontFamily: FONTS.sansBold,
    color: T.ink,
  },
  preflightSub: {
    fontSize: 13,
    fontFamily: FONTS.sans,
    color: T.muted,
    marginBottom: 14,
  },
  preflightList: { maxHeight: 300 },
  preflightItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  preflightDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: T.danger,
    marginTop: 5,
    flexShrink: 0,
  },
  preflightMsg: {
    fontSize: 13,
    fontFamily: FONTS.sansSemiBold,
    color: T.ink,
    marginBottom: 2,
  },
  preflightInstruction: {
    fontSize: 12,
    fontFamily: FONTS.sans,
    color: T.muted,
    lineHeight: 17,
  },
  preflightGrantBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 7,
    marginTop: 9,
    backgroundColor: T.primary,
    borderRadius: 9,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  preflightGrantTx: { fontSize: 12.5, fontFamily: FONTS.sansSemiBold, color: '#fff' },
  preflightActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  preflightDismiss: {
    flex: 1,
    borderRadius: 12,
    height: 46,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  preflightDismissTx: { fontSize: 14, fontFamily: FONTS.sansSemiBold, color: T.muted },
  preflightRetry: {
    flex: 1,
    borderRadius: 12,
    height: 46,
    backgroundColor: T.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  preflightRetryTx: { fontSize: 14, fontFamily: FONTS.sansBold, color: '#fff' },
});
