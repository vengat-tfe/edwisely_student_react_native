// Test overview: stats, problem list, instructions, agree checkbox, start CTA.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQueryClient } from '@tanstack/react-query';
import { SystemBars } from 'react-native-edge-to-edge';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  EmptyState,
  GuidedAccessIntroMarker,
  GuidedAccessSetupPanel,
  Loader,
  Screen,
  Touchable,
} from '@core/components';
import { ApiError } from '@core/api';
import { env } from '@core/config/env';
import { useTranslation } from '@core/i18n';
import { preflightText, showAlert, showToast } from '@core/utils';
import { useAppDispatch } from '@store/hooks';

import { Icon } from '../components/icons';
import { codingAssessmentKeys, useCodingAssessmentDetail } from '../hooks/useCodingAssessment';
import { codingAssessmentApi, parseServerTime } from '../services/codingAssessmentApi';
import { initSession } from '../store/slice';
import { T, FONTS, formatDurationMin } from '../theme';
import type { CodingAssessmentStackParamList, CodingTest, Language, Problem } from '../types';
import type { PreFlightFailure } from 'react-native-exam-guard';
import { requestExamAdmin, runPreFlightCheck } from 'react-native-exam-guard';

type Props = NativeStackScreenProps<CodingAssessmentStackParamList, 'CodingAssessmentInstructions'>;

/**
 * Skip pre-flight outside production so QA can run this module on an emulator — the library's
 * EMULATOR_DETECTED / no-secure-lock / Device Admin failures otherwise block entry outright on
 * every emulator (see `collectPreflightFailures`). Production always runs the full check: the
 * env check is still ANDed in, so this flag cannot weaken it.
 *
 * Flip to `false` to exercise the real device-check dialog on staging — note an emulator can
 * never PASS it, so entry stays blocked there while it's off.
 *
 * Typed `boolean`, not inferred, so flipping it doesn't make the other branch unreachable code.
 */
const SKIP_PREFLIGHT_OUTSIDE_PRODUCTION: boolean = true;

/** Bottom only — the gradient hero handles the top inset itself so it can paint behind the
 *  status bar. Module-level for a stable identity across renders. */
const SCREEN_EDGES = ['bottom'] as const;

export const CodingAssessmentInstructionsScreen = ({ route, navigation }: Props): JSX.Element => {
  const { id, attempted } = route.params;
  const { data: test, isLoading, error } = useCodingAssessmentDetail(id);
  const dispatch = useAppDispatch();
  const qc = useQueryClient();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [agreed, setAgreed] = useState(false);

  // Window gate — same rule as the Objective intro screen: outside the test's start/end window
  // Start is disabled and says why. Without it a scheduled test opened from its push
  // notification let the student tap Start, and opening it failed with "Not Found". Uses the
  // server's clock (offset captured with the details), and re-checks every few seconds so the
  // button unlocks by itself the moment a scheduled test opens.
  const [clock, setClock] = useState(() => Date.now());
  const startMs = parseServerTime(test?.startTime);
  const endMs = parseServerTime(test?.endTime);
  const startedAlready = !!test?.alreadyStarted || !!attempted;
  const nowMs = clock + (test?.serverOffsetMs ?? 0);
  const gate: { message: string; label: string } | null =
    endMs != null && nowMs >= endMs
      ? { message: 'This test has closed.', label: 'Closed' }
      : !startedAlready && startMs != null && nowMs < startMs
        ? { message: 'This test has not started yet.', label: 'Not started' }
        : null;
  const gated = gate != null;
  useEffect(() => {
    if (!gated) return undefined;
    const tick = setInterval(() => setClock(Date.now()), 5000);
    return () => clearInterval(tick);
  }, [gated]);

  // Status bar ICON style. The bar is transparent (edge-to-edge) and the gradient hero now
  // paints behind it, so the default dark icons would sit black-on-plum. Set here rather than
  // in RootNavigator's PLUM_ROUTES because this is the module's ONLY dark-topped screen (the
  // same reason `subjective` drives its own — see the note beside PLUM_ROUTES). Gated on the
  // hero actually being on screen: the loading and empty states are cream-topped, where light
  // icons would be invisible. Restored on unmount for the white-topped screens either side.
  const heroVisible = !isLoading && !!test;
  useEffect(() => {
    if (!heroVisible) return undefined;
    SystemBars.setStyle({ statusBar: 'light' });
    return () => SystemBars.setStyle({ statusBar: 'dark' });
  }, [heroVisible]);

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

  // Auto re-check of the device-check modal — these hooks live ABOVE the loading/empty early
  // returns so hook order stays stable. `rechecking` guards overlapping re-checks; `recheckRef`
  // holds the latest recheck fn (defined below, after collectPreflightFailures). The listener
  // re-runs the gate whenever the app returns to the foreground while the modal is open — so a
  // requirement granted on its Settings screen (e.g. Device Admin) drops off the list on return
  // with no "Retry check" tap. The problem fetch stays deferred until the check clears, so this
  // never spends an attempt on a device that still fails.
  const rechecking = useRef(false);
  const recheckRef = useRef<() => void>(() => {});
  const preflightOpen = preflightFailures.length > 0;
  useEffect(() => {
    if (!preflightOpen) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') recheckRef.current();
    });
    return () => sub.remove();
  }, [preflightOpen]);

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

  /** Pre-flight, reduced to the failures that should actually gate entry. Empty ⇒ good to go. */
  const collectPreflightFailures = async (): Promise<PreFlightFailure[]> => {
    // ⚠️ ENV: pre-flight is skipped entirely on staging (APP_ENV=staging) so QA/testing can run
    // this module on an emulator — the library's EMULATOR_DETECTED / no-secure-lock / Device
    // Admin failures otherwise block entry outright on every emulator, staging or not. Real
    // devices are unaffected either way. Production always runs the full check — this branch
    // must never widen to include it.
    if (SKIP_PREFLIGHT_OUTSIDE_PRODUCTION && env.appEnv !== 'production') return [];
    setPreflightChecking(true);
    try {
      const result = await runPreFlightCheck();
      // SIRI_CHECK (iOS) is dropped — the library pushes it UNCONDITIONALLY (no API to read Siri's
      // state), so it always "fails" and could never be cleared: the alert re-appears on every
      // Retry even after the student has turned Siri off, and (since it's always present) the
      // pre-flight can never pass on iOS. It's an honor-system reminder, not a verifiable gate.
      // Mirrors the subjective pre-flight (SubjectiveScreen.collectPreflightFailures). Guided
      // Access — the real, detectable iOS lock — still gates.
      return result.failures.filter((f) => f.code !== 'SIRI_CHECK');
    } catch {
      // The check itself failed to run — fail OPEN rather than locking a student out of an exam
      // over a broken probe (unchanged behaviour).
      return [];
    } finally {
      setPreflightChecking(false);
    }
  };

  // Commit path once the device check is clear: fetch the problem set (this OPENS the test and
  // spends an attempt, so it runs only AFTER the check passes — never on a Retry that fails) and
  // enter. Shared by handleStart and the auto re-check below.
  const enterAfterCheck = async (): Promise<void> => {
    setLoadingProblems(true);
    let problems: Problem[];
    try {
      problems = await codingAssessmentApi.getTestProblems(id);
      qc.setQueryData<CodingTest>(codingAssessmentKeys.detail(id), (old: CodingTest | undefined) =>
        old ? { ...old, problems } : old,
      );
    } catch (e) {
      // An ApiError's `message` is only its i18n key (e.g. "errors.notFound") — the readable
      // text is in `details`.
      const detail = e instanceof ApiError && typeof e.details === 'string' ? e.details : null;
      showAlert(
        detail ??
          (e instanceof Error && !(e instanceof ApiError)
            ? e.message
            : 'Failed to load problems. Please try again.'),
        undefined,
        'Unable to Start',
      );
      return;
    } finally {
      setLoadingProblems(false);
    }
    doStart(problems);
  };

  // Re-run the gate when the student returns from granting a requirement (e.g. Device Admin on its
  // Settings dialog) while the modal is open — the resolved item drops off the list on its own, no
  // "Retry check" tap. When nothing is left, continue straight into the exam (same as a clean
  // handleStart — the problem fetch still happens only now, so no attempt is spent until the device
  // is actually clear). `rechecking` guards overlapping runs (the AppState listener can re-fire).
  const recheck = async (): Promise<void> => {
    if (rechecking.current) return;
    rechecking.current = true;
    try {
      const failures = await collectPreflightFailures();
      if (failures.length === 0) {
        setPreflightFailures([]);
        await enterAfterCheck();
      } else {
        setPreflightFailures(failures);
      }
    } finally {
      rechecking.current = false;
    }
  };
  recheckRef.current = recheck;

  const handleStart = async () => {
    if (!agreed) return;
    // ORDER MATTERS (SGC-17): the device check runs FIRST, and getTestProblems only after it
    // passes. That call OPENS the test server-side and spends an attempt (see
    // codingAssessmentApi.detail), so with the old order every "Retry check" tap on the
    // proctoring popup burned another one — a student could exhaust the limit without ever
    // reaching the editor. Nothing before this point costs an attempt, so Retry is now free.
    const failures = await collectPreflightFailures();
    if (failures.length > 0) {
      setPreflightFailures(failures);
      return;
    }
    await enterAfterCheck();
  };

  // Device Admin is the one pre-flight failure the app can resolve directly. The library's
  // cross-platform seam fires the Android Device Admin activation dialog (no-op on iOS, where
  // Guided Access is manual). After granting, returning to the app auto-re-checks (recheck, via
  // the AppState listener) so the item clears on its own — no manual "Retry check" needed.
  // Everything else is a Settings/user action → instruction-only.
  const handleGrantAdmin = () => {
    requestExamAdmin();
  };

  // Seconds → whole minutes, FLOORED: a countdown must never round up and promise time the
  // student doesn't have.
  const remainingMin = Math.floor((test.remainingTimeSecs ?? 0) / 60);
  const resuming = test.remainingTimeSecs != null && test.remainingTimeSecs < test.durationMin * 60;

  // `problems` is intentionally empty here (fetching it would count an attempt — see
  // codingAssessmentApi.detail), so the count comes from the details payload's own
  // `no_of_questions` via totalProblems.
  const STATS: {
    icon: string;
    label: string;
    value: string;
    /** Rendered after `value` at a smaller size — the "/ 4" of "2 / 4". */
    suffix?: string;
    wide?: boolean;
  }[] = [
    {
      icon: 'code',
      // Singular when there's exactly one — "1 Problems" reads as a bug.
      label: String(
        t(test.totalProblems === 1 ? 'codingAssessment.problem' : 'codingAssessment.problems'),
      ),
      value: String(test.totalProblems),
    },
    {
      icon: 'target',
      label: String(t('codingAssessment.totalMarks')),
      value: String(test.totalMarks),
    },
    {
      icon: 'clock',
      // An attempt already in progress shows what is LEFT of it, not the test's full length —
      // "1hr 30m" on a test the student is 40 minutes into is simply wrong, and it is the
      // number they need to decide whether to resume now. `remaining_time_seconds` is the
      // server's own countdown; it only means "resuming" when it is BELOW the full duration
      // (a fresh test reports the whole thing, or nothing at all).
      label: String(
        t(resuming ? 'codingAssessment.remainingDuration' : 'codingAssessment.duration'),
      ),
      value: formatDurationMin(resuming ? remainingMin : test.durationMin),
    },
    // Only shown when the backend actually reports a limit.
    ...(test.maxAttempts != null
      ? [
          {
            icon: 'refresh',
            label: String(t('codingAssessment.attempt')),
            // The attempt the student is on (or about to start), like the web and the Objective
            // module — not the count already used, which read "0/3" on the first start and on
            // every resume. A resume is the current attempt (at least 1); a fresh entry is the
            // next one.
            value: String(
              startedAlready ? Math.max(test.attemptsUsed ?? 0, 1) : (test.attemptsUsed ?? 0) + 1,
            ),
            // REOPENED: faculty granted entry past the limit, so `used` exceeds `max` and the
            // denominator becomes nonsense — "5/4" reads as a bug. Show what actually happened
            // instead; the count on its own is still the useful half.
            suffix: test.reopened ? ' · Reopened' : `/${test.maxAttempts}`,
          },
        ]
      : []),
    {
      icon: 'terminal',
      label: String(
        t(test.languages.length === 1 ? 'codingAssessment.language' : 'codingAssessment.languages'),
      ),
      // Names, not a count. `languages` is already the clean internal label set that
      // languagesFromAllowedIds() derives from `allowed_language_ids` via COMPILER_IDS — so
      // it reads "Python, C", not the backend's versioned "Python 3.x". Spans the full row:
      // names are far longer than the numeric stats and would wrap badly in a half cell.
      value: test.languages.join(', '),
      wide: true,
    },
  ];

  return (
    // `edges` drops the TOP inset: Screen's SafeAreaView would otherwise pad the status-bar
    // strip in the screen's own cream background, which is exactly the mismatch. The hero
    // absorbs that inset itself (below), so the plum runs to the top of the display.
    <Screen scroll={false} padded={false} edges={SCREEN_EDGES} style={styles.screen}>
      {/* iOS: leaving this page with Guided Access still on (e.g. Back after the pre-flight)
          shows the app-wide "Turn off Guided Access" page. Inert on Android. */}
      <GuidedAccessIntroMarker />
      {/* Gradient header — `insets.top` is ADDED to the prototype's own 22px padding, so the
          content sits exactly where it did before; only the paint extends upward. */}
      <View style={[styles.gradHead, { paddingTop: insets.top + 22 }]}>
        <View style={styles.hex} />
        <View style={styles.headRow}>
          <Touchable onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Icon name="back" size={18} color="#fff" />
          </Touchable>
          {/* The column is flexible so a long subject WRAPS onto as many lines as it needs.
              Without flex it sizes to its content and runs off the right edge instead. */}
          <View style={styles.headText}>
            <Text style={styles.eyebrow} numberOfLines={1}>
              {t('codingAssessment.codingTest')}
            </Text>
            {/* Never truncated: the full subject name matters more than a fixed header height. */}
            <Text style={styles.eyebrowSub}>{test.course}</Text>
          </View>
        </View>
        <Text style={styles.gradEyebrow}>{t('codingAssessment.instructionsSubtitle')}</Text>
        <Text style={styles.gradTitle}>{test.title}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Stats grid */}
        <View style={styles.statGrid}>
          {STATS.map((s) => (
            <View key={s.label} style={[styles.stat, s.wide && styles.statWide]}>
              <View style={styles.statLabel}>
                <Icon name={s.icon} size={14} color={T.primary} />
                <Text style={styles.statLabelTx}>{s.label}</Text>
              </View>
              <Text style={[styles.statValue, s.wide && styles.statValueWide]}>
                {s.value}
                {s.suffix ? <Text style={styles.statValueSuffix}>{s.suffix}</Text> : null}
              </Text>
            </View>
          ))}
        </View>

        {/* NO problem list here — loading it (getTestProblems) opens the test server-side and
            counts an attempt, so the student would burn one just by reading the instructions.
            The problem COUNT is in the stats grid above, from getTestDetails' no_of_questions. */}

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

        {/* Last-attempt banner — getTestDetails' `attempts_remaining === 1` means the attempt
            about to be started is the final one. Sits BELOW the monitored-test warning, in the
            danger palette, as the last thing read before the agree row. Independent of that
            warning: it applies to an open-book test too, where the monitored one doesn't show.
            Exactly 1 (not `<= 1`): 0 means the limit is already spent, so there'd be no attempt
            to start from this screen. */}
        {test.attemptsRemaining === 1 && (
          <View style={styles.lastAttemptBanner}>
            <Icon name="refresh" size={18} color={T.danger} />
            <Text style={styles.warnTx}>
              {'This is your '}
              <Text style={{ fontFamily: FONTS.sansBold }}>last attempt</Text>
              {'. Once you submit, you will not be able to enter this assessment again.'}
            </Text>
          </View>
        )}

        {/* Agree row — replaced by the reason when the test isn't open (same as Objective). */}
        {gate ? (
          <View style={styles.warnBanner}>
            <Icon name="clock" size={18} color={T.warning} />
            <Text style={styles.warnTx}>{gate.message}</Text>
          </View>
        ) : (
          <Touchable
            onPress={() => setAgreed((v) => !v)}
            style={[styles.agreeRow, agreed && styles.agreeRowOn]}
          >
            <View style={[styles.checkbox, agreed && styles.checkboxOn]}>
              {agreed && <Icon name="check" size={13} color="#fff" strokeWidth={2.4} />}
            </View>
            <Text style={styles.agreeTx}>{t('codingAssessment.agree')}</Text>
          </Touchable>
        )}
      </ScrollView>

      {/* Sticky CTA */}
      <View style={styles.stickyCta}>
        <Touchable
          onPress={handleStart}
          style={[
            styles.startBtn,
            (gated || !agreed || preflightChecking || loadingProblems) && styles.startBtnDisabled,
          ]}
          disabled={gated || !agreed || preflightChecking || loadingProblems}
        >
          {preflightChecking || loadingProblems ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Icon name="code" size={16} color="#fff" />
          )}
          <Text style={styles.startBtnTx}>
            {gate
              ? gate.label
              : loadingProblems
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
              {preflightFailures.length === 1
                ? 'Resolve the issue below'
                : `Resolve these ${preflightFailures.length} issues`}{' '}
              before starting the test.
            </Text>
            {/* ⚠️ PLATFORM: iOS — the Guided Access setup panel (steps + animation) is far taller than
                a one-line issue, so lift the 300px list cap while it's present. Android unchanged. */}
            <ScrollView
              style={[
                styles.preflightList,
                Platform.OS === 'ios' &&
                preflightFailures.some((f) => f.code === 'GUIDED_ACCESS_OFF')
                  ? styles.preflightListTall
                  : null,
              ]}
              showsVerticalScrollIndicator={false}
            >
              {preflightFailures.map((f) => {
                // ⚠️ PLATFORM: iOS-only — GUIDED_ACCESS_OFF is only ever raised on iOS. It gets the
                // guided two-step setup (Open Settings + animated walk-through) under a normal issue
                // row instead of a one-line instruction. Android failures render exactly as before.
                if (Platform.OS === 'ios' && f.code === 'GUIDED_ACCESS_OFF') {
                  return (
                    <View key={f.code} style={styles.preflightItem}>
                      <View style={styles.preflightDot} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.preflightMsg}>Guided Access is not started</Text>
                        <View style={styles.preflightGuided}>
                          <GuidedAccessSetupPanel onStarted={() => recheckRef.current()} />
                        </View>
                      </View>
                    </View>
                  );
                }
                return (
                  <View key={f.code} style={styles.preflightItem}>
                    <View style={styles.preflightDot} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.preflightMsg}>{preflightText(f).message}</Text>
                      <Text style={styles.preflightInstruction}>
                        {preflightText(f).instruction}
                      </Text>
                      {f.code === 'DEVICE_ADMIN_OFF' ? (
                        <Touchable onPress={handleGrantAdmin} style={styles.preflightGrantBtn}>
                          <Icon name="shield" size={13} color="#fff" />
                          <Text style={styles.preflightGrantTx}>Grant Device Admin</Text>
                        </Touchable>
                      ) : null}
                    </View>
                  </View>
                );
              })}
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
    // paddingTop is set inline (safe-area inset + the prototype's 22) — see the render.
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
  // minWidth:0 is the half that actually does the work on Android — without it a flex child
  // still refuses to shrink below its text's intrinsic width.
  headText: { flex: 1, minWidth: 0 },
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
    // Mono at 11.5 has no sensible default leading for wrapped lines — set it explicitly so a
    // two-line subject doesn't crowd itself.
    lineHeight: 16,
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
  // The denominator of a stat ("/ 4" of "2 / 4"). Nested inside statValue, so it shares that
  // text's baseline; smaller AND muted, because size alone reads like a typo next to the big
  // number rather than like a limit.
  statValueSuffix: { fontSize: 13, color: T.muted, letterSpacing: 0 },
  // Full-width cell for the language list — `minWidth: 45%` + flex would otherwise pack it
  // beside another stat and squeeze names like "Python 3.x, C" onto cramped lines.
  statWide: { minWidth: '100%' },
  // Language names are words, not a headline number — the 19px mono of statValue is far too
  // large for a comma list and would wrap on any test with 3+ languages.
  statValueWide: { fontSize: 13.5, letterSpacing: 0, lineHeight: 19 },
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
  // Same geometry as warnBanner (so the two stack as one block when both show) in the danger
  // palette — T.danger at the same 10%/32% fill+border alphas the warning uses.
  lastAttemptBanner: {
    flexDirection: 'row',
    gap: 11,
    backgroundColor: 'rgba(216,58,42,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(216,58,42,0.32)',
    borderRadius: 12,
    padding: 12,
    marginTop: 6,
    marginBottom: 11,
  },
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
  preflightListTall: { maxHeight: 520 },
  preflightGuided: { marginTop: 4 },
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
