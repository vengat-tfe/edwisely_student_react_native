// Assessment — the read + ask flow (prototype "Assessment"). Countdown timer,
// Reading/Questions tabs, scripted AI-scored questions, end/submit via the
// shared showConfirm() (CLAUDE.md: never roll a custom confirm sheet).
// Proctored by react-native-exam-guard (see EXAM_GUARD.md + the "Proctoring"
// block below) — same SEB wiring as assessments/screens/ObjectiveExamScreen.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type AppStateStatus,
} from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import {
  ExamSessionGuard,
  requestExamAdmin,
  ViolationBanner,
  type LockdownLostReason,
  type Violation,
  type ViolationType,
} from 'react-native-exam-guard';
// RN's KeyboardAvoidingView no-ops on Android (behavior=undefined); the keyboard-
// controller one avoids the keyboard correctly on both platforms (KeyboardProvider
// is mounted in AppProviders) — same fix as casestudy/screens/CaseStudyScreen.tsx.
import {
  KeyboardAvoidingView,
  useReanimatedKeyboardAnimation,
} from 'react-native-keyboard-controller';
import Reanimated, { interpolate, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeepScreenAwake, useNetwork } from '@core/hooks';
import { isOfflineError } from '@core/api';
import { GuidedAccessExamMarker, GuidedAccessGuide, Loader, Touchable } from '@core/components';
import { useRealtimeSubscription } from '@core/realtime';
import {
  hideLoader,
  isOnline,
  logger,
  showAlert,
  showConfirm,
  showLoader,
  showToast,
} from '@core/utils';
import { selectAuthProfile } from '@modules/auth';
import { useAppSelector } from '@store/hooks';

import {
  Bar,
  Chip,
  GradingCard,
  HexIcon,
  PdfReading,
  QCard,
  Spinner,
  TimeWarningToast,
} from '../components';
import {
  stuCuriosityAssessmentKeys,
  useCuriosityAttemptLive,
  useGradeQuestion,
  useSubmitCuriosity,
} from '../hooks/useStuCuriosityAssessment';
import {
  attemptTokenStore,
  curiosityProctor,
  curiosityProctoringOf,
  leaseErrorOf,
  stuCuriosityAssessmentApi,
} from '../services/stuCuriosityAssessmentApi';
import { Icon } from '../Icons';
import { FONTS, PRIMARY, ST, T } from '../theme';
import type {
  CuriosityAttemptLive,
  CuriosityLiveCard,
  CuriosityProctorAction,
  CuriosityQuestionResult,
  StuCuriosityAssessmentStackParamList,
} from '../types';

type Nav = NativeStackNavigationProp<StuCuriosityAssessmentStackParamList, 'Assessment'>;
type Route = RouteProp<StuCuriosityAssessmentStackParamList, 'Assessment'>;

/** Which NON-lease 409s mean the ASSESSMENT IS OVER (leave) rather than just "no more
 *  questions allowed" (stay, so the student can still submit). Lease 409s carry a `code`
 *  (ATTEMPT_*) and are branched on that FIRST (handleTerminalError) — they are a lockout, never
 *  a closure, and must never trigger a submit. The remaining 409s have only a message: "This
 *  assessment is closed." / "You have already submitted." / "You have reached the question
 *  limit for this assessment." — only the first two end the attempt. */
const ASSESSMENT_OVER_409 = /clos(ed|ing)|already submitted/i;

/** One wording for every "removed by faculty" exit — realtime broadcast or a 403 from ANY
 *  curiosity call (enter / read / grade / submit) — so the student always learns WHY they were
 *  sent back (QA si-10: they were bounced out with only a generic "not assigned" line). Wording
 *  per the realtime handoff §2.1. */
const REMOVED_MESSAGE =
  'Your faculty removed you from this assessment. Your attempt has been closed.';

/** This device lost the one-device lease (handoff §2.2) — socket kick or a 409
 *  ATTEMPT_TAKEN_OVER on any call. */
const TAKEN_OVER_MESSAGE =
  'This assessment was opened on another device, so this one is no longer active.';

/** `owner_device` from the ATTEMPT_IN_PROGRESS_ELSEWHERE 409 → readable text for the prompt. */
const describeDevice = (d?: string): string => {
  if (d === 'web') return 'the web app';
  if (d === 'android') return 'an Android device';
  if (d === 'ios') return 'an iPhone/iPad';
  return 'another device';
};

/** `new_doe` ("YYYY-MM-DD HH:MM:SS") → "HH:MM" for the end-time toast; null if unparseable. */
const doeClock = (doe: unknown): string | null =>
  typeof doe === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(doe)
    ? doe.slice(11, 16)
    : null;

/** Realtime envelope `ts` → epoch ms. The handoff documents unix SECONDS; tolerate ms too. */
const tsToMs = (ts: number): number => (ts > 1e12 ? ts : ts * 1000);

/** Tap-to-start hints on the empty Questions state: each chip seeds the composer with a starter
 *  for that kind of question (mechanism / comparison / defense — the "strong ones" the copy names). */
const HINT_STARTERS: readonly { word: string; starter: string }[] = [
  { word: 'mechanism', starter: 'What is the mechanism by which ' },
  { word: 'comparison', starter: 'How does this compare with ' },
  { word: 'defense', starter: 'How could this be defended against ' },
];

/** `exam.student_removed`'s `student_ids`, normalised to numbers. The faculty app posts it as a
 *  JSON STRING (`"[123]"`) to removeStudentFromOngoingTest, and the broadcast may echo it back
 *  as-is, as a number array, or as string ids. A bare `.includes()` on the raw value silently
 *  misbehaved: on a string it's a SUBSTRING test (123 matched "[1234]"), on string ids it never
 *  matched a numeric user_id. `null` = no list = broadcast to everyone. */
const parseStudentIds = (raw: unknown): number[] | null => {
  let v: unknown = raw;
  if (typeof raw === 'string') {
    try {
      v = JSON.parse(raw);
    } catch {
      v = raw.split(',');
    }
  }
  if (typeof v === 'number') v = [v];
  if (!Array.isArray(v)) return null;
  const ids = v.map(Number).filter((n) => Number.isFinite(n));
  return ids.length > 0 ? ids : null;
};

const fmtClock = (totalSec: number): string =>
  `${String(Math.floor(totalSec / 60)).padStart(2, '0')}:${String(totalSec % 60).padStart(2, '0')}`;

// exam-guard violations that all mean "the student left the assessment" — the same family the
// objective exam counts as a tab switch (AWAY_VIOLATIONS there). Deduped into ONE count per
// away-period so a single Home press doesn't register twice.
const AWAY_VIOLATIONS: ReadonlySet<ViolationType> = new Set<ViolationType>([
  'APP_BACKGROUNDED',
  'HOME_BUTTON_PRESSED',
  'RECENT_APPS_PRESSED',
  'SPLIT_SCREEN_DETECTED',
]);

/** exam-guard detection → the activity name recorded for faculty (PROCTORING_MOBILE §4).
 *  Only detections that map to a REAL activity name are here; everything else is logged on
 *  device only (the catalog has no generic `warningIssued` equivalent we may send — the
 *  handoff explicitly says not to send it).
 *  ⚠️ The away family (APP_BACKGROUNDED / HOME / RECENT) is deliberately ABSENT: tabHidden /
 *  tabVisible are driven off AppState below, so mapping them here too would double-count one
 *  switch. SPLIT_SCREEN is `windowResized` per the handoff's mobile trigger. */
const VIOLATION_ACTION: Partial<Record<ViolationType, CuriosityProctorAction>> = {
  BACK_BUTTON_PRESSED: 'navigationAttempted',
  SCREENSHOT_TAKEN: 'screenCaptureAttempted',
  SCREEN_RECORD_STARTED: 'screenCaptureAttempted',
  SCREEN_SHARING_DETECTED: 'screenCaptureAttempted',
  SCREEN_MIRROR_DETECTED: 'screenCaptureAttempted',
  EXTERNAL_DISPLAY_DETECTED: 'multiMonitorDetected',
  SPLIT_SCREEN_DETECTED: 'windowResized',
  WIFI_DISABLED_DURING_EXAM: 'networkDisconnected',
};

/** Activities that only make sense while app-switch monitoring is on (`disable_tab_switch`
 *  false) — handoff §5.4. */
const TAB_ACTIONS: ReadonlySet<CuriosityProctorAction> = new Set<CuriosityProctorAction>([
  'tabHidden',
  'tabVisible',
  'windowBlurred',
  'windowFocused',
]);

/** Delay before flushing the offline queue after reconnecting (handoff §3: "about 2 seconds
 *  after it reconnects") — the socket/DNS path isn't usable the instant NetInfo flips. */
const PROCTOR_FLUSH_DELAY_MS = 2000;

/** Timer-v2 §2 — cadence of the server-authoritative timer heartbeat (POST /updateCuriosityTimer).
 *  Beaten on this interval while the attempt is in the FOREGROUND (paused while away so the time
 *  spent reading in another app isn't charged), plus on every proctor violation and once on exit. */
const HEARTBEAT_MS = 120_000;

/** Paste guard fallback: a paste lands its whole payload in ONE change event, so a single
 *  change that adds more than this many characters is treated as a paste even if the clipboard
 *  cache is momentarily stale. Same value as the subjective answer field. */
const PASTE_CHAR_THRESHOLD = 20;

// Already-scored cards (from a resumed session, or a just-graded question) carry
// no coaching fields yet — those are results-only.
const cardToQuestion = (c: CuriosityLiveCard): CuriosityQuestionResult => ({
  id: c.question_number,
  text: c.question_text,
  score: c.score,
  verdict: c.verdict,
  relevance: c.relevance_score,
  depth: c.depth_score,
  bloom: c.blooms_score,
  nudge: '',
  stronger: '',
});

const cardsToQuestions = (cards: CuriosityLiveCard[]): CuriosityQuestionResult[] =>
  cards.map(cardToQuestion);

export const AssessmentScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const network = useNetwork();
  const assessmentId = Number(params.assessmentId);
  // Needed to tell whether an `exam.student_removed` broadcast names US (shared channel), and
  // to scope the stored lease token to this student.
  const myUserId = useAppSelector(selectAuthProfile)?.user_id;
  // `force` flips to true only when the student picks "Continue here" on the
  // ATTEMPT_IN_PROGRESS_ELSEWHERE prompt — that re-runs the ENTRY once with force=1.
  const [force, setForce] = useState(false);
  // `resume` (Intro "Resume" button) → the live ENTER sends `?resume=1`, so the server counts this
  // re-entry against the 2-resume budget and returns resume_count/resumes_left/resume_limit_reached
  // (Timer-v2 §2–3). A fresh first start omits it. It's part of the live query key, so it's fixed
  // for the life of this screen.
  const resume = params.resume ?? false;
  const { data, isError, error } = useCuriosityAttemptLive(
    params.assessmentId,
    myUserId,
    force,
    resume,
  );
  const gradeQuestion = useGradeQuestion();
  const submitCuriosity = useSubmitCuriosity();
  // Screen stays on (no dim / auto-lock) for the whole attempt — a student reading the passage
  // or composing a question can go minutes without touching the display. Same shared hook as
  // the objective/adaptive/subjective exams; released on unmount (submit / leave / removed).
  useKeepScreenAwake(true, 'curiosity-assessment');

  // ── Bottom spacing on a KIOSK screen ────────────────────────────────────
  // ⚠️ PLATFORM: Android — exam-guard's kiosk HIDES the navigation bar (IMMERSIVE_STICKY in
  // ExamGuardModule.enterKioskMode) but sets SYSTEM_UI_FLAG_LAYOUT_STABLE with it, so the
  // system keeps REPORTING the bar's inset: `insets.bottom` stays ~48 px (3-button) / ~16 px
  // (gesture) for a bar that isn't drawn. Honouring it leaves dead space under the composer —
  // both bugs reported here (gap above the keyboard, gap with the keyboard closed) are that one
  // inset. So on Android this screen uses a flat 12 px; iOS keeps the inset (Guided Access does
  // NOT hide the home indicator). `insets.top` is deliberately still honoured on both: the
  // display CUTOUT stays even in immersive, so the title must clear it.
  const bottomPad = Platform.OS === 'android' ? 12 : insets.bottom + 12;
  // With the keyboard up, even iOS's home-indicator inset is covered by the keyboard — track the
  // keyboard's animated progress (0 = down, 1 = up) so the composer sits ON the keyboard instead
  // of snapping at the end of the animation. Same hook as the discussions composer.
  const { progress: kbProgress } = useReanimatedKeyboardAnimation();
  const composerPadStyle = useAnimatedStyle(
    () => ({ paddingBottom: interpolate(kbProgress.value, [0, 1], [bottomPad, 12]) }),
    [bottomPad],
  );

  const [tab, setTab] = useState<'reading' | 'questions'>('reading');
  const [asked, setAsked] = useState<CuriosityQuestionResult[]>([]);
  const [openId, setOpenId] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [pendingText, setPendingText] = useState('');
  const [questionError, setQuestionError] = useState<string | null>(null);
  // 409 — question limit reached: "stop input" per FRONTEND_HANDOFF_FINAL.md §2.2.
  const [closed, setClosed] = useState(false);
  const [sec, setSec] = useState<number | null>(null);
  const [showTimeWarning, setShowTimeWarning] = useState(false);
  const finishedRef = useRef(false);
  const timeWarnedRef = useRef(false);
  const scrollRef = useRef<ScrollView>(null);
  const inputRef = useRef<TextInput>(null);
  const initialSecRef = useRef<number | null>(null);
  const cardsInitRef = useRef(false);
  const handledErrorRef = useRef<unknown>(null);
  // Latest values for callbacks that outlive a render (realtime handlers, async exits).
  const askedRef = useRef(asked);
  askedRef.current = asked;
  const secRef = useRef(sec);
  secRef.current = sec;

  // ── Proctoring config (PROCTORING_MOBILE §2) ────────────────────────────
  // Same switches + event catalog the Intro read, now from the LIVE payload (the authoritative
  // one for the attempt). Defaults keep every attempt monitored when the backend sends nothing.
  const proctoring = useMemo(() => curiosityProctoringOf(data), [data]);
  const proctoringRef = useRef(proctoring);
  proctoringRef.current = proctoring;

  /**
   * Record ONE proctoring activity (PROCTORING_MOBILE §3-§5). Fire-and-forget: queued while
   * offline, never awaited, never surfaced to the student. Gated on:
   *  - `proctoring_enabled` → record nothing at all (§5.3),
   *  - `disable_tab_switch` → drop the four app-switch activities (§5.4),
   *  - `finishedRef` → stop the moment the attempt ends (§5.2).
   * `proctor_event_id` is resolved from the per-assessment catalog at RUNTIME; an activity the
   * catalog doesn't list is still sent, with null, so it lands on the timeline (§3).
   */
  const report = useCallback(
    (action: CuriosityProctorAction, at: Date = new Date()): void => {
      const cfg = proctoringRef.current;
      if (!cfg.enabled || finishedRef.current) return;
      if (TAB_ACTIONS.has(action) && !cfg.tabMonitored) return;
      logger.info(`[SEB][curiosity] proctor ${action}`);
      curiosityProctor.record(assessmentId, action, cfg.eventIds[action] ?? null, at);
    },
    [assessmentId],
  );

  // ── Attempt lease (handoff §2.2) ─────────────────────────────────────────
  // The token this device holds, and WHEN it claimed the lease (for the replayed-kick guard).
  const tokenRef = useRef<string | undefined>(undefined);
  const leaseClaimedAtRef = useRef<number | null>(null);
  useEffect(() => {
    const t = data?.attempt_token;
    if (t && t !== tokenRef.current) {
      tokenRef.current = t;
      leaseClaimedAtRef.current = Date.now();
    }
  }, [data?.attempt_token]);

  // ── Countdown anchored to a WALL-CLOCK deadline (handoff §2 point 2) ─────
  // A decrementing counter drifts while the app is backgrounded (timers are throttled/paused),
  // and an extension written into the displayed seconds would be overwritten by the next tick.
  // So the truth is `deadlineRef` (epoch ms); `sec` is only ever recomputed from it.
  const deadlineRef = useRef<number | null>(null);
  const recomputeSec = useCallback((): void => {
    if (deadlineRef.current === null) return;
    setSec(Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000)));
  }, []);
  const setRemaining = useCallback(
    (remaining: number): void => {
      deadlineRef.current = Date.now() + remaining * 1000;
      recomputeSec();
    },
    [recomputeSec],
  );

  // Seed the deadline from the server's remaining time once the attempt loads.
  useEffect(() => {
    if (data && initialSecRef.current === null) {
      initialSecRef.current = data.seconds_remaining;
      setRemaining(data.seconds_remaining);
    }
  }, [data, setRemaining]);

  // monitoringStarted — ONCE, the moment the live attempt is open (handoff §4). Also the point
  // recording starts; everything below is silent until this has fired.
  const monitoringStartedRef = useRef(false);
  useEffect(() => {
    if (!data || monitoringStartedRef.current) return;
    monitoringStartedRef.current = true;
    report('monitoringStarted');
  }, [data, report]);

  // Resume any already-scored questions from a previous session (mode=live's
  // `cards`) — once, so re-renders don't stomp on newly-asked questions.
  useEffect(() => {
    if (data && data.cards.length > 0 && !cardsInitRef.current) {
      cardsInitRef.current = true;
      setAsked(cardsToQuestions(data.cards));
    }
  }, [data]);

  // Keep the newest item in view: scroll down when grading starts (the
  // GradingCard mounts as the last item) and again once it's replaced by the
  // scored QCard. Scoped to these two triggers (not a generic content-size
  // listener) so expanding an EARLIER question's own breakdown doesn't yank
  // the scroll position away from what the student is reviewing.
  useEffect(() => {
    if (gradeQuestion.isPending) {
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    }
  }, [gradeQuestion.isPending]);
  useEffect(() => {
    if (asked.length > 0) {
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    }
  }, [asked.length]);

  // ── Leaving WITHOUT submitting: removed by faculty / lease taken over ────
  // Handoff §2.1: never call submit (a removal 403s; a lost lease 409s) — that's what produced
  // web's fake success screen. Order: mark the attempt ending FIRST (isExamEnding reads
  // finishedRef, so the guard releases kiosk/proctoring on unmount without a violation or a
  // re-pin), clear the stored token, leave to wherever the student entered from, then ONE
  // persistent message (showAlert, not a toast — a toast was easy to miss). Runs once, whichever
  // trigger (socket event or HTTP 403/409 from any call) lands first.
  const leftRef = useRef(false);
  const leaveWithoutSubmit = useCallback(
    (message: string, why: 'removed' | 'takenOver'): void => {
      if (leftRef.current) return;
      leftRef.current = true;
      finishedRef.current = true;
      logger.info(`[RT][curiosity] leaving without submit (${why})`);
      if (myUserId != null) attemptTokenStore.clear(myUserId, assessmentId);
      navigation.getParent()?.goBack();
      // After the exam screen (and its native guard) is gone — a JS overlay can render behind a
      // native Modal, so the popup is raised on the screen we land on.
      requestAnimationFrame(() => showAlert(message, undefined, 'Assessment closed'));
    },
    [navigation, myUserId, assessmentId],
  );
  const exitRemoved = useCallback(
    () => leaveWithoutSubmit(REMOVED_MESSAGE, 'removed'),
    [leaveWithoutSubmit],
  );
  const exitTakenOver = useCallback(
    () => leaveWithoutSubmit(TAKEN_OVER_MESSAGE, 'takenOver'),
    [leaveWithoutSubmit],
  );

  /** Route a failure from ANY curiosity call to the right teardown. Returns true if handled. */
  const handleTerminalError = useCallback(
    (err: unknown): boolean => {
      if (leaseErrorOf(err)?.code === 'ATTEMPT_TAKEN_OVER') {
        exitTakenOver();
        return true;
      }
      if ((err as { status?: number } | null)?.status === 403) {
        exitRemoved();
        return true;
      }
      return false;
    },
    [exitRemoved, exitTakenOver],
  );

  // ── Faculty ended the assessment (exam.ended) ────────────────────────────
  // Unlike a removal the student IS still assigned, so their work is submitted (`reason: 'flag'`
  // — the API's own auto-submit reason, what web sends after endTest) and they land on the
  // Submitted screen with "Your faculty ended this assessment." A 409 "already submitted" (the
  // backend may have finalized it already) still lands there; a 403 / lease 409 means they
  // weren't ours to submit → the no-submit exits above.
  const closedRef = useRef(false);
  const exitClosed = useCallback((): void => {
    if (closedRef.current || leftRef.current || !data) return;
    closedRef.current = true;
    finishedRef.current = true; // stops the countdown's auto-submit path
    const list = askedRef.current;
    const best = list.length ? Math.max(...list.map((q) => q.score)) : 0;
    const timeUsed = (initialSecRef.current ?? 0) - (secRef.current ?? 0);
    showLoader('Submitting…');
    void stuCuriosityAssessmentApi
      .submitCuriosity(data.id, 'flag', tokenRef.current)
      .then(
        (res) => (typeof res.questions_submitted === 'number' ? res.questions_submitted : null),
        (err: unknown) => (handleTerminalError(err) ? 'left' : null),
      )
      .then((submitted) => {
        hideLoader();
        if (submitted === 'left' || leftRef.current) return;
        if (myUserId != null) attemptTokenStore.clear(myUserId, data.id);
        navigation.replace('Submitted', {
          assessmentId: String(data.id),
          asked: submitted ?? list.length,
          best,
          timeUsed,
          reason: 'facultyEnded',
        });
      });
  }, [data, navigation, myUserId, handleTerminalError]);

  // ── Entry failures (mode=live WITH device) ───────────────────────────────
  useEffect(() => {
    if (!isError || handledErrorRef.current === error) return;
    handledErrorRef.current = error;
    const lease = leaseErrorOf(error);
    if (lease?.code === 'ATTEMPT_IN_PROGRESS_ELSEWHERE') {
      // Never fail or silently take over — ask (handoff §2.2). Exam-guard isn't mounted yet
      // (the screen is still on its loader), so nothing is locked while this is up.
      showConfirm({
        title: 'You’re already writing on another device',
        message: `This assessment is open on ${describeDevice(lease.ownerDevice)}. Continuing here will close it there. Every question you have already submitted is saved.`,
        confirmText: 'Continue here',
        cancelText: 'Cancel',
        // Re-enter with force=1 → this device takes the lease, the other is kicked.
        onConfirm: () => setForce(true),
        // Stay out: back to the instructions screen; the other device is untouched.
        onCancel: () => navigation.goBack(),
      });
      return;
    }
    if (handleTerminalError(error)) return;
    // 409 already submitted / closed / not open / reading still preparing — leave with the
    // server's reason instead of the global popup (see useCuriosityAttemptLive).
    showToast(typeof error.details === 'string' ? error.details : 'Something went wrong.');
    navigation.getParent()?.goBack();
  }, [isError, error, navigation, handleTerminalError]);

  const finish = (reason: 'time' | 'ended'): void => {
    if (finishedRef.current || !data) return;
    finishedRef.current = true;
    const timeUsed = (initialSecRef.current ?? 0) - (sec ?? 0);
    const best = asked.length ? Math.max(...asked.map((q) => q.score)) : 0;
    // Global blocking loader for the duration of the mutating call (CLAUDE.md
    // "shared global overlays" rule) — it's a full-screen overlay, so it also
    // stops a stray tap from reaching whatever renders next while this is in flight.
    showLoader('Submitting…');
    submitCuriosity.mutate(
      {
        id: data.id,
        reason: reason === 'time' ? 'timer' : 'button',
        attemptToken: tokenRef.current,
      },
      {
        onSuccess: (result) => {
          if (myUserId != null) attemptTokenStore.clear(myUserId, data.id);
          navigation.replace('Submitted', {
            assessmentId: String(data.id),
            asked:
              typeof result.questions_submitted === 'number'
                ? result.questions_submitted
                : asked.length,
            best,
            timeUsed,
            reason,
          });
        },
        onError: (err) => {
          // 403 (removed) / 409 ATTEMPT_TAKEN_OVER → leave without a success screen.
          if (handleTerminalError(err)) return;
          // A real submit can genuinely fail (network/server) — let the student retry
          // instead of getting stuck (finishedRef would otherwise block every retry).
          finishedRef.current = false;
          // The mutation is silent (see useSubmitCuriosity), so the popup is raised here. An
          // offline abort was already alerted by the api layer — don't double it.
          if (!isOfflineError(err)) {
            showAlert(
              typeof err.details === 'string'
                ? err.details
                : 'Couldn’t submit the assessment. Please try again.',
            );
          }
        },
        onSettled: () => {
          hideLoader();
        },
      },
    );
  };

  // Tick from the deadline. 500 ms so the display never lags a whole second behind it; a tick
  // after a long background jumps straight to the true remaining time.
  const timerArmed = sec !== null;
  useEffect(() => {
    if (!timerArmed) return undefined;
    const t = setInterval(recomputeSec, 500);
    return () => clearInterval(t);
  }, [timerArmed, recomputeSec]);

  // ── Server-authoritative timer heartbeat (Timer-v2 §1–4) ──────────────────
  // POST /updateCuriosityTimer is the source of truth for remaining time. Each beat sends the
  // FE's last-known remaining and the response's `seconds_remaining` RE-ANCHORS the local
  // countdown (server wins); `submitted` / `resume_limit_reached` / a 0 remaining mean the attempt
  // is over → we finalize on our side too. Fired on an interval while FOREGROUND (the interval
  // below only runs while `appActive`, so away-time isn't beaten and therefore isn't charged — on
  // return `reconcile()` re-syncs), on every proctor violation, and once on exit (final beat).
  const beatInFlightRef = useRef(false);
  const sendBeat = (isFinal = false): void => {
    if (!data || leftRef.current) return;
    if (finishedRef.current && !isFinal) return;
    if (beatInFlightRef.current) return;
    beatInFlightRef.current = true;
    void stuCuriosityAssessmentApi
      .updateTimer(data.id, tokenRef.current, secRef.current)
      .then(
        (resp) => {
          if (leftRef.current || (finishedRef.current && !isFinal)) return;
          if (typeof resp.seconds_remaining === 'number') setRemaining(resp.seconds_remaining);
          // Server says the attempt is over — it finalized it, the student is out of resumes, or
          // the clock hit 0. finish() guards its own re-entry, so a later beat can't double-submit.
          if (resp.submitted || resp.resume_limit_reached || (resp.seconds_remaining ?? 1) <= 0) {
            finish('time');
          }
        },
        // A removal (403) / lease takeover (409) tears the attempt down; anything else (offline,
        // transient 5xx) is ignored — the next beat or the foreground reconcile recovers it.
        (err: unknown) => {
          handleTerminalError(err);
        },
      )
      .finally(() => {
        beatInFlightRef.current = false;
      });
  };
  // Latest beat fn for the interval/violation callers, so the 2-minute cadence is never reset by
  // the 500 ms display tick re-rendering the screen (a fresh setInterval each render would mean a
  // beat that never fires).
  const beatRef = useRef(sendBeat);
  beatRef.current = sendBeat;

  // Foreground flag that gates the heartbeat interval — paused while away (Timer-v2 §2).
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setAppActive(s === 'active'));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!timerArmed || !appActive) return undefined;
    const t = setInterval(() => beatRef.current(), HEARTBEAT_MS);
    return () => clearInterval(t);
  }, [timerArmed, appActive]);

  // Final beat on exit (Timer-v2 §2) — on an unmount while the attempt is still LIVE (not
  // submitted, not torn down by a removal/takeover), tell the server the last-known remaining
  // time. Fire-and-forget: the screen is going away, so nothing consumes the response. A normal
  // submit / teardown already set finishedRef/leftRef, so this won't fire a stray post-submit beat.
  useEffect(
    () => () => {
      if (finishedRef.current || leftRef.current) return;
      void stuCuriosityAssessmentApi
        .updateTimer(assessmentId, tokenRef.current, secRef.current)
        .catch(() => {});
    },
    [assessmentId],
  );

  // Live-entry resume/time gate (Timer-v2 §3) — the student entered this screen but the server
  // says the attempt is already over for them: out of resumes, or (defensively) the clock has
  // expired. Don't show the exam — submit immediately (reason 'timer') and route to Submitted.
  // The sec<=0 case is also caught by the auto-submit effect below once the deadline seeds; this
  // adds the resume_limit_reached case. Runs once; finish() guards re-entry.
  const entryGatedRef = useRef(false);
  useEffect(() => {
    if (!data || entryGatedRef.current || finishedRef.current) return;
    if (data.resume_limit_reached === true || data.seconds_remaining <= 0) {
      entryGatedRef.current = true;
      finish('time');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  // Out of time → auto-submit (no confirmation). Recorded BEFORE finish() sets finishedRef
  // (which stops all reporting) — autoSubmitTriggered, handoff §4.
  useEffect(() => {
    if (sec !== null && sec <= 0 && !finishedRef.current) {
      report('autoSubmitTriggered');
      finish('time');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sec]);

  // One-time "1 minute left" notice — fires the instant the countdown crosses
  // under 60s, not on every tick while it stays there.
  useEffect(() => {
    if (sec !== null && sec <= 60 && !timeWarnedRef.current) {
      timeWarnedRef.current = true;
      setShowTimeWarning(true);
    }
  }, [sec]);

  /** Push the deadline out by `extra` seconds (exam.duration_extended). */
  const extendBy = useCallback(
    (extra: number): void => {
      if (deadlineRef.current === null) return;
      deadlineRef.current += extra * 1000;
      if (initialSecRef.current !== null) initialSecRef.current += extra; // keeps timeUsed honest
      // Back above the 1-minute mark → re-arm the "1 minute left" notice for later.
      if (deadlineRef.current - Date.now() > 60_000) {
        timeWarnedRef.current = false;
        setShowTimeWarning(false);
      }
      recomputeSec();
    },
    [recomputeSec],
  );

  // ── REST reconcile (handoff §2 point 4) ──────────────────────────────────
  // A PLAIN READ (token, no `device` — never a re-entry) after a socket gap / unrecovered
  // reconnect, on return to the foreground, and on the reading's Retry. Re-anchors the deadline,
  // refreshes the presigned reading_url, and is the backstop for a missed removal / takeover /
  // end (403 / lease 409 / closed 409). Raw api (no global popup); an offline GET aborts
  // silently, so any other failure is ignored.
  const reconcilingRef = useRef(false);
  const reconcile = useCallback((): void => {
    if (finishedRef.current || reconcilingRef.current || !data) return;
    reconcilingRef.current = true;
    stuCuriosityAssessmentApi
      .readAttemptLive(assessmentId, tokenRef.current)
      .then((fresh) => {
        if (finishedRef.current) return;
        setRemaining(fresh.seconds_remaining);
        queryClient.setQueryData<CuriosityAttemptLive>(
          stuCuriosityAssessmentKeys.live(params.assessmentId, force, resume),
          (old) => ({ ...fresh, attempt_token: fresh.attempt_token ?? old?.attempt_token }),
        );
      })
      .catch((err: unknown) => {
        if (handleTerminalError(err)) return;
        const msg = (err as { status?: number; details?: unknown } | null) ?? {};
        if (msg.status === 409 && ASSESSMENT_OVER_409.test(String(msg.details ?? ''))) {
          exitClosed();
        }
      })
      .finally(() => {
        reconcilingRef.current = false;
      });
  }, [
    data,
    assessmentId,
    params.assessmentId,
    force,
    resume,
    queryClient,
    setRemaining,
    handleTerminalError,
    exitClosed,
  ]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') reconcile();
    });
    return () => sub.remove();
  }, [reconcile]);

  // ── Realtime (handoff §1–2): BOTH channels, only while the attempt is open ──
  // ROOM channel — shared by the faculty and every student writing this assessment.
  //  - exam.duration_extended {extra_seconds} → push the deadline out + toast
  //  - exam.end_time_extended {new_doe}       → WINDOW moved: toast only, countdown untouched
  //  - exam.ended                             → submit, then the Submitted screen
  //  - exam.student_removed {student_ids}     → if it names us (or is empty): leave, NO submit
  // (exam.paused/resumed/force_submit/time_updated are not published for curiosity.)
  const attemptOpen = Boolean(data);
  useRealtimeSubscription<{ student_ids?: unknown; extra_seconds?: number; new_doe?: string }>(
    { featureId: 44, scope: 'activity', activityId: assessmentId },
    {
      onEvent: (e) => {
        logger.info(`[RT][curiosity] ${e.type} ${JSON.stringify(e.payload ?? null)}`);
        if (finishedRef.current) return;
        switch (e.type) {
          case 'exam.ended':
            exitClosed();
            break;
          case 'exam.duration_extended': {
            // No amount → nothing safe to apply (the server still honours it at submit).
            const extra = Number(e.payload?.extra_seconds);
            if (!Number.isFinite(extra) || extra <= 0) return;
            extendBy(extra);
            const mins = Math.round(extra / 60);
            showToast(
              mins >= 1
                ? `Your faculty extended the time by ${mins} minute${mins !== 1 ? 's' : ''}.`
                : `Your faculty extended the time by ${extra} seconds.`,
            );
            break;
          }
          case 'exam.end_time_extended': {
            // Informational (handoff si-9): the assessment WINDOW moved, not this attempt's
            // time limit — never touch the countdown here.
            const at = doeClock(e.payload?.new_doe);
            showToast(
              at
                ? `Your faculty extended the assessment window to ${at}.`
                : 'Your faculty extended the assessment window.',
            );
            break;
          }
          case 'exam.student_removed': {
            // Empty/absent list = everyone (same broadcast convention as the objective exam).
            const ids = parseStudentIds(e.payload?.student_ids);
            const mine = !ids || (myUserId != null && ids.includes(Number(myUserId)));
            if (mine) exitRemoved();
            break;
          }
          default:
            break; // monitor.* → faculty-only signals
        }
      },
      onGap: reconcile,
    },
    attemptOpen,
  );

  // PER-STUDENT channel — pinned by the backend to the caller (no studentId sent). Carries the
  // lease kick, which is NOT on the room channel. It's per STUDENT, not per device: the device
  // that just TOOK the attempt is subscribed too, so act only when the kick names OUR token.
  useRealtimeSubscription<{ evicted_token?: string }>(
    { featureId: 44, scope: 'student', activityId: assessmentId },
    {
      onEvent: (e) => {
        logger.info(`[RT][curiosity:student] ${e.type} ${JSON.stringify(e.payload ?? null)}`);
        if (e.type !== 'exam.attempt_taken_over' || finishedRef.current) return;
        const evicted = e.payload?.evicted_token;
        // Missing evicted_token (older backend) → ignore; the 409 / reconcile will catch it.
        if (!evicted || evicted !== tokenRef.current) return;
        // Recoverable channel → history replays on reconnect. A kick older than our own claim
        // (1 s skew allowance) is a stale one from an earlier takeover — ignore it.
        const claimedAt = leaseClaimedAtRef.current;
        if (claimedAt !== null && e.ts != null && tsToMs(e.ts) < claimedAt - 1000) return;
        exitTakenOver();
      },
      onGap: reconcile,
    },
    attemptOpen,
  );

  // ── Proctoring (exam-guard / "SEB") ──────────────────────────────────────
  // Same wiring as assessments/screens/ObjectiveExamScreen: <ExamSessionGuard> engages
  // screenshot-blocking + the detection guards for as long as this screen is mounted, and
  // streams every detection through `onViolation`.
  //
  // Detections are now BOTH shown to the student (<ViolationBanner/>) and recorded for faculty
  // via `report()` → recordCuriosityProctorAction (PROCTORING_MOBILE §3-§4).
  //
  // ⛔ ONE rule that differs from the objective test: curiosity NEVER auto-submits on app
  // switches. `tab_switch_threshold` is deliberately ignored (PROCTORING_MOBILE §2 + §5.1) —
  // the student is expected to switch to the attached reading document, and honouring the
  // threshold is exactly what auto-submitted web attempts on the 3rd switch. Warn-only here:
  // the banner shows, the activity is recorded, the attempt continues.
  const awayRef = useRef(false);
  const awayCountRef = useRef(0);
  const onViolation = useCallback(
    (v: Violation) => {
      // AppMonitorGuard emits APP_BACKGROUNDED TWICE per episode: on leaving, and again on
      // returning (that one carries metadata.durationMs). Only the leaving edge is a new
      // away-period — the echo is logged but never counted, so a single switch counts once.
      const isReturnEcho = typeof v.metadata?.durationMs === 'number';
      if (AWAY_VIOLATIONS.has(v.type) && !isReturnEcho) {
        if (awayRef.current) return; // still the same away-period
        awayRef.current = true;
        awayCountRef.current += 1;
        // NOT reported here — AppState records tabHidden/tabVisible for this same episode.
        logger.info(`[SEB][curiosity] tab-away #${awayCountRef.current} [${v.type}] (unlimited)`);
        return;
      }
      logger.info(`[SEB][curiosity] violation: ${v.type}`);
      const action = VIOLATION_ACTION[v.type];
      if (action) report(action);
      // Timer-v2 §2 — beat on every (non-away) violation, so the server's remaining time is fresh
      // at the moment of a flagged event. The away family returned above; it must NOT beat (that
      // would charge the instant of leaving, which §2 says to pause).
      beatRef.current();
    },
    [report],
  );

  // App lifecycle → the four "left the attempt" activities (handoff §4). AppState is the ONE
  // source for these (the equivalent exam-guard violations are deliberately unmapped) so a
  // single switch is recorded exactly once:
  //   background → tabHidden,  back from background → tabVisible
  //   inactive   → windowBlurred (iOS call/control-centre overlay, split-screen focus loss),
  //                back from inactive → windowFocused
  // Also clears the away dedupe so the NEXT switch counts again.
  const prevAppStateRef = useRef<AppStateStatus>(AppState.currentState);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      const prev = prevAppStateRef.current;
      prevAppStateRef.current = next;
      if (next === 'active') {
        awayRef.current = false;
        if (prev === 'background') report('tabVisible');
        else if (prev === 'inactive') report('windowFocused');
        return;
      }
      if (next === 'background') report('tabHidden');
      else if (next === 'inactive') report('windowBlurred');
    });
    return () => sub.remove();
  }, [report]);

  // Network drops (handoff §4 + §3): `networkDisconnected` is QUEUED with the timestamp of the
  // drop itself (nothing can be sent while offline) and flushed ~2 s after reconnecting, right
  // after `networkReconnected`, so the faculty log reads in the real order.
  const wasOnlineRef = useRef(isOnline());
  useEffect(() => {
    const online = network.isConnected;
    if (online === wasOnlineRef.current) return;
    wasOnlineRef.current = online;
    if (!online) {
      report('networkDisconnected');
      return;
    }
    const t = setTimeout(() => {
      report('networkReconnected');
      curiosityProctor.flush();
    }, PROCTOR_FLUSH_DELAY_MS);
    return () => clearTimeout(t);
  }, [network.isConnected, report]);

  // Nothing queued may outlive the attempt (a later attempt would flush stale rows).
  useEffect(() => () => curiosityProctor.clear(), []);

  // Never let the kiosk guard raise Android's "Screen pinning" prompt while the attempt is
  // finishing — a prompt confirmed after we navigate would pin the student on the Submitted
  // screen (EXAM_GUARD.md §4).
  const isExamEnding = useCallback(() => finishedRef.current, []);

  // ── Lockdown lost mid-attempt (unpinned / Device Admin revoked / Guided Access ended) ──
  // `UNPINNED` self-heals (the guard re-pins immediately) so it's logged but never blocks. The
  // other two need the STUDENT to act, so the attempt is blocked until lockdown is back.
  // ⚠️ PLATFORM: Android can re-grant in-app (Device Admin dialog); iOS Guided Access is
  // user-only, so there we can only instruct.
  const [lockdownLost, setLockdownLost] = useState<LockdownLostReason | null>(null);
  const onLockdownLost = useCallback(
    (reason: LockdownLostReason) => {
      logger.info(
        `[SEB][curiosity] lockdown lost: ${reason}${reason === 'UNPINNED' ? ' (self-heals)' : ' → blocking'}`,
      );
      // Losing kiosk/Guided Access IS leaving the app's enforced fullscreen (handoff §4).
      report('fullscreenExited');
      if (reason !== 'UNPINNED') setLockdownLost(reason);
    },
    [report],
  );
  const onLockdownRestored = useCallback(() => {
    logger.info('[SEB][curiosity] lockdown restored');
    report('fullscreenEntered');
    setLockdownLost(null);
  }, [report]);

  // Clipboard cache for the paste guard below. Refreshed on entry, when the app returns to the
  // foreground (the student copied something in another app), and via the OS clipboard-change
  // listener — NOT per keystroke, so Android 12's "pasted from clipboard" toast doesn't fire
  // while the student types. Same approach as the subjective answer field.
  const clipboardRef = useRef('');
  useEffect(() => {
    let alive = true;
    const refresh = (): void => {
      Clipboard.getStringAsync()
        .then((s) => {
          if (alive) clipboardRef.current = (s ?? '').trim();
        })
        .catch(() => {});
    };
    refresh();
    // Guard the native listener: if expo-clipboard isn't in the native build yet this throws —
    // fall back to the PASTE_CHAR_THRESHOLD check (getStringAsync also no-ops via catch).
    let clipSub: { remove: () => void } | null = null;
    try {
      clipSub = Clipboard.addClipboardListener(refresh);
    } catch {
      /* native module unavailable — the length fallback still guards pastes */
    }
    const appSub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => {
      alive = false;
      clipSub?.remove();
      appSub.remove();
    };
  }, []);

  // Question box change WITH A PASTE GUARD. `contextMenuHidden` (below) hides the long-press
  // select/copy/paste menu, but the keyboard's clipboard strip (Gboard) and a hardware Ctrl+V
  // bypass it — so detect the paste here: if this change inserted a run equal to the cached
  // clipboard text, or a block too large to have been typed, drop it. Typing (incl. gesture
  // typing and autocorrect) never matches the clipboard, so normal input is untouched.
  const onDraftChange = (next: string): void => {
    if (next.length > draft.length) {
      const clip = clipboardRef.current;
      const pastedClip = clip.length >= 2 && next.includes(clip) && !draft.includes(clip);
      const pastedBlock = next.length - draft.length > PASTE_CHAR_THRESHOLD;
      if (pastedClip || pastedBlock) {
        // Recorded either way; only BLOCKED when the assessment says so (handoff §2 notes on
        // disable_copy_paste).
        report('pasteAttempted');
        if (proctoring.disableCopyPaste) {
          showToast('Pasting is disabled during this assessment.');
          return; // drop the paste — keep what was already typed
        }
      }
    }
    setDraft(next);
  };

  // [SEB] One-time trace of the resolved guard setup (prints to the Metro terminal) — grep the
  // device log for "[SEB]" to follow the whole exam-guard lifecycle, same as the other modules.
  useEffect(() => {
    if (!data) return;
    const p = proctoringRef.current;
    logger.info(
      `[SEB][curiosity] guard config → enabled=${p.enabled} mode=${p.mode || 'n/a'} ` +
        `tabMonitored=${p.tabMonitored} kiosk=${p.enabled} ` +
        `copyPaste=${p.disableCopyPaste ? 'blocked' : 'allowed'} ` +
        `catalog=[${Object.keys(p.eventIds).join(',') || 'none'}] ` +
        'tabThreshold=IGNORED (never auto-submits)',
    );
  }, [data]);

  if (isError || !data || sec === null) {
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

  const target = data.question_count;
  const reachedTarget = asked.length >= target;
  const lowTime = sec <= 60;

  const confirmEnd = (): void => {
    if (asked.length === 0) {
      showConfirm({
        title: 'Leave the assessment?',
        message: 'You haven’t asked anything yet — nothing will be submitted.',
        confirmText: 'Leave assessment',
        cancelText: 'Keep going',
        destructive: true,
        onConfirm: () => {
          // Mark the attempt as ending BEFORE navigating (isExamEnding reads this): otherwise the
          // kiosk guard's 500 ms re-check could raise Android's "Screen pinning" prompt on the way
          // out, and a prompt confirmed after we leave would pin the student on Activity Wall.
          finishedRef.current = true;
          navigation.goBack();
        },
      });
      return;
    }
    const atTarget = asked.length >= target;
    showConfirm({
      title: atTarget ? 'Submit the assessment?' : 'Are you sure you want to end?',
      message: atTarget
        ? `Your ${asked.length} response${asked.length !== 1 ? 's' : ''} will be submitted for evaluation and can’t be changed. Results are released once grading is complete.`
        : `Your ${asked.length} response${asked.length !== 1 ? 's' : ''} will be submitted for evaluation and can’t be changed. Any remaining questions will be left unanswered. Results are released once grading is complete.`,
      confirmText: atTarget ? 'Yes, submit' : 'Yes, end the assessment',
      cancelText: 'Keep going',
      destructive: true,
      onConfirm: () => finish('ended'),
    });
  };

  const submitQuestion = (): void => {
    if (gradeQuestion.isPending || reachedTarget || closed || !draft.trim()) return;
    const text = draft.trim();
    setQuestionError(null);
    setPendingText(text);
    setDraft('');
    gradeQuestion.mutate(
      { id: data.id, question: text, attemptToken: tokenRef.current },
      {
        onSuccess: (card) => {
          setAsked((prev) => [...prev, cardToQuestion(card)]);
          setOpenId(card.question_number);
        },
        onError: (error) => {
          const message = typeof error.details === 'string' ? error.details : null;
          if (handleTerminalError(error)) {
            // 403 = removed by faculty / 409 ATTEMPT_TAKEN_OVER = lease lost. The REST backstop
            // for the realtime handlers above (covers a missed/undelivered event): leave without
            // submitting instead of stranding the student behind an inline error.
          } else if (error.status === 409 && ASSESSMENT_OVER_409.test(message ?? '')) {
            // The assessment itself is over (faculty ended it / already submitted) — REST
            // backstop for the realtime handler above, covering a missed event. Leave, so the
            // student isn't left staring at a live timer on a dead assessment.
            // NOTE: matched on the message because 409 also covers "You have reached the
            // question limit", which must NOT exit — that student still has work to submit
            // (see the handoff's 409 table). A message we don't recognise falls through to
            // the stop-input banner below, which is the safe default.
            exitClosed();
          } else if (error.status === 409) {
            // Question limit reached — stop input but keep them here so they can submit.
            setClosed(true);
            setQuestionError(message ?? 'This assessment is closed.');
          } else {
            // 422 (guard-rejected, no slot consumed) / 503 (temporary) / anything
            // unexpected — restore the draft so they can edit and retry.
            setQuestionError(message ?? 'Something went wrong. Please try again.');
            setDraft(text);
          }
        },
      },
    );
  };

  return (
    // Exam-guard: engages screenshot-blocking (FLAG_SECURE / iOS secure window) + the detection
    // guards on mount and stops them on unmount (submit / leave), streaming every detection into
    // `onViolation` above. It also consumes the Android hardware back button, so the ONLY way out
    // of a live attempt is the "End" button (which confirms, then submits) — a back press used to
    // abandon the attempt silently.
    // Kiosk/app-pinning is ON (no `disableKiosk`), matching the objective exam for every
    // monitored test: Intro's pre-flight gate has already made the student grant Device Admin,
    // so the guard can pin the app and re-pin it if they escape.
    // ⚠️ PLATFORM: Android pins via Lock-Task (Device Admin). iOS lockdown is Guided Access,
    // which only the user can start — there the guard can detect it but never engage it.
    <ExamSessionGuard
      examId={String(data.id)}
      candidateId={String(data.id)}
      config={{
        onViolation,
        isExamEnding,
        onLockdownLost,
        onLockdownRestored,
        // Kiosk hinges on the MASTER switch only. Deliberately NOT on `force_fullscreen`:
        // PROCTORING_MOBILE never ties lockdown to it, and the faculty app has no proctoring
        // UI for curiosity yet — so a column defaulting to 0 would silently drop lockdown on
        // every attempt. Revisit once faculty can actually set these per assessment.
        disableKiosk: !proctoring.enabled,
        // Proctoring off ⇒ start no detection monitors at all: nothing is flagged and none of
        // the native sensors/permissions are engaged (no iOS Bluetooth prompt, no DND demand).
        // Screenshot-blocking is independent and still applies.
        disableMonitoring: !proctoring.enabled,
      }}
    >
      <GuidedAccessExamMarker />
      <KeyboardAvoidingView style={styles.screen} behavior="padding" keyboardVerticalOffset={0}>
        <TimeWarningToast
          visible={showTimeWarning}
          message="Only 1 minute left — wrap up your question."
          topInset={insets.top}
          onDismiss={() => setShowTimeWarning(false)}
        />
        <View style={[styles.topBar, { paddingTop: insets.top + 10 }]}>
          <View style={styles.topBarRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.topTitle} numberOfLines={1}>
                {data.name}
              </Text>
              {/* Not returned by the live endpoint yet — blank until it is. */}
              <Text style={styles.topSub}>{''}</Text>
            </View>
            <View style={[styles.clockPill, lowTime && { backgroundColor: ST.dangerSoft }]}>
              <Icon.clock size={13} color={lowTime ? ST.danger : T.muted} />
              <Text style={[styles.clockText, lowTime && { color: ST.danger }]}>
                {fmtClock(sec)}
              </Text>
            </View>
            <Touchable
              accessibilityLabel="End assessment"
              onPress={confirmEnd}
              style={styles.endBtn}
            >
              <Icon.flag size={13} color={T.muted} />
              <Text style={styles.endBtnText}>End</Text>
            </Touchable>
          </View>
          <View style={styles.progressRow}>
            <Text style={styles.progressLabel}>
              Asked {asked.length} / {target}
            </Text>
            <View style={{ flex: 1 }}>
              <Bar
                value={(asked.length / target) * 100}
                color={PRIMARY.solid}
                height={5}
                track={T.surfaceAlt}
              />
            </View>
          </View>
        </View>

        <View style={styles.tabsRow}>
          {(
            [
              ['reading', 'Reading'],
              ['questions', `Questions · ${asked.length}/${target}`],
            ] as const
          ).map(([id, label]) => (
            <Touchable
              key={id}
              onPress={() => setTab(id)}
              style={[styles.tabBtn, tab === id && styles.tabBtnActive]}
            >
              <Text style={[styles.tabLabel, tab === id && styles.tabLabelActive]}>{label}</Text>
            </Touchable>
          ))}
        </View>
        <View style={styles.tabsDivider} />

        {tab === 'reading' ? (
          // Its own fixed-size pane, NOT inside the questions ScrollView below —
          // react-native-pdf needs an explicit width/height and manages its own
          // multi-page scrolling; nesting it in another ScrollView breaks paging.
          <View style={styles.readingPane}>
            {/* A retry also refetches mode=live, so an expired presigned reading_url is
                replaced rather than re-requested. */}
            <PdfReading url={data.reading_url} onRetry={reconcile} />
            <View style={[styles.readingFooter, { paddingBottom: bottomPad }]}>
              <Touchable onPress={() => setTab('questions')} style={styles.readingCta}>
                <Text style={styles.readingCtaText}>Back to your questions</Text>
                <Icon.arrowRight size={15} color="#fff" />
              </Touchable>
            </View>
          </View>
        ) : (
          <ScrollView
            ref={scrollRef}
            style={styles.flex1}
            contentContainerStyle={styles.body}
            showsVerticalScrollIndicator={false}
          >
            <View style={{ gap: 13 }}>
              {asked.length === 0 && !gradeQuestion.isPending ? (
                <View style={styles.emptyCard}>
                  <HexIcon size={52} colors={[PRIMARY.solid, PRIMARY.ink]}>
                    <Icon.sparkles size={22} color="#fff" />
                  </HexIcon>
                  <Text style={styles.emptyTitle}>
                    Read it through, then <Text style={styles.emptyTitleItalic}>ask</Text>.
                  </Text>
                  <Text style={styles.emptyBody}>
                    Ask up to {target} question{target !== 1 ? 's' : ''}. Strong ones compare ideas
                    or stress-test a defense.
                  </Text>
                  <View style={styles.emptyChipsRow}>
                    {HINT_STARTERS.map(({ word, starter }) => (
                      <Touchable
                        key={word}
                        accessibilityLabel={`Start a ${word} question`}
                        onPress={() => {
                          if (gradeQuestion.isPending || closed) return;
                          // Seed an empty box; otherwise append so a half-typed draft isn't lost.
                          // Set directly (not via onDraftChange) — the paste guard would read a
                          // 30-char insert as a paste.
                          setDraft((d) => (d.trim() ? `${d.trimEnd()} ${starter}` : starter));
                          setQuestionError(null);
                          inputRef.current?.focus();
                        }}
                      >
                        <Chip bg={PRIMARY.soft} color={PRIMARY.ink}>
                          + {word}
                        </Chip>
                      </Touchable>
                    ))}
                  </View>
                </View>
              ) : null}
              {asked.map((q, i) => (
                <QCard
                  key={q.id}
                  q={q}
                  n={i + 1}
                  coaching={false}
                  open={openId === q.id}
                  onToggle={() => setOpenId((o) => (o === q.id ? null : q.id))}
                />
              ))}
              {gradeQuestion.isPending ? <GradingCard text={pendingText} /> : null}
            </View>
          </ScrollView>
        )}

        {tab === 'questions' ? (
          <Reanimated.View style={[styles.composer, composerPadStyle]}>
            {closed ? (
              <View style={styles.closedBanner}>
                <Icon.flag size={14} color={ST.danger} />
                <Text style={styles.closedBannerText}>{questionError}</Text>
              </View>
            ) : reachedTarget ? (
              <Touchable onPress={confirmEnd} style={styles.submitBtn}>
                <Icon.check size={15} color="#fff" />
                <Text style={styles.submitBtnText}>Submit assessment</Text>
              </Touchable>
            ) : (
              <>
                <View style={styles.composerRow}>
                  <TextInput
                    ref={inputRef}
                    value={draft}
                    onChangeText={onDraftChange}
                    editable={!gradeQuestion.isPending}
                    multiline
                    numberOfLines={2}
                    // Proctoring: hide the long-press select/copy/paste menu so the passage (or
                    // anything from another app) can't be pasted in as a "question", and the
                    // student's own draft can't be copied out. onDraftChange guards the keyboard
                    // clipboard-strip / hardware-paste paths the menu doesn't cover.
                    contextMenuHidden={proctoring.disableCopyPaste}
                    placeholder={
                      gradeQuestion.isPending
                        ? 'Grading your question…'
                        : asked.length === 0
                          ? 'Ask your first question…'
                          : 'Ask your next question…'
                    }
                    placeholderTextColor={T.mutedSoft}
                    style={[
                      styles.composerInput,
                      gradeQuestion.isPending && styles.composerInputGrading,
                    ]}
                  />
                  <Touchable
                    accessibilityLabel="Ask"
                    onPress={submitQuestion}
                    disabled={gradeQuestion.isPending || !draft.trim()}
                    style={[
                      styles.composerSend,
                      gradeQuestion.isPending && { backgroundColor: T.line },
                      !gradeQuestion.isPending && !draft.trim() && styles.composerSendDisabled,
                    ]}
                  >
                    {gradeQuestion.isPending ? (
                      <Spinner size={16} color="#fff" />
                    ) : (
                      <Icon.arrowUp size={18} color="#fff" />
                    )}
                  </Touchable>
                </View>
                {questionError ? (
                  <Text style={styles.composerError}>{questionError}</Text>
                ) : (
                  <Text style={styles.composerHint}>
                    {asked.length === 0
                      ? 'SCORING STARTS ON Q1'
                      : `BEST ${Math.max(...asked.map((q) => q.score)).toFixed(2)} · ${target - asked.length} LEFT`}
                  </Text>
                )}
              </>
            )}
          </Reanimated.View>
        ) : null}
        {/* LOCKDOWN LOST — blocking, no dismiss. The student must restore the lockdown; this
            clears itself via onLockdownRestored once the guard sees it back in force. A plain
            absolute-fill overlay, never a native Modal (CLAUDE.md) — so the global loader shown
            while submitting still covers it. */}
        {lockdownLost ? (
          <View style={styles.lockOverlay}>
            <View style={styles.lockCard}>
              <View style={styles.lockIcon}>
                <Icon.shield size={22} color={ST.danger} />
              </View>
              <Text style={styles.lockTitle}>Assessment lock removed</Text>
              <Text style={styles.lockBody}>
                {lockdownLost === 'GUIDED_ACCESS_OFF'
                  ? 'Guided Access was turned off. Triple-click the side button and tap Start to turn it back on — your assessment stays blocked until then.'
                  : 'Screen pinning permission was removed, so this assessment can no longer be locked. Enable it to continue — your assessment stays blocked until then.'}
              </Text>
              {/* Your timer keeps running behind this — say so, don't let them think it paused. */}
              <Text style={styles.lockNote}>The countdown keeps running.</Text>
              {/* ⚠️ PLATFORM: iOS-only — show HOW to restart Guided Access. */}
              {Platform.OS === 'ios' && lockdownLost === 'GUIDED_ACCESS_OFF' ? (
                <View style={styles.lockGuide}>
                  <GuidedAccessGuide variant="start" />
                </View>
              ) : null}
              {Platform.OS === 'android' && lockdownLost === 'DEVICE_ADMIN_OFF' ? (
                <Touchable
                  accessibilityLabel="Enable screen pinning"
                  onPress={() => requestExamAdmin()}
                  style={styles.lockBtn}
                >
                  <Text style={styles.lockBtnText}>Enable</Text>
                </Touchable>
              ) : null}
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
      {/* Live violation alerts — the library's own banner, same as the objective exam. This is
          what tells the student a detection was recorded (there's no faculty-side proctor log
          endpoint for curiosity yet — see the Proctoring block above). */}
      {/* The library pins its banner at `top: 0`, which on this full-bleed screen put the
          tab-switch warning under the status bar / notch (QA). Offset it below the safe area here
          instead of patching the vendored library. `box-none` keeps the wrapper itself from
          swallowing touches; `overflow: hidden` clips the banner's slide-out so it never
          animates up over the status bar. */}
      <View pointerEvents="box-none" style={[styles.violationSlot, { top: insets.top }]}>
        <ViolationBanner />
      </View>
    </ExamSessionGuard>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  flex1: { flex: 1 },
  violationSlot: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 160, // tallest banner (header + 2-line description + critical footer) fits
    overflow: 'hidden',
    zIndex: 9999,
  },
  // ── lockdown-lost blocking overlay ──
  lockOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 80, // above the composer + reading pane — nothing is interactive while blocked
    backgroundColor: 'rgba(18,16,14,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  lockCard: {
    width: '100%',
    backgroundColor: T.surface,
    borderRadius: 18,
    paddingVertical: 24,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  lockIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: ST.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  lockTitle: { fontFamily: FONTS.serif, fontSize: 21, color: T.ink },
  lockBody: { fontSize: 13, color: T.muted, lineHeight: 19, textAlign: 'center', marginTop: 8 },
  lockGuide: { alignSelf: 'stretch', marginTop: 14 },
  lockNote: {
    fontFamily: FONTS.mono,
    fontSize: 10.5,
    color: T.mutedSoft,
    letterSpacing: 0.4,
    marginTop: 12,
    textTransform: 'uppercase',
  },
  lockBtn: {
    alignSelf: 'stretch',
    height: 44,
    marginTop: 16,
    borderRadius: 9,
    backgroundColor: PRIMARY.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: '#fff' },
  topBar: {
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  topBarRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  topTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  topSub: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  clockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: 999,
    backgroundColor: T.surfaceAlt,
  },
  clockText: { fontFamily: FONTS.monoBold, fontSize: 14, color: T.ink },
  endBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 34,
    paddingHorizontal: 13,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
  },
  endBtnText: { fontFamily: FONTS.sansBold, fontSize: 12.5, color: T.ink },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 10 },
  progressLabel: { fontSize: 11, fontFamily: FONTS.monoBold, color: T.muted },
  tabsRow: { flexDirection: 'row', gap: 3, paddingHorizontal: 16, paddingTop: 8 },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabBtnActive: { borderBottomColor: PRIMARY.solid },
  tabLabel: { fontSize: 13, color: T.muted, fontFamily: FONTS.sansMedium },
  tabLabelActive: { color: T.ink, fontFamily: FONTS.sansBold },
  tabsDivider: { height: 1, backgroundColor: T.line },
  body: { padding: 16, paddingBottom: 24 },
  readingPane: { flex: 1 },
  readingFooter: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  readingCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 46,
    borderRadius: 9,
    backgroundColor: PRIMARY.solid,
  },
  readingCtaText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: '#fff' },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 18,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
  },
  emptyTitle: {
    fontFamily: FONTS.serif,
    fontSize: 18,
    color: T.ink,
    marginTop: 13,
    letterSpacing: -0.2,
  },
  emptyTitleItalic: { fontFamily: FONTS.serifItalic, letterSpacing: 0.3 },
  emptyBody: { fontSize: 13, color: T.muted, lineHeight: 20, marginTop: 7, textAlign: 'center' },
  emptyChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 14,
  },
  composer: {
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
    paddingHorizontal: 14,
    paddingTop: 10,
  },
  composerRow: { flexDirection: 'row', gap: 9, alignItems: 'flex-end' },
  composerInput: {
    flex: 1,
    minHeight: 46,
    maxHeight: 110,
    borderWidth: 1.5,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: T.ink,
    backgroundColor: T.bg,
  },
  // While grading, the composer shows the just-submitted (locked) question —
  // tint it so it visibly reads as "sent, awaiting score" rather than editable.
  composerInputGrading: { backgroundColor: PRIMARY.soft, borderColor: `${PRIMARY.solid}40` },
  composerSend: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: PRIMARY.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerSendDisabled: { opacity: 0.45 },
  composerHint: {
    fontSize: 11,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    letterSpacing: 0.3,
    marginTop: 9,
  },
  composerError: {
    fontSize: 11.5,
    fontFamily: FONTS.sansMedium,
    color: ST.danger,
    marginTop: 9,
  },
  closedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    height: 48,
    paddingHorizontal: 13,
    borderRadius: 12,
    backgroundColor: ST.dangerSoft,
  },
  closedBannerText: { flex: 1, fontSize: 12.5, fontFamily: FONTS.sansMedium, color: ST.danger },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 48,
    borderRadius: 12,
    backgroundColor: PRIMARY.solid,
  },
  submitBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 15, color: '#fff' },
});
