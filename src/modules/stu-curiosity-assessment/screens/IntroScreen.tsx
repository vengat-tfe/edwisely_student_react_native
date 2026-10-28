// Intro — details + instructions before starting (prototype "Intro"). Start is gated on the
// exam-guard pre-flight check so the device is in a proctorable state (and Device Admin is
// granted, which is what lets the attempt engage kiosk) BEFORE entering — same gate as
// assessments/screens/IntroScreen. See EXAM_GUARD.md §5a.
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Modal,
  PermissionsAndroid,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  requestDndAccess,
  requestExamAdmin,
  runPreFlightCheck,
  type PreFlightFailure,
} from 'react-native-exam-guard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  GuidedAccessIntroMarker,
  GuidedAccessSetupPanel,
  Loader,
  Touchable,
} from '@core/components';
import { env } from '@core/config/env';
import { selectAuthProfile } from '@modules/auth';
import { useAppSelector } from '@store/hooks';
import { logger, preflightText, showToast } from '@core/utils';

import { Eyebrow, HeroBackground, cardStyle } from '../components';
import { useCuriosityAttemptPreview } from '../hooks/useStuCuriosityAssessment';
import { attemptTokenStore, curiosityProctoringOf } from '../services/stuCuriosityAssessmentApi';
import { Icon, type IconProps } from '../Icons';
import { FONTS, PRIMARY, ST, T } from '../theme';
import type { StuCuriosityAssessmentStackParamList } from '../types';

type Nav = NativeStackNavigationProp<StuCuriosityAssessmentStackParamList, 'Intro'>;
type Route = RouteProp<StuCuriosityAssessmentStackParamList, 'Intro'>;

// READ_PHONE_STATE — a standard Android runtime permission powering incoming-call detection
// during the attempt. Not something the exam-guard library grants, so the app checks/requests
// it directly and folds the result into the same device-check gate (as objective does).
const READ_PHONE_STATE = PermissionsAndroid.PERMISSIONS.READ_PHONE_STATE;
const hasReadPhoneState = async (): Promise<boolean> => {
  if (Platform.OS !== 'android' || !READ_PHONE_STATE) return true;
  return PermissionsAndroid.check(READ_PHONE_STATE);
};

// Pre-flight failures the app can resolve in-place by opening the right OS prompt/settings —
// the student grants and the item drops off the list on its own (see handleGrant/recheck), no
// "Retry check" tap needed. Everything else is instruction-only. GRANT_LABELS' keys ARE the
// resolvable set — a code here gets a grant button.
// ⚠️ PLATFORM: all three are Android; the library no-ops them on iOS and never raises these
// codes there (iOS raises GUIDED_ACCESS_OFF, which only instructions can fix).
// NOTE: CALL_SCREENING_ROLE_MISSING is deliberately absent — the call-screening role is
// disabled app-wide for Play-policy reasons, so pre-flight never raises it.
const GRANT_LABELS: Record<string, string> = {
  DEVICE_ADMIN_OFF: 'Grant Device Admin',
  DND_ACCESS_MISSING: 'Allow Do Not Disturb access',
  PHONE_STATE_MISSING: 'Allow phone access',
};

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

/** Appended to the steps ONLY when app-switch monitoring is actually on, so the page never
 *  warns about logging that doesn't happen (same rule as the objective intro). Curiosity is
 *  warn-only — switching to the reading never auto-submits (handoff §5.1). */
const MONITORED_STEP = {
  title: 'Monitored while you write',
  body: 'Leaving the app, switching tabs, or losing network is recorded for your faculty. It never auto-submits your attempt.',
};

export const IntroScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const { data, isLoading, isError, error } = useCuriosityAttemptPreview(params.assessmentId);
  // "Resume" once the attempt has been opened — even before any question is asked. The
  // server's `attempted` flag (passed by the card that opened this screen) only turns true
  // after the first question, and not every entry point passes it; but entering the attempt
  // stores its lease token on this device, so that token's presence means "already started".
  const userId = useAppSelector(selectAuthProfile)?.user_id;
  const resume = useMemo(() => {
    if (params.attempted) return true;
    const id = Number(params.assessmentId);
    return userId != null && Number.isFinite(id) && !!attemptTokenStore.get(Number(userId), id);
  }, [params.attempted, params.assessmentId, userId]);
  // Proctoring switches + event catalog now ride on the preview payload (PROCTORING_MOBILE
  // §2). They drive BOTH the copy below and the device gate: an assessment with proctoring
  // off must not be gated on Device Admin, exactly like an objective open-book test.
  const proctoring = useMemo(() => curiosityProctoringOf(data), [data]);
  const [agreed, setAgreed] = useState(false);
  const [preflightChecking, setPreflightChecking] = useState(false);
  const [preflightFailures, setPreflightFailures] = useState<PreFlightFailure[]>([]);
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

  // Auto re-check of the device-check modal — these two hooks live ABOVE the loading/error early
  // return so hook order stays stable. `rechecking` guards overlapping re-checks; `recheckRef`
  // holds the latest recheck fn (defined below, after enterAssessment) so this effect calls it
  // without depending on definition order. The listener re-runs the gate whenever the app returns
  // to the foreground while the modal is open — so a requirement granted on a Settings screen
  // (DND / Device Admin) drops off the list on return, no "Retry check" tap needed.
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

  const enterAssessment = (): void => {
    // `resume` → the live ENTER sends `?resume=1`, so the server counts this as a real
    // re-entry (one of the 2 allowed resumes) and returns the resume counters. A fresh
    // first start omits it (Timer-v2 §2–3).
    navigation.navigate('Assessment', { assessmentId: String(data.id), resume });
  };

  // The full device-check gate as ONE list: the library's pre-flight failures plus the app-side
  // runtime-permission check. Reused by the initial Start gate AND the auto re-check that drops a
  // failure off the modal the moment the student grants it.
  const computeFailures = async (): Promise<PreFlightFailure[]> => {
    const result = await runPreFlightCheck();
    const failures = [...result.failures];
    if (Platform.OS === 'android' && !(await hasReadPhoneState())) {
      failures.push({
        code: 'PHONE_STATE_MISSING',
        message: 'Phone permission is not granted',
        instruction:
          'Needed to detect incoming calls during the assessment so they can be flagged. Tap Allow.',
      });
    }
    return failures;
  };

  // Re-run the gate and refresh the modal's list — a granted requirement drops off automatically.
  // When nothing is left, enter straight away (same outcome as tapping Retry on a clean device).
  const recheck = async (): Promise<void> => {
    if (rechecking.current) return;
    rechecking.current = true;
    try {
      const failures = await computeFailures();
      if (failures.length === 0) {
        setPreflightFailures([]);
        enterAssessment();
      } else {
        setPreflightFailures(failures);
      }
    } catch {
      /* transient check error — leave the current list untouched */
    } finally {
      rechecking.current = false;
    }
  };
  recheckRef.current = recheck;

  // Fire the OS prompt/settings for a resolvable failure, then re-check so the item disappears on
  // its own. A RUNTIME permission dialog resolves its own promise when the student responds — await
  // THAT (AppState may not fire for an in-task permission dialog, which is why the item used to
  // linger). SETTINGS-based grants (DND / Device Admin) leave the app, so their re-check is driven
  // by the AppState 'active' listener (mounted above) instead.
  const handleGrant = async (code: string): Promise<void> => {
    if (code === 'PHONE_STATE_MISSING' && READ_PHONE_STATE) {
      await PermissionsAndroid.request(READ_PHONE_STATE);
      await recheck();
    } else if (code === 'DND_ACCESS_MISSING') {
      requestDndAccess();
    } else if (code === 'DEVICE_ADMIN_OFF') {
      requestExamAdmin();
    }
  };

  // Device gate. Every curiosity attempt is monitored (this API sends no proctoring_config, and
  // the warning below promises monitoring), so unlike objective — which skips the pre-flight for
  // an open-book test — there's no mode that opts out. The library relaxes only the
  // USB/dev-options/ADB checks in __DEV__; every real check still runs, so a dev build will
  // legitimately ask for Device Admin (EXAM_GUARD.md §8).
  const start = (): void => {
    if (!agreed || preflightChecking) return;
    // Proctoring OFF for this assessment → no lockdown to set up, so don't make the student
    // grant Device Admin / DND just to read a passage (mirrors objective's open-book path).
    if (!proctoring.enabled) {
      enterAssessment();
      return;
    }
    // ⚠️ ENV: pre-flight is skipped entirely on staging (APP_ENV=staging) so QA/testing can run
    // this module on an emulator — the library's EMULATOR_DETECTED / no-secure-lock / Device
    // Admin failures otherwise block entry outright on every emulator, staging or not. Real
    // devices are unaffected either way. Production always runs the full check below — this
    // branch must never widen to include it. Mirrors the coding-assessment gate.
    if (env.appEnv !== 'production') {
      enterAssessment();
      return;
    }
    setPreflightChecking(true);
    void computeFailures()
      .then((failures) => {
        logger.info(
          `[SEB][curiosity] pre-flight ${failures.length === 0 ? 'passed' : `failed: ${failures.map((f) => f.code).join(', ')}`}`,
        );
        if (failures.length === 0) enterAssessment();
        else setPreflightFailures(failures);
      })
      // A pre-flight that throws is OUR bug, not the student's — never let it lock someone out
      // of their attempt. Same fallback as the objective gate.
      .catch(() => enterAssessment())
      .finally(() => setPreflightChecking(false));
  };

  const steps = proctoring.enabled
    ? [...buildSteps(data.question_count), MONITORED_STEP]
    : buildSteps(data.question_count);

  // Attempt/Best score aren't returned by the preview endpoint (no attempt
  // exists yet before the student starts) — omitted rather than shown blank.
  const details: { icon: (p: IconProps) => JSX.Element; label: string; value: string }[] = [
    { icon: Icon.book, label: 'Questions', value: `${data.question_count} to ask` },
    { icon: Icon.clock, label: 'Est. time', value: `${Math.round(data.timelimit / 60)} min` },
  ];

  return (
    <View style={styles.screen}>
      {/* iOS: leaving this page with Guided Access still on (e.g. Back after the pre-flight)
          shows the app-wide "Turn off Guided Access" page. Inert on Android. */}
      <GuidedAccessIntroMarker />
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
        <Text style={styles.heroEyebrow}>CURIOSITY ASSESSMENT</Text>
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

        {/* The faculty's description of the assessment (preview API `description`). Always
            rendered — a missing one reads "No brief" rather than silently dropping the card. */}
        <View style={cardStyle()}>
          <Eyebrow>Description</Eyebrow>
          <Text style={[styles.briefText, !data.description?.trim() && styles.briefEmpty]}>
            {data.description?.trim() || 'No brief'}
          </Text>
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
            {steps.map((step, i) => (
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

        {/* Copy follows the ACTUAL proctoring config (PROCTORING_MOBILE §2) — never claim the
            attempt is monitored when the backend turned recording off, or nothing would back
            the warning. Same rule as assessments/screens/IntroScreen. */}
        <View style={styles.warnBanner}>
          <Icon.shield size={15} color={ST.warning} style={{ marginTop: 2 }} />
          <Text style={styles.warnText}>
            {proctoring.enabled ? (
              <>
                This is a <Text style={styles.warnTextBold}>timed, monitored</Text> test. The
                countdown starts when you open the passage and runs until you submit.{' '}
                <Text style={styles.warnTextBold}>There&rsquo;s no pause</Text> — end the assessment
                when you&rsquo;re ready.
                {proctoring.tabMonitored
                  ? ' Leaving the app, switching tabs, or losing network is recorded for your faculty.'
                  : ' Screen capture and network drops are recorded for your faculty.'}
                {proctoring.disableCopyPaste ? ' Copying and pasting are blocked.' : ''}
              </>
            ) : (
              <>
                This is a <Text style={styles.warnTextBold}>timed</Text> test. The countdown starts
                when you open the passage and runs until you submit.{' '}
                <Text style={styles.warnTextBold}>There&rsquo;s no pause</Text> — end the assessment
                when you&rsquo;re ready.
              </>
            )}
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
          accessibilityLabel={resume ? 'Resume assessment' : 'Start assessment'}
          disabled={!agreed || preflightChecking}
          onPress={start}
          style={[styles.startBtn, (!agreed || preflightChecking) && styles.startBtnDisabled]}
        >
          <Icon.play size={15} color="#fff" />
          <Text style={styles.startBtnText}>
            {preflightChecking
              ? 'Checking device…'
              : resume
                ? 'Resume assessment'
                : 'Start assessment'}
          </Text>
        </Touchable>
      </View>

      {/* Exam-guard pre-flight failures — resolve the device requirements before entry. A native
          Modal is right here (not an absolute-fill overlay): this screen has no other overlay to
          sit above, and it must stay put while the student leaves for a system settings page. */}
      <Modal
        visible={preflightFailures.length > 0}
        transparent
        animationType="fade"
        onRequestClose={() => setPreflightFailures([])}
      >
        <View style={styles.pfOverlay}>
          <View style={styles.pfSheet}>
            <View style={styles.pfHeader}>
              <Icon.shield size={18} color={ST.danger} />
              <Text style={styles.pfTitle}>Device check failed</Text>
            </View>
            <Text style={styles.pfSub}>
              {preflightFailures.length === 1
                ? 'Resolve the issue below'
                : `Resolve these ${preflightFailures.length} issues`}{' '}
              before starting this assessment.
            </Text>
            <ScrollView style={styles.pfList} showsVerticalScrollIndicator={false}>
              {preflightFailures.map((f) => {
                // ⚠️ PLATFORM: iOS-only — GUIDED_ACCESS_OFF is only ever raised on iOS. It gets the
                // guided two-step setup (Open Settings + animated walk-through) under a normal issue
                // row instead of a one-line instruction. Android failures render exactly as before.
                if (Platform.OS === 'ios' && f.code === 'GUIDED_ACCESS_OFF') {
                  return (
                    <View key={f.code} style={styles.pfItem}>
                      <View style={styles.pfDot} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.pfMsg}>Guided Access is not started</Text>
                        <View style={styles.pfGuided}>
                          <GuidedAccessSetupPanel onStarted={() => recheckRef.current()} />
                        </View>
                      </View>
                    </View>
                  );
                }
                const label = GRANT_LABELS[f.code];
                return (
                  <View key={f.code} style={styles.pfItem}>
                    <View style={styles.pfDot} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pfMsg}>{preflightText(f).message}</Text>
                      <Text style={styles.pfInstruction}>{preflightText(f).instruction}</Text>
                      {label ? (
                        <Touchable
                          accessibilityLabel={label}
                          onPress={() => void handleGrant(f.code)}
                          style={styles.pfGrantBtn}
                        >
                          <Icon.shield size={13} color="#fff" />
                          <Text style={styles.pfGrantText}>{label}</Text>
                        </Touchable>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </ScrollView>
            <View style={styles.pfActions}>
              <Touchable
                accessibilityLabel="Dismiss"
                onPress={() => setPreflightFailures([])}
                style={styles.pfDismiss}
              >
                <Text style={styles.pfDismissText}>Dismiss</Text>
              </Touchable>
              <Touchable
                accessibilityLabel="Retry check"
                onPress={() => {
                  setPreflightFailures([]);
                  start();
                }}
                style={styles.pfRetry}
              >
                <Text style={styles.pfRetryText}>Retry check</Text>
              </Touchable>
            </View>
          </View>
        </View>
      </Modal>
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
  briefText: { fontSize: 13, color: T.ink, lineHeight: 20, marginTop: 8 },
  briefEmpty: { color: T.mutedSoft },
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
  // ── exam-guard pre-flight failure sheet ──
  pfOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 24,
  },
  pfSheet: { backgroundColor: T.surface, borderRadius: 18, padding: 18, maxHeight: '80%' },
  pfHeader: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 6 },
  pfTitle: { fontFamily: FONTS.serif, fontSize: 18, color: T.ink },
  pfSub: { fontSize: 13, color: T.muted, lineHeight: 19, marginBottom: 12 },
  pfList: { flexGrow: 0 },
  pfItem: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  pfGuided: { marginTop: 4 },
  pfDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: ST.danger, marginTop: 6 },
  pfMsg: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  pfInstruction: { fontSize: 12.5, color: T.muted, lineHeight: 18, marginTop: 2 },
  pfGrantBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 8,
    backgroundColor: ST.danger,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 9,
  },
  pfGrantText: { color: '#fff', fontFamily: FONTS.sansSemibold, fontSize: 12.5 },
  pfActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  pfDismiss: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: T.line,
  },
  pfDismissText: { fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: T.muted },
  pfRetry: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 11,
    backgroundColor: PRIMARY.solid,
  },
  pfRetryText: { fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: '#fff' },
});
