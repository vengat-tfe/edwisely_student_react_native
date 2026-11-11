// Assessment intro — 1:1 with the prototype's Intro. Dark tone hero, detail grid,
// sections (objective) / adaptive note, instructions, monitored warning, agree gate.
// Objective tests with a `testId` load real metadata (getObjectiveTestDetails) and
// gate Start on test/student status; the adaptive flow stays on fake data.
import { useEffect, useRef, useState } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  requestDndAccess,
  requestExamAdmin,
  runPreFlightCheck,
  type PreFlightFailure,
} from 'react-native-exam-guard';

import {
  GuidedAccessIntroMarker,
  GuidedAccessSetupPanel,
  Loader,
  Skeleton,
  Touchable,
} from '@core/components';
import { preflightText, showAlert, showConfirm } from '@core/utils';

import { cardStyle, Eyebrow, GradientHeader, PrimaryButton, SecHead } from '../components';
import { ADP, OBJ } from '../data/assessments';
import { objErrorMessage, useObjectiveDetails } from '../hooks/useObjectiveTest';
import { clearAdpProctorLog, clearObjProctorLog } from '../proctorLog';
import { useAdaptiveInit } from '../hooks/useAdaptiveRunner';
import { Icon, type IconName } from '../Icons';
import type { AdaptiveInit, AdaptiveQ } from '../services/adaptiveApi';
import type { AssessmentsStackParamList, ObjTestVM } from '../types';
import { FONTS, inkOn, ST, T, toneOf } from '../theme';

/** Shimmer tint for the DARK gradient hero — deliberately faint so it reads as a placeholder
 *  rather than a UI element. The default Skeleton colours are for light surfaces. */
const HERO_SKELETON = {
  color: 'rgba(255,255,255,0.14)',
  highlight: 'rgba(255,255,255,0.28)',
} as const;

/** Hero meta line: "Subject · Faculty", dropping whichever the API didn't send so there's
 *  never a dangling separator. Subject missing ⇒ the faculty name shows on its own. */
const heroMeta = (...parts: (string | undefined)[]): string =>
  parts
    .map((p) => p?.trim())
    .filter((p): p is string => !!p)
    .join(' · ');

type Detail = { i: IconName; v: string; l: string };
type SectionRow = { name: string; range: string; marks: number; negativeMarks: number };

// The API has no instructions list — show a generic set for objective. The last line only
// applies when tab-switch monitoring is actually ON (see proctoring.tabMonitored); an open
// book test appends nothing, so we never warn about logging that doesn't happen.
const OBJ_INSTRUCTIONS = [
  'Read each question carefully before selecting your answer.',
  'Use the palette and Prev / Next to move between questions.',
  'Mark questions for review and revisit them before you submit.',
  'The timer runs continuously and the test auto-submits when it ends.',
];
const OBJ_MONITORED_INSTRUCTION =
  'Do not switch apps or tabs — it is logged and may auto-submit your test.';

// Adaptive has no instructions from the API either — keep these duration-agnostic (the real
// duration + marking are shown in the detail grid, so don't hard-code "20 minutes" / "no
// negative marking" like the mock does).
const ADP_INSTRUCTIONS = [
  'This is an adaptive test: the difficulty of each question adjusts to your performance.',
  'The total time is fixed, but the number of questions is not predetermined — they keep coming until time runs out.',
  'Use Previous and Next to move between questions; you can review and change an earlier answer before you submit.',
  'The timer runs continuously and the test auto-submits when it ends.',
  'Do not switch apps or tabs — it is logged and may auto-submit your test.',
];

// READ_PHONE_STATE — a standard Android runtime permission powering incoming-call detection.
// Not something the exam-guard library grants; the app checks/requests it directly.
const READ_PHONE_STATE = PermissionsAndroid.PERMISSIONS.READ_PHONE_STATE;
const hasReadPhoneState = async (): Promise<boolean> => {
  if (Platform.OS !== 'android' || !READ_PHONE_STATE) return true;
  return PermissionsAndroid.check(READ_PHONE_STATE);
};

// ANSWER_PHONE_CALLS — powers auto-DECLINING incoming calls during the exam (native
// TelecomManager.endCall via exam-guard). Dangerous runtime permission the app requests directly,
// same pattern as READ_PHONE_STATE. Android-only; endCall() itself is API 28+.
const ANSWER_PHONE_CALLS = PermissionsAndroid.PERMISSIONS.ANSWER_PHONE_CALLS;
const hasAnswerPhoneCalls = async (): Promise<boolean> => {
  if (Platform.OS !== 'android' || !ANSWER_PHONE_CALLS) return true;
  return PermissionsAndroid.check(ANSWER_PHONE_CALLS);
};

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
  // Resume of an in-progress attempt: the student already agreed on the first entry, so the
  // "read instructions" checkbox is skipped (not required, not shown).
  resume: boolean;
  // Faculty-authored test description (objective). Empty ⇒ the DESCRIPTION card is hidden.
  description: string;
}

// Cumulative Q ranges from per-section counts (API gives counts, not index ranges).
const objSections = (vm: ObjTestVM): SectionRow[] => {
  let start = 1;
  return vm.sections.map((s) => {
    const end = start + Math.max(0, s.questionCount) - 1;
    const row = {
      name: s.name,
      range: s.questionCount > 0 ? `Q${start}–${end}` : '—',
      marks: s.marks,
      negativeMarks: s.negativeMarks,
    };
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
  if (vm.studentStatus === 'submitted')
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
    instructions: vm.proctoring.tabMonitored
      ? [...OBJ_INSTRUCTIONS, OBJ_MONITORED_INSTRUCTION]
      : OBJ_INSTRUCTIONS,
    startEnabled: gate == null,
    startLabel,
    gate,
    resume: vm.resume,
    description: vm.description,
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
  // Resumed in-progress attempt → "Resume assessment" + skip the agree checkbox (already agreed on
  // the first entry), mirroring the objective resume. A fresh attempt reads "Start assessment".
  startLabel: init.resume ? 'Resume assessment' : 'Start assessment',
  gate: null,
  resume: init.resume,
  description: '',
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
        ? A.sections.map((s) => ({
            name: s.name,
            range: `Q${s.from + 1}–${s.to + 1}`,
            marks: A.marksPerQ,
            negativeMarks: A.negativeMark,
          }))
        : null,
    adaptiveNote: A.kind === 'adp',
    instructions: A.instructions,
    startEnabled: true,
    startLabel: 'Start assessment',
    gate: null,
    resume: false,
    description: '',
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
  // The real fetch in play for this screen (objective details or adaptive init), or null.
  const realQ = isRealObjective ? detailsQ : isRealAdaptive ? initQ : null;
  const tone = toneOf(params.kind);
  const [agreed, setAgreed] = useState(false);
  const [preflightChecking, setPreflightChecking] = useState(false);
  const [preflightFailures, setPreflightFailures] = useState<PreFlightFailure[]>([]);

  // Real title only — while it loads the hero shows a shimmer instead of a placeholder word,
  // so the student never reads a generic "Assessment" that then swaps to the real name.
  const heroTitle = isRealObjective
    ? detailsQ.data?.title
    : isRealAdaptive
      ? initQ.data?.name
      : undefined;
  // OPEN BOOK when the backend turned tab-switch monitoring off — don't claim the attempt is
  // monitored (nothing is logged) and don't gate Start on Device Admin. Reads the proctoring
  // config of whichever real test this is (adaptive init OR objective details); defaults to
  // monitored for the fake flow and until the data loads, so we never under-promise supervision.
  const monitored =
    (isRealAdaptive
      ? initQ.data?.proctoring.tabMonitored
      : detailsQ.data?.proctoring.tabMonitored) ?? true;

  // ANY error opening the test (403/404/409/422 — attempts exceeded, closed, not found,
  // …, or offline) is terminal: the student can't proceed. Show the backend/offline
  // message in an OK alert and CLOSE the page on OK — no inline "something went wrong".
  // Guarded so it fires once.
  const alertedRef = useRef(false);
  useEffect(() => {
    if (!realQ?.isError || alertedRef.current) return;
    alertedRef.current = true;
    const message = objErrorMessage(realQ.error);
    // Adaptive 409 "Test has already been submitted" (handoff Flow 20) → offer the results.
    if (isRealAdaptive && /already\s+(been\s+)?submitted/i.test(message)) {
      showConfirm({
        title: 'Test already submitted',
        message,
        confirmText: 'View results',
        cancelText: 'Close',
        onConfirm: () => navigation.replace('AdaptiveResults', { testId }),
        onCancel: () => navigation.goBack(),
      });
      return;
    }
    showAlert(message, () => navigation.goBack());
  }, [realQ, navigation, isRealAdaptive, testId]);

  // Auto re-check of the device-check modal. These two hooks live ABOVE the loading/error early
  // return so hook order stays stable. `rechecking` guards overlapping re-checks; `recheckRef`
  // holds the latest recheck fn (defined further down, after enterExam) so this effect can call
  // it without depending on definition order. The listener re-runs the gate whenever the app
  // returns to the foreground while the modal is open — so a requirement granted on a Settings
  // screen (DND / Device Admin) drops off the list on return, no "Retry check" tap needed.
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
          {/* subject · faculty still loading — shimmer rather than an empty gap */}
          {isRealObjective || isRealAdaptive ? (
            <View style={styles.heroCodeSkeleton}>
              <Skeleton width="55%" height={8} radius={3} {...HERO_SKELETON} />
            </View>
          ) : null}
        </View>
      </View>
      <Text style={styles.heroEyebrow}>ASSESSMENT</Text>
      {heroTitle ? (
        <Text style={styles.heroTitle}>{heroTitle}</Text>
      ) : isRealObjective || isRealAdaptive ? (
        // Title still loading — shimmer in its place (sized to the real heroTitle line) rather
        // than a placeholder word. Light tint: this sits on the dark gradient hero.
        <View style={styles.heroTitleSkeleton}>
          <Skeleton width="70%" height={22} radius={6} {...HERO_SKELETON} />
        </View>
      ) : null}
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

  // Actual navigation into the exam (runs once entry is allowed).
  const enterExam = (): void => {
    if (params.kind === 'adp') {
      // Adaptive is forward-only (no resume) → always a fresh attempt: wipe any prior proctoring log
      // so the Submitted screen shows only THIS attempt's events.
      clearAdpProctorLog(testId);
      // REPLACE so the Intro is dropped from the stack — returning from the test skips it.
      navigation.replace('AdaptiveExam', { testId, origin: params.origin });
      return;
    }
    // Fresh start (not a resume) → wipe any proctoring log left by a prior abandoned attempt of
    // this same test, so the Submitted screen shows only THIS attempt's events. A resume keeps the
    // existing log (it accumulated across the app being killed).
    if (!detailsQ.data?.resume) clearObjProctorLog(testId);
    // REPLACE (not navigate) so the instructions screen is removed from the stack — coming
    // back from the test (submit / exit / a "closed" error) skips the Intro entirely.
    navigation.replace('ObjectiveExam', {
      testId,
      title: detailsQ.data?.title,
      doe: detailsQ.data?.doe,
      origin: params.origin,
      // Hand the already-fetched details to the exam so it doesn't re-hit getObjectiveTestDetails
      // (attempt-counting session open → occasional 409). undefined for the fake/no-testId flow.
      details: detailsQ.data,
    });
  };

  const start = (): void => {
    if (!v.startEnabled || (v.gate == null && !agreed && !v.resume) || preflightChecking) return;
    // Run the exam-guard pre-flight for ANY real, MONITORED test — objective OR adaptive — so device
    // requirements + Device Admin + the phone/DND runtime permissions are granted BEFORE entering
    // (same pattern as the coding assessment). The exam's mid-test permission watchdog
    // (useExamPermissionWatch) then has something legitimate to watch; skipping this for a monitored
    // adaptive test is what left students trapped on the "Permission revoked" overlay — the watch
    // fired for permissions entry never requested. The library relaxes only the USB/dev-options/ADB
    // checks in __DEV__; every real check still runs.
    // A fake/internal flow (no testId) or an OPEN BOOK test (proctoring.tabMonitored false) needs no
    // lockdown — enter straight away. Screenshot-blocking is unaffected: it needs no permission and
    // applies whenever the exam guard is mounted.
    if (!((isRealObjective || isRealAdaptive) && monitored)) {
      enterExam();
      return;
    }
    setPreflightChecking(true);
    void computeFailures()
      .then((failures) => {
        if (failures.length === 0) enterExam();
        else setPreflightFailures(failures);
      })
      .catch(() => enterExam())
      .finally(() => setPreflightChecking(false));
  };

  // The full device-check gate as ONE list: the library's pre-flight failures plus the two
  // app-side runtime-permission checks. Reused by the initial Start gate AND by the auto
  // re-check that drops a failure off the modal the moment the student grants it.
  const computeFailures = async (): Promise<PreFlightFailure[]> => {
    const result = await runPreFlightCheck();
    // READ_PHONE_STATE is a standard runtime permission (not one the library grants), so
    // check it app-side and fold it into the same device-check gate. It powers incoming-call
    // detection during the exam (blur + log). Android-only.
    const failures = [...result.failures];
    if (Platform.OS === 'android' && !(await hasReadPhoneState())) {
      failures.push({
        code: 'PHONE_STATE_MISSING',
        message: 'Phone permission is not granted',
        instruction:
          'Needed to detect incoming calls during the exam so they can be flagged. Tap Allow.',
      });
    }
    // Auto-decline incoming calls during the exam needs ANSWER_PHONE_CALLS (endCall). Fold it
    // into the same gate so the student grants it up front. Android-only.
    if (Platform.OS === 'android' && !(await hasAnswerPhoneCalls())) {
      failures.push({
        code: 'ANSWER_PHONE_CALLS_MISSING',
        message: 'Call permission is not granted',
        instruction: 'Needed to automatically decline incoming calls during the exam. Tap Allow.',
      });
    }
    return failures;
  };

  // Re-run the whole gate and refresh the modal's list: a granted requirement drops off
  // automatically (no "Retry check" tap). When nothing is left, enter the exam straight away —
  // same outcome as tapping Retry with a clean device. `rechecking` (declared above the loading
  // gate for hook-order safety) guards overlapping runs — the awaited grant promise AND the
  // AppState listener can both fire for one grant.
  const recheck = async (): Promise<void> => {
    if (rechecking.current) return;
    rechecking.current = true;
    try {
      const failures = await computeFailures();
      if (failures.length === 0) {
        setPreflightFailures([]);
        enterExam();
      } else {
        setPreflightFailures(failures);
      }
    } catch {
      /* transient check error — leave the current list untouched */
    } finally {
      rechecking.current = false;
    }
  };
  // Expose the latest recheck to the AppState effect mounted above (avoids a use-before-define
  // dependency on this function's position, and keeps the effect off React's hook-order path).
  recheckRef.current = recheck;

  // Fire the OS prompt/settings for a resolvable failure, then re-check so the item disappears
  // on its own. A RUNTIME permission dialog resolves its own promise when the student responds —
  // await THAT (AppState may not fire for an in-task permission dialog, which is why the item
  // used to linger). SETTINGS-based grants (DND / Device Admin) leave the app, so their re-check
  // is driven by the AppState 'active' listener (mounted above) instead.
  const handleGrant = async (code: string): Promise<void> => {
    if (code === 'PHONE_STATE_MISSING' && READ_PHONE_STATE) {
      await PermissionsAndroid.request(READ_PHONE_STATE);
      await recheck();
    } else if (code === 'ANSWER_PHONE_CALLS_MISSING' && ANSWER_PHONE_CALLS) {
      await PermissionsAndroid.request(ANSWER_PHONE_CALLS);
      await recheck();
    } else if (code === 'DND_ACCESS_MISSING') {
      requestDndAccess();
    } else if (code === 'DEVICE_ADMIN_OFF') {
      requestExamAdmin();
    }
  };

  // Pre-flight failures the app can resolve in-place by opening the right OS prompt/settings
  // (all Android; the library no-ops them on iOS, and iOS never raises these codes anyway).
  // The student grants; the item then drops off the list on its own (see handleGrant/recheck) —
  // no "Retry check" tap needed. Everything else stays instruction-only.
  // NOTE: CALL_SCREENING_ROLE_MISSING is intentionally NOT handled — the call-screening role
  // (default "Caller ID & spam" app) is disabled for Play/regular-use reasons, so pre-flight
  // never raises it. See PreFlightCheck + the commented CallScreeningService in the manifest.
  // grantLabel's keys ARE the resolvable set — a code here gets a grant button.
  const grantLabel: Record<string, string> = {
    DEVICE_ADMIN_OFF: 'Grant Device Admin',
    DND_ACCESS_MISSING: 'Allow Do Not Disturb access',
    PHONE_STATE_MISSING: 'Allow phone access',
    ANSWER_PHONE_CALLS_MISSING: 'Allow call access',
  };

  return (
    <View style={styles.screen}>
      {/* iOS: leaving this page with Guided Access still on (e.g. Back after the pre-flight)
          shows the app-wide "Turn off Guided Access" page. Inert on Android. */}
      <GuidedAccessIntroMarker />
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
            {heroMeta(v.course, v.code) ? (
              <Text style={styles.heroCode} numberOfLines={1}>
                {heroMeta(v.course, v.code)}
              </Text>
            ) : null}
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

        {v.description ? (
          <View style={cardStyle}>
            <Eyebrow>Description</Eyebrow>
            <Text style={styles.descText}>{v.description}</Text>
          </View>
        ) : null}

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
                  <Text style={styles.sectionRange}>
                    {s.range} · +{s.marks}
                    {s.negativeMarks ? (
                      <Text style={{ color: ST.danger }}> / −{Math.abs(s.negativeMarks)}</Text>
                    ) : null}
                  </Text>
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
              <Text style={styles.bold}>
                You can move between questions and change earlier answers before you submit.
              </Text>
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

        {/* Copy follows the ACTUAL proctoring config — never claim the attempt is monitored
            when tab-switch logging is off (open book), or nothing would back the warning. */}
        <View style={styles.monitorBox}>
          <Icon.shield size={17} color={ST.warning} style={{ marginTop: 1 }} />
          <Text style={styles.monitorText}>
            {monitored ? (
              <>
                This is a <Text style={styles.bold}>monitored</Text> assessment. Leaving the app,
                switching tabs, or losing network is logged. Repeated violations flag your attempt
                and auto-submit it.
              </>
            ) : (
              <>
                This is an <Text style={styles.bold}>open book</Text> assessment — switching apps is
                not restricted or logged. Just submit before the timer ends.
              </>
            )}
          </Text>
        </View>

        {v.gate ? (
          <View style={styles.gateBox}>
            <Icon.bell size={15} color={ST.danger} style={{ marginTop: 1 }} />
            <Text style={styles.gateText}>{v.gate}</Text>
          </View>
        ) : v.resume ? null : (
          // Resume of an in-progress attempt → the checkbox is skipped (already agreed on entry).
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
              {monitored
                ? "I've read the instructions and agree to take this assessment in monitored mode."
                : "I've read the instructions and am ready to start this assessment."}
            </Text>
          </Touchable>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <PrimaryButton
          label={preflightChecking ? 'Checking device…' : v.startLabel}
          bg={tone.solid}
          height={50}
          fontSize={15}
          full
          disabled={
            !v.startEnabled || (v.gate == null && !agreed && !v.resume) || preflightChecking
          }
          leading={<Icon.play size={15} color={inkOn(tone.solid)} />}
          onPress={start}
        />
      </View>

      {/* Exam-guard pre-flight failures — resolve device requirements before entry. */}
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
              Resolve{' '}
              {preflightFailures.length === 1
                ? 'the issue'
                : `these ${preflightFailures.length} issues`}{' '}
              before starting the test.
            </Text>
            <ScrollView style={styles.pfList} showsVerticalScrollIndicator={false}>
              {preflightFailures.map((f) =>
                // ⚠️ PLATFORM: iOS-only — GUIDED_ACCESS_OFF is only ever raised on iOS. It gets the
                // guided two-step setup (Open Settings + animated walk-through) under a normal issue
                // row instead of a one-line instruction. Android failures render exactly as before.
                Platform.OS === 'ios' && f.code === 'GUIDED_ACCESS_OFF' ? (
                  <View key={f.code} style={styles.pfItem}>
                    <View style={styles.pfDot} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pfMsg}>Guided Access is not started</Text>
                      <View style={styles.pfGuided}>
                        <GuidedAccessSetupPanel onStarted={() => recheckRef.current()} />
                      </View>
                    </View>
                  </View>
                ) : (
                  <View key={f.code} style={styles.pfItem}>
                    <View style={styles.pfDot} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pfMsg}>{preflightText(f).message}</Text>
                      <Text style={styles.pfInstruction}>{preflightText(f).instruction}</Text>
                      {grantLabel[f.code] ? (
                        <Touchable
                          onPress={() => void handleGrant(f.code)}
                          style={styles.pfGrantBtn}
                        >
                          <Icon.shield size={13} color="#fff" />
                          <Text style={styles.pfGrantTx}>{grantLabel[f.code]}</Text>
                        </Touchable>
                      ) : null}
                    </View>
                  </View>
                ),
              )}
            </ScrollView>
            <View style={styles.pfActions}>
              <Touchable onPress={() => setPreflightFailures([])} style={styles.pfDismiss}>
                <Text style={styles.pfDismissTx}>Dismiss</Text>
              </Touchable>
              <Touchable
                onPress={() => {
                  setPreflightFailures([]);
                  start();
                }}
                style={styles.pfRetry}
              >
                <Text style={styles.pfRetryTx}>Retry check</Text>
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
  // Exam-guard pre-flight failure sheet.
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
  pfGrantTx: { color: '#fff', fontFamily: FONTS.sansSemibold, fontSize: 12.5 },
  pfActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  pfDismiss: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: T.line,
  },
  pfDismissTx: { fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: T.muted },
  pfRetry: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 11,
    backgroundColor: T.ink,
  },
  pfRetryTx: { fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: T.surface },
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
  // Occupies the same vertical space as heroTitle so the hero doesn't jump when the real
  // title arrives (lineHeight 28.5 + marginTop 6).
  heroCodeSkeleton: { height: 13, justifyContent: 'center', marginTop: 2 },
  heroTitleSkeleton: { height: 28.5, marginTop: 6, justifyContent: 'center' },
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
  descText: { fontSize: 13, color: T.ink, lineHeight: 20, marginTop: 8 },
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
