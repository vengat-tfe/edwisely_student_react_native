// Adaptive (IRT) exam runner — wired to the real adaptive Lambda via useAdaptiveRunner.
// The engine serves ONE question at a time (forward-only, no going back); the backend
// grades, so the client never shows correctness. Timer, options (SCQ) and the end sheet
// keep the prototype look; difficulty is not exposed per-question (the fallback badge and
// topic replace the mock difficulty pill).
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  BackHandler,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ExamSessionGuard,
  requestExamAdmin,
  type LockdownLostReason,
  type Violation,
  type ViolationType,
} from 'react-native-exam-guard';

import { datadog } from '@core/datadog';
import {
  EmptyState,
  ErrorState,
  ExamCallOverlay,
  GuidedAccessExamMarker,
  GuidedAccessGuide,
  Loader,
  Touchable,
  type ExamCallPhase,
} from '@core/components';
import { useExamPermissionWatch, useKeepScreenAwake, type ExamPermission } from '@core/hooks';
import { useRealtimeSubscription } from '@core/realtime';
import { ensureOnline, hideLoader, logger, showLoader, showToast } from '@core/utils';
import { selectAuthProfile } from '@modules/auth';
import { useAppSelector } from '@store/hooks';

import { PrimaryButton } from '../components';
import { Icon } from '../Icons';
import { ImageViewer, isRichContent, RichText } from '../RichContent';
import { useAdaptiveRunner, type AdaptiveSubmitReasonKey } from '../hooks/useAdaptiveRunner';
import {
  appendAdpProctorLog,
  isPolledViolation,
  labelForViolation,
  safeViolationMeta,
} from '../proctorLog';
import {
  objectiveApi,
  PROCTOR_AUTO_SUBMIT,
  PROCTOR_DETAIL,
  PROCTOR_MONITORING_STARTED,
  VIOLATION_PROCTOR,
  type ObjProctorReport,
} from '../services/objectiveApi';
import type { AssessmentsStackParamList } from '../types';
import { clockOf, FONTS, inkOn, ST, T, TEAL } from '../theme';

const ADAPTIVE_FEATURE_ID = 32;
// Throttle repeat reports of the SAME event_code so a chatty detector can't flood the API
// (mirrors the objective screen).
const PROCTOR_THROTTLE_MS = 10_000;
// The "student left the exam" family — all mean the same, deduped into one tab-away.
const AWAY_VIOLATIONS: ReadonlySet<ViolationType> = new Set<ViolationType>([
  'APP_BACKGROUNDED',
  'HOME_BUTTON_PRESSED',
  'RECENT_APPS_PRESSED',
  'SPLIT_SCREEN_DETECTED',
]);
/** Seconds from now until a "YYYY-MM-DD HH:mm:ss" (local) deadline; Infinity when absent. */
const secondsUntil = (doe?: string | null): number => {
  const ms = doe ? new Date(doe.replace(' ', 'T')).getTime() : NaN;
  return Number.isFinite(ms) ? Math.max(0, Math.floor((ms - Date.now()) / 1000)) : Infinity;
};

export const AdaptiveExamScreen = (): JSX.Element => {
  const navigation = useNavigation<NativeStackNavigationProp<AssessmentsStackParamList>>();
  const { params } = useRoute<RouteProp<AssessmentsStackParamList, 'AdaptiveExam'>>();
  const insets = useSafeAreaInsets();
  const tone = TEAL;

  // Screen stays ON for the whole exam — the display must never dim/lock mid-question.
  // Released on unmount (submit / exit) → normal auto-lock returns.
  useKeepScreenAwake(true, 'adaptive-exam');

  const testId = params?.testId ?? 0;
  const runner = useAdaptiveRunner(testId);
  const runnerRef = useRef(runner);
  runnerRef.current = runner;
  const meta = runner.init.data;
  const current = runner.current;
  // getTest can return 200 "No questions available yet" with an empty questions[] (the bank isn't
  // populated yet). Show that instead of an endless "Preparing" loader, and hold the countdown.
  const noQuestions = !!meta && meta.questions.length === 0;
  const noQuestionsRef = useRef(noQuestions);
  noQuestionsRef.current = noQuestions;

  const [secs, setSecs] = useState<number | null>(null);
  // 'end' = End-test confirm · 'done' = "Questions completed" (engine/fallback bank exhausted).
  const [sheet, setSheet] = useState<'end' | 'done' | null>(null);
  const [viewer, setViewer] = useState<string | null>(null); // full-screen image (question/option)
  const finishingRef = useRef(false);
  // `finishingRef` doubles as the guard's isExamEnding (skip re-pinning while submitting/navigating).
  const isExamEnding = useCallback(() => finishingRef.current, []);

  // ── proctoring / realtime state (mirrors objective) ──────────────────────────
  const studentId = useAppSelector(selectAuthProfile)?.user_id;
  const proctoring = meta?.proctoring;
  const monitoredRef = useRef(true);
  monitoredRef.current = proctoring?.tabMonitored ?? true;
  // Faculty PAUSED over realtime → freeze the countdown + block the UI until exam.resumed.
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;
  // Live while running — gates the realtime subs (released the moment we start submitting).
  const [live, setLive] = useState(true);
  const [lockdownLost, setLockdownLost] = useState<LockdownLostReason | null>(null);
  // Phone call: 'ringing' = dismissible popup (no penalty; usually auto-declined); 'answered' =
  // blocking popup + proctoring (counts toward the tab-switch threshold → auto-submit).
  const [callPhase, setCallPhase] = useState<ExamCallPhase | null>(null);
  const [ringDismissed, setRingDismissed] = useState(false);
  const callAnsweredRef = useRef(false);
  // The test's end-time deadline (`doe`) — every countdown value is capped against it.
  const doeRef = useRef<string | null>(meta?.doe ?? null);
  doeRef.current = meta?.doe ?? doeRef.current;
  const capToDoe = useCallback(
    (s: number): number => Math.max(0, Math.min(s, secondsUntil(doeRef.current))),
    [],
  );
  // Tab-away counting (per screen-mount) + the kiosk-prompt grace (Android).
  const awayRef = useRef(false);
  const tabCountRef = useRef(0);
  const tabArmedRef = useRef(Platform.OS !== 'android');
  const graceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const disarmTabGrace = useCallback((ms: number): void => {
    if (Platform.OS !== 'android') return;
    tabArmedRef.current = false;
    if (graceTimerRef.current) clearTimeout(graceTimerRef.current);
    graceTimerRef.current = setTimeout(() => {
      tabArmedRef.current = true;
    }, ms);
  }, []);

  // Seed the countdown once the meta loads (capped at the test's end-time `doe`).
  useEffect(() => {
    if (secs == null && meta) setSecs(capToDoe(meta.durationSec));
  }, [meta, secs, capToDoe]);

  // ── Per-event proctoring report → recordProctorAction (adaptive_test:1) ─────────
  // Reuses the objective endpoint + VIOLATION_PROCTOR map + this test's proctoring_events catalog
  // (meta.proctorEventIds). Reassigned every render so the stable onViolation / tab / call handlers
  // below always see the latest meta + paused/finishing state. Suspended while faculty-paused, and
  // once the test is finishing. An event_code not in the catalog is skipped (an unknown id 400s).
  // `detail` (→ `extra_details`) is the canonical token saying WHICH detection/reason this was:
  // rep.detail by default (the ViolationType name), overridden for the auto-submit REASON.
  const reportRef = useRef<(rep: ObjProctorReport, detail?: string) => void>(() => {});
  const lastReportRef = useRef<Map<string, number>>(new Map());
  reportRef.current = (rep, detail) => {
    if (finishingRef.current || pausedRef.current) return;
    const eventId = meta?.proctorEventIds[rep.eventCode];
    if (eventId == null) {
      // Was a silent return — a catalog missing a code drops those events with no trace at all.
      logger.warn(
        `[SEB][adaptive] no proctor_event_id for "${rep.eventCode}" — event NOT reported ` +
          `(action=${rep.action} detail=${detail ?? rep.detail ?? '-'} test=${testId})`,
      );
      return;
    }
    const now = Date.now();
    const last = lastReportRef.current.get(rep.eventCode) ?? 0;
    if (now - last < PROCTOR_THROTTLE_MS) return;
    lastReportRef.current.set(rep.eventCode, now);
    void objectiveApi
      .recordProctorAction(testId, rep.action, eventId, true, detail ?? rep.detail)
      .catch((e: unknown) => {
        logger.warn(
          `[SEB][adaptive] recordProctorAction failed: action=${rep.action} id=${eventId} ` +
            `detail=${detail ?? rep.detail ?? '-'} test=${testId} — ${e instanceof Error ? e.message : String(e)}`,
        );
      });
  };

  // Final submit (stable — reads the latest selection via ref) → receipt.
  const submitFinal = useCallback(
    async (trigger: AdaptiveSubmitReasonKey): Promise<void> => {
      if (finishingRef.current) return;
      // Record the POLICY auto-submit before teardown (reportRef skips once finishing is set),
      // with WHICH policy fired in extra_details — the two share one `autoSubmitTriggered` code.
      if (trigger === 'timeout' || trigger === 'tabSwitch')
        reportRef.current(
          PROCTOR_AUTO_SUBMIT,
          trigger === 'timeout' ? PROCTOR_DETAIL.timerExpired : PROCTOR_DETAIL.tabSwitchLimit,
        );
      finishingRef.current = true;
      setLive(false); // release the realtime channels — the test is finishing
      // Blocking loader for the FINAL submit — the student must wait on this one call (unlike the
      // per-question advance, which shows a button spinner). Held until the receipt replaces us.
      showLoader('Submitting…');
      try {
        const res = await runner.finalSubmit(trigger);
        navigation.replace('AssessmentsSubmitted', {
          kind: 'adp',
          answered: res.submittedCount || runner.total,
          origin: params?.origin,
          testId,
          // Only the faculty realtime triggers surface the banner ('faculty' = ended for everyone,
          // 'removed' = just this student); manual/timeout/tab-switch leave it unset.
          endedByFaculty:
            trigger === 'faculty' ? 'ended' : trigger === 'removed' ? 'removed' : undefined,
        });
      } finally {
        hideLoader();
      }
    },
    [runner, navigation, params?.origin, testId],
  );
  const submitRef = useRef(submitFinal);
  submitRef.current = submitFinal;

  // ── Tab-away → recordProctorAction (tab_switch) + local threshold (allow N, auto-submit on N+1) ──
  const tabRef = useRef<(v: ViolationType) => void>(() => {});
  tabRef.current = (type) => {
    if (finishingRef.current || awayRef.current) return;
    if (!tabArmedRef.current) {
      logger.info(`[SEB][adaptive] away ignored — kiosk pin-prompt grace [${type}]`);
      return;
    }
    awayRef.current = true;
    reportRef.current(VIOLATION_PROCTOR[type]); // per-event report (tab_switch), once per away-period
    const threshold = proctoring?.tabSwitchThreshold ?? 0;
    tabCountRef.current += 1;
    appendAdpProctorLog(testId, `Left the app #${tabCountRef.current}`); // Submitted-screen log
    logger.info(
      `[SEB][adaptive] tab-away #${tabCountRef.current}` +
        (threshold > 0 ? ` / ${threshold}` : ' (unlimited)') +
        ` [${type}]`,
    );
    // The count that decides the auto-submit exists nowhere else (the API returns no counts).
    datadog.rum.addAction('proctor_tab_away', {
      type,
      count: tabCountRef.current,
      threshold,
      test_id: testId,
      flow: 'adaptive',
    });
    if (threshold > 0 && tabCountRef.current > threshold) {
      logger.info('[SEB][adaptive] tab-switch limit exceeded → auto-submit');
      void submitRef.current('tabSwitch');
    }
  };

  // Violations from the exam-guard SDK. AWAY → tab counting + report; everything else → local
  // Submitted-screen log + recordProctorAction (adaptive_test:1), mapped via VIOLATION_PROCTOR.
  const onViolation = useCallback(
    (v: Violation) => {
      // FULL-FIDELITY record — unthrottled, undeduped, with the SDK's own description/metadata.
      // The proctor API keeps one event per code per throttle window and the on-device log is
      // wiped on the Submitted screen, so this is the only complete, durable trace.
      datadog.rum.addAction('proctor_violation', {
        type: v.type,
        severity: v.severity,
        description: v.description,
        metadata: safeViolationMeta(v.metadata),
        test_id: testId,
        monitored: monitoredRef.current,
        flow: 'adaptive',
      });
      if (!monitoredRef.current) return; // open book → detect nothing (kiosk still off; see config)
      // Phone calls are handled via onCallStateChange (ring vs answered) — skip the generic
      // PHONE_CALL_DETECTED violation to avoid double logging.
      if (v.type === 'PHONE_CALL_DETECTED') return;
      if (AWAY_VIOLATIONS.has(v.type)) tabRef.current(v.type);
      else {
        // Poll-driven detections collapse into one counted row; discrete events never do.
        appendAdpProctorLog(testId, labelForViolation(v.type), isPolledViolation(v.type));
        reportRef.current(VIOLATION_PROCTOR[v.type]); // backend per-event report
      }
    },
    [testId],
  );

  // Lockdown lost mid-exam — UNPINNED self-heals (re-pin); the others block until the student acts.
  const onLockdownLost = useCallback(
    (reason: LockdownLostReason) => {
      logger.info(`[SEB][adaptive] lockdown lost: ${reason}`);
      if (reason !== 'UNPINNED') {
        setLockdownLost(reason);
        appendAdpProctorLog(
          testId,
          reason === 'DEVICE_ADMIN_OFF'
            ? 'Device Admin revoked'
            : reason === 'GUIDED_ACCESS_OFF'
              ? 'Guided Access ended'
              : 'Exam lockdown lost',
        );
      }
    },
    [testId],
  );
  const onLockdownRestored = useCallback(() => setLockdownLost(null), []);
  // Answered-call penalty — fresh closure each render (current threshold), like tabRef.
  const onCallAnsweredRef = useRef<() => void>(() => {});
  onCallAnsweredRef.current = () => {
    if (callAnsweredRef.current || finishingRef.current) return;
    callAnsweredRef.current = true;
    reportRef.current(VIOLATION_PROCTOR.PHONE_CALL_DETECTED); // report the answered call
    tabCountRef.current += 1;
    appendAdpProctorLog(testId, `Phone call answered #${tabCountRef.current}`);
    const threshold = proctoring?.tabSwitchThreshold ?? 0;
    logger.info(
      `[SEB][adaptive] phone call answered #${tabCountRef.current}` +
        (threshold > 0 ? ` / ${threshold}` : ' (unlimited)'),
    );
    if (threshold > 0 && tabCountRef.current > threshold) {
      logger.info('[SEB][adaptive] tab-switch limit exceeded (call answered) → auto-submit');
      void submitRef.current('tabSwitch');
    }
  };
  const onCallStateChange = useCallback((s: 'RINGING' | 'OFFHOOK' | 'IDLE') => {
    // Faculty-PAUSED → proctoring suspended: no call popup/penalty.
    if (pausedRef.current) {
      setCallPhase(null);
      return;
    }
    if (s === 'IDLE') {
      setCallPhase(null);
      setRingDismissed(false);
      callAnsweredRef.current = false;
      return;
    }
    if (s === 'RINGING') {
      setCallPhase('ringing'); // dismissible, no penalty
      return;
    }
    setCallPhase('answered'); // OFFHOOK = answered
    onCallAnsweredRef.current();
  }, []);
  const onPermLost = useCallback(
    (perm: ExamPermission) => {
      appendAdpProctorLog(
        testId,
        perm === 'DND' ? 'Do Not Disturb access revoked' : 'Phone permission revoked',
      );
      logger.info(`[SEB][adaptive] permission revoked mid-exam: ${perm}`);
    },
    [testId],
  );
  const permWatch = useExamPermissionWatch(true, onPermLost);

  // Faculty ended / removed us over realtime → best-effort final submit → receipt.
  const facultyEndRef = useRef(false);
  const forceFacultyEnd = useCallback((note: string, trigger: AdaptiveSubmitReasonKey): void => {
    if (facultyEndRef.current || finishingRef.current) return;
    facultyEndRef.current = true;
    setPaused(false);
    showToast(note);
    void submitRef.current(trigger);
  }, []);

  // ⚠️ PLATFORM: Android-only — hardware/gesture back. Never leave the test silently: close an
  // open image / sheet first, otherwise open the End-test confirm (mirrors ObjectiveExamScreen).
  // iOS has no hardware back, and swipe-back is disabled on this stack (routes.tsx).
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (finishingRef.current) return false; // already submitting/leaving → let it proceed
      if (viewer) setViewer(null);
      else if (sheet) setSheet(null);
      else setSheet('end');
      return true;
    });
    return () => sub.remove();
  }, [sheet, viewer]);

  // Left mid-test WITHOUT a submit (handoff Flow 13) — the screen is being removed by any other
  // navigation (a push-notification jump, a stack reset…). Silent auto-submit as an interruption
  // (type 2). Uses `beforeRemove`, not an unmount cleanup, so a dev Fast Refresh never submits.
  // Skipped once finishing (our own replace → Submitted) and before the first question showed.
  const startedRef = useRef(false);
  if (current) startedRef.current = true;
  useEffect(
    () =>
      navigation.addListener('beforeRemove', () => {
        if (finishingRef.current || !startedRef.current) return;
        finishingRef.current = true;
        void runnerRef.current.finalSubmit('interruption');
      }),
    [navigation],
  );

  // "Questions completed" — open once each time the engine (or the fallback bank) runs dry at the
  // frontier. Review → back to Q1 (Prev/Next as usual); Submit → manual final submission.
  const noMorePrevRef = useRef(false);
  useEffect(() => {
    if (runner.noMore && !noMorePrevRef.current && !finishingRef.current) setSheet('done');
    noMorePrevRef.current = runner.noMore;
  }, [runner.noMore]);

  // Whole-test countdown; frozen while faculty-paused; auto-submit (timeout) at 0.
  useEffect(() => {
    if (secs == null || paused || noQuestions) return undefined;
    if (secs <= 0) {
      void submitFinal('timeout');
      return undefined;
    }
    const t = setTimeout(() => setSecs((s) => (s == null ? s : s - 1)), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- per-tick effect
  }, [secs, paused, noQuestions]);

  // Background-time correction + kiosk-prompt grace (mirrors objective). The countdown is a JS
  // setTimeout the OS suspends in the background; on return, subtract the elapsed wall-seconds (via
  // capToDoe) so the student gains no time, and auto-submit if it ran out. Also disarm the tab-switch
  // grace on entry + each return so the kiosk "Screen pinning" prompt isn't counted as a tab-switch.
  // (The tab-away itself is now driven by the exam-guard's APP_BACKGROUNDED → onViolation → tabRef.)
  useEffect(() => {
    disarmTabGrace(3000); // initial kiosk-engage prompt
    let bgAt: number | null = null;
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') {
        if (bgAt == null) bgAt = Date.now();
        return;
      }
      awayRef.current = false;
      disarmTabGrace(2500); // the return re-pin prompt
      const away = bgAt != null ? Math.floor((Date.now() - bgAt) / 1000) : 0;
      bgAt = null;
      if (away <= 0 || finishingRef.current || pausedRef.current || noQuestionsRef.current) return;
      setSecs((cur) => {
        if (cur == null) return cur;
        const next = capToDoe(Math.max(0, cur - away));
        if (next <= 0 && !finishingRef.current) void submitRef.current('timeout');
        return next;
      });
    });
    return () => {
      sub.remove();
      if (graceTimerRef.current) clearTimeout(graceTimerRef.current);
    };
  }, [capToDoe, disarmTabGrace]);

  // Monitoring started — one report per session, once the catalog + timer are ready (the guard is
  // engaged by <ExamSessionGuard> as soon as the exam UI mounts). Mirrors the objective screen.
  const monitorRef = useRef(false);
  useEffect(() => {
    if (monitorRef.current || !meta || secs == null || !(proctoring?.tabMonitored ?? true)) return;
    monitorRef.current = true;
    reportRef.current(PROCTOR_MONITORING_STARTED);
  }, [meta, secs, proctoring]);

  // ── Realtime: live faculty control (REALTIME.md) — activity (broadcast) + student channels. ──
  useRealtimeSubscription<{
    extra_seconds?: number;
    new_doe?: string | null;
    student_ids?: number[];
  }>(
    { featureId: ADAPTIVE_FEATURE_ID, scope: 'activity', activityId: testId },
    {
      onEvent: (e) => {
        switch (e.type) {
          case 'exam.duration_extended': {
            const extra = Number(e.payload?.extra_seconds);
            if (!Number.isFinite(extra) || extra <= 0) return;
            setSecs((s) => capToDoe((s ?? 0) + extra));
            showToast(`Your faculty extended the test by ${Math.round(extra / 60)} min.`);
            break;
          }
          case 'exam.paused':
            setPaused(true);
            break;
          case 'exam.end_time_extended': {
            if (!e.payload?.new_doe) return;
            doeRef.current = e.payload.new_doe;
            setSecs((s) => (s == null ? s : capToDoe(s)));
            break;
          }
          case 'exam.resumed': {
            if (e.payload?.new_doe) doeRef.current = e.payload.new_doe;
            setSecs((s) => (s == null ? s : capToDoe(s)));
            setPaused(false);
            break;
          }
          case 'exam.ended':
          case 'exam.force_submit':
            forceFacultyEnd('Your faculty ended this test. Submitting your answers…', 'faculty');
            break;
          case 'exam.student_removed': {
            const ids = e.payload?.student_ids;
            const mine = !ids || ids.length === 0 || (studentId != null && ids.includes(studentId));
            if (mine) forceFacultyEnd('Your faculty removed you from this test.', 'removed');
            break;
          }
          default:
            break;
        }
      },
      onGap: () => logger.info('SOCKET: gap on the adaptive exam channel — no REST reconcile'),
    },
    live,
  );
  useRealtimeSubscription<{ remaining_seconds?: number }>(
    { featureId: ADAPTIVE_FEATURE_ID, scope: 'student', activityId: testId },
    {
      onEvent: (e) => {
        if (e.type === 'exam.time_updated') {
          const rem = Number(e.payload?.remaining_seconds);
          if (!Number.isFinite(rem) || rem < 0) return;
          setSecs(capToDoe(rem));
          showToast('Your faculty updated your remaining time.');
        } else if (e.type === 'exam.student_removed') {
          forceFacultyEnd('Your faculty removed you from this test.', 'removed');
        }
      },
      onGap: () => undefined,
    },
    live,
  );

  const onPrev = (): void => {
    if (runner.advancing || runner.submitting) return;
    runner.goPrev();
  };
  const onNext = (): void => {
    if (runner.advancing || runner.submitting) return;
    // Next POSTs at the frontier (submit → fetch next) AND when re-submitting a changed earlier
    // answer; a plain cached forward-move between served questions is offline-safe. Guard online only
    // when it will actually hit the network with NO safety net. A frontier Next WITH a fallback
    // available is allowed through even offline: the submit fails (silently, silentOffline) and the
    // runner serves a local bank question — matching the webapp (web has no online guard at all).
    // With no fallback left we still block + alert, so an offline student never ends the test early.
    const guardFrontier = runner.atFrontier && !runner.hasFallback;
    if ((guardFrontier || runner.currentDirty) && !ensureOnline()) return;
    void runner.goNext();
  };

  // ── loading / error / guards ──
  if (!testId) {
    return (
      <View style={styles.center}>
        <Text style={styles.errText}>This adaptive test couldn&apos;t be opened.</Text>
      </View>
    );
  }
  if (runner.init.isLoading || secs == null) {
    return (
      <View style={styles.screen}>
        <Loader
          label="Loading your test…"
          color={tone.solid}
          labelStyle={{ fontFamily: FONTS.serif }}
        />
      </View>
    );
  }
  if (runner.init.isError || !meta) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top + 40 }]}>
        <ErrorState error={runner.init.error} onRetry={() => void runner.init.refetch()} />
      </View>
    );
  }
  if (noQuestions) {
    if (runner.init.isFetching) {
      return (
        <View style={styles.screen}>
          <Loader label="Checking for questions…" color={tone.solid} />
        </View>
      );
    }
    return (
      <View style={[styles.screen, { paddingTop: insets.top + 40 }]}>
        <EmptyState
          title="No questions available yet"
          body={
            meta.message || 'Questions for this test are still being prepared. Try again shortly.'
          }
          actionLabel="Retry"
          onAction={() => void runner.init.refetch()}
        />
        <Touchable
          accessibilityLabel="Go back"
          onPress={() => navigation.goBack()}
          style={styles.emptyBack}
        >
          <Text style={styles.errText}>Go back</Text>
        </Touchable>
      </View>
    );
  }
  if (!current) {
    return (
      <View style={styles.screen}>
        <Loader label="Preparing your question…" color={tone.solid} />
      </View>
    );
  }

  const lowTime = secs <= 30;
  const busy = runner.advancing || runner.submitting;

  return (
    <ExamSessionGuard
      examId={String(testId)}
      candidateId={String(testId)}
      config={{
        onViolation,
        onLockdownLost,
        onLockdownRestored,
        onCallStateChange,
        isExamEnding,
        // OPEN BOOK → no kiosk/screen-pinning (screenshot-block still applies).
        disableKiosk: !(proctoring?.tabMonitored ?? true),
        // Unmonitored (open-book / relaxed) → start NO detection monitors (no AI-app/network/
        // accessibility/voice/call-DND/Bluetooth-system/process/integrity/clipboard watching and
        // none of their native permission prompts). Same "relaxed" signal as the kiosk; screenshot-
        // block still applies.
        disableMonitoring: !(proctoring?.tabMonitored ?? true),
      }}
    >
      <GuidedAccessExamMarker />
      <View style={styles.screen}>
        {/* top bar */}
        <View style={[styles.topBar, { paddingTop: insets.top + 12 }]}>
          <View style={styles.topRow}>
            <Touchable
              accessibilityLabel="End"
              onPress={() => setSheet('end')}
              style={styles.iconBtn}
            >
              <Icon.chevronLeft size={16} color={T.muted} />
            </Touchable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.topTitle} numberOfLines={1}>
                {meta.name}
              </Text>
              <Text style={styles.topSub}>
                Question {runner.position} of {runner.total}
              </Text>
            </View>
            <View style={[styles.timer, lowTime ? { backgroundColor: ST.dangerSoft } : null]}>
              <Icon.clock size={12} color={lowTime ? ST.danger : T.muted} />
              <Text style={[styles.timerText, { color: lowTime ? ST.danger : T.ink }]}>
                {clockOf(secs)}
              </Text>
            </View>
          </View>
        </View>

        {/* question */}
        <ScrollView contentContainerStyle={styles.qBody} showsVerticalScrollIndicator={false}>
          <View style={styles.qHead}>
            <View style={[styles.qNum, { backgroundColor: tone.soft }]}>
              <Text style={[styles.qNumText, { color: tone.ink }]}>{runner.position}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.qHeadTitle}>Question {runner.position}</Text>
              {current.topicCode ? (
                <Text style={styles.qHeadTopic}>{current.topicCode}</Text>
              ) : null}
            </View>
            {current.isAiPicker ? (
              <View style={styles.fallbackBadge}>
                <Text style={styles.fallbackText}>Fallback</Text>
              </View>
            ) : null}
          </View>

          {isRichContent(current.name) ? (
            <View style={{ marginBottom: 18 }}>
              <RichText value={current.name} fontSize={16} />
            </View>
          ) : (
            <Text style={styles.qText}>{current.name}</Text>
          )}
          {/* question image (below the question) — tap to view full-screen */}
          {current.questionImg ? (
            <Touchable
              accessibilityLabel="View question image"
              onPress={() => setViewer(current.questionImg ?? null)}
              style={styles.qImageWrap}
            >
              <Image
                source={{ uri: current.questionImg }}
                style={styles.qImage}
                resizeMode="contain"
              />
            </Touchable>
          ) : null}
          {current.fieldType === 2 ? (
            <Text style={styles.msqHint}>Select all that apply</Text>
          ) : null}

          {current.fieldType === 3 ? (
            <View>
              <Text style={styles.numLabel}>YOUR ANSWER</Text>
              <TextInput
                value={runner.numericText}
                onChangeText={runner.setNumeric}
                placeholder="Type the numeric answer"
                placeholderTextColor={T.mutedSoft}
                // ⚠️ PLATFORM: iOS `numeric` pad has no minus / decimal — use numbers-and-punctuation
                // there; Android `numeric` already offers both (mirrors practice-tests ExamPhase).
                keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric'}
                maxLength={7}
                style={[styles.numInput, { borderColor: runner.numericText ? tone.solid : T.line }]}
              />
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {current.options.map((opt, k) => {
                const on = runner.selected.includes(opt.id);
                return (
                  <Touchable
                    key={opt.id}
                    accessibilityLabel={opt.name}
                    onPress={() => runner.select(opt.id)}
                    style={[
                      styles.opt,
                      {
                        borderColor: on ? tone.solid : T.line,
                        backgroundColor: on ? tone.soft : T.surface,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.optLetter,
                        { backgroundColor: on ? tone.solid : T.surfaceAlt },
                      ]}
                    >
                      <Text
                        style={[styles.optLetterText, { color: on ? inkOn(tone.solid) : T.muted }]}
                      >
                        {String.fromCharCode(65 + k)}
                      </Text>
                    </View>
                    {isRichContent(opt.name) ? (
                      <View style={{ flex: 1 }}>
                        <RichText value={opt.name} />
                      </View>
                    ) : (
                      <Text style={styles.optText}>{opt.name}</Text>
                    )}
                    {/* option image (to the right) — tap to view full-screen */}
                    {opt.img ? (
                      <Touchable
                        accessibilityLabel="View option image"
                        onPress={() => setViewer(opt.img ?? null)}
                        style={styles.optThumbWrap}
                      >
                        <Image
                          source={{ uri: opt.img }}
                          style={styles.optThumb}
                          resizeMode="cover"
                        />
                      </Touchable>
                    ) : null}
                  </Touchable>
                );
              })}
            </View>
          )}

          <View style={styles.hintRow}>
            <Icon.info size={13} color={T.mutedSoft} />
            <Text style={styles.hintText}>Use Previous and Next to move between questions.</Text>
          </View>
        </ScrollView>

        {/* footer — Previous / Next row + a separate Submit (adaptive only). Next at the frontier
            submits + fetches the next question (button spinner); the FINAL Submit goes through the
            confirm sheet and the global blocking loader. */}
        {/* Previous / Next — equal width. Submit is reached via the top-left ‹ (end sheet). */}
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.navRow}>
            <View style={{ flex: 1 }}>
              <Touchable
                accessibilityLabel="Previous question"
                onPress={onPrev}
                disabled={runner.atFirst || busy}
                style={[styles.prevBtn, runner.atFirst || busy ? { opacity: 0.4 } : null]}
              >
                <Icon.chevronLeft size={15} color={T.ink} />
                <Text style={styles.prevText}>Previous</Text>
              </Touchable>
            </View>
            <View style={{ flex: 1 }}>
              <PrimaryButton
                label="Next"
                bg={tone.solid}
                height={48}
                fontSize={14.5}
                full
                // Disabled at the frontier once the engine has no more questions (submit via ‹).
                disabled={busy || (runner.atFrontier && runner.noMore)}
                loading={runner.advancing}
                trailing={<Icon.arrowRight size={15} color={inkOn(tone.solid)} />}
                onPress={onNext}
              />
            </View>
          </View>
        </View>

        {viewer ? <ImageViewer uri={viewer} onClose={() => setViewer(null)} /> : null}

        {/* ── end confirm ── */}
        {sheet === 'end' ? (
          <>
            <Touchable
              accessibilityLabel="Close"
              onPress={() => setSheet(null)}
              style={styles.backdrop}
            >
              <View />
            </Touchable>
            <View style={[styles.sheet, { paddingBottom: insets.bottom + 22 }]}>
              <View style={styles.grabber} />
              <View style={[styles.endIcon, { backgroundColor: tone.soft }]}>
                <Icon.flag size={19} color={tone.solid} />
              </View>
              <Text style={styles.confirmTitle}>Are you sure you want to end?</Text>
              <Text style={styles.confirmSub}>
                Your answered questions will be submitted for evaluation. You can&apos;t go back to
                add more.
              </Text>
              <View style={{ gap: 9, marginTop: 18 }}>
                <Touchable
                  accessibilityLabel="End test"
                  onPress={() => {
                    setSheet(null);
                    void submitFinal('manual');
                  }}
                  style={styles.leaveBtn}
                >
                  <Text style={styles.leaveText}>Yes, end the test</Text>
                </Touchable>
                <Touchable
                  accessibilityLabel="Keep going"
                  onPress={() => setSheet(null)}
                  style={styles.keepBtn}
                >
                  <Text style={styles.keepText}>Keep going</Text>
                </Touchable>
              </View>
            </View>
          </>
        ) : null}

        {/* ── questions completed (engine / fallback bank exhausted) ── */}
        {sheet === 'done' ? (
          <>
            <Touchable
              accessibilityLabel="Close"
              onPress={() => setSheet(null)}
              style={styles.backdrop}
            >
              <View />
            </Touchable>
            <View style={[styles.sheet, { paddingBottom: insets.bottom + 22 }]}>
              <View style={styles.grabber} />
              <View style={[styles.endIcon, { backgroundColor: tone.soft }]}>
                <Icon.check size={19} color={tone.solid} />
              </View>
              <Text style={styles.confirmTitle}>Questions completed</Text>
              <Text style={styles.confirmSub}>
                You&apos;ve answered all the questions in this test. Review your answers or submit
                now.
              </Text>
              <View style={{ gap: 9, marginTop: 18 }}>
                <Touchable
                  accessibilityLabel="Submit test"
                  onPress={() => {
                    setSheet(null);
                    void submitFinal('manual');
                  }}
                  style={[styles.leaveBtn, { backgroundColor: tone.solid }]}
                >
                  <Text style={[styles.leaveText, { color: inkOn(tone.solid) }]}>Submit test</Text>
                </Touchable>
                <Touchable
                  accessibilityLabel="Review answers"
                  onPress={() => {
                    setSheet(null);
                    runner.goTo(0);
                  }}
                  style={styles.keepBtn}
                >
                  <Text style={styles.keepText}>Review answers</Text>
                </Touchable>
              </View>
            </View>
          </>
        ) : null}

        {/* Faculty paused (realtime exam.paused) → freeze + block until exam.resumed. */}
        {paused ? (
          <View style={styles.overlay}>
            <View style={styles.overlayCard}>
              <Icon.clock size={26} color={tone.solid} />
              <Text style={styles.overlayTitle}>Paused by your faculty</Text>
              <Text style={styles.overlaySub}>
                The timer is frozen. Your test resumes when your faculty resumes it.
              </Text>
            </View>
          </View>
        ) : null}

        {/* Lockdown lost (Device Admin revoked / Guided Access ended) → block until restored. */}
        {lockdownLost ? (
          <View style={styles.overlay}>
            <View style={styles.overlayCard}>
              <Icon.shield size={26} color={ST.danger} />
              <Text style={styles.overlayTitle}>Exam lockdown lost</Text>
              <Text style={styles.overlaySub}>
                {Platform.OS === 'ios'
                  ? 'Guided Access ended. Triple-click the side button and tap Start to continue.'
                  : 'The exam can no longer be pinned. Re-grant Device Admin to continue.'}
              </Text>
              {/* ⚠️ PLATFORM: iOS-only — show HOW to restart Guided Access. */}
              {Platform.OS === 'ios' ? (
                <View style={styles.lockGuide}>
                  <GuidedAccessGuide variant="start" />
                </View>
              ) : null}
              {Platform.OS === 'android' ? (
                <Touchable onPress={requestExamAdmin} style={styles.overlayBtn}>
                  <Text style={styles.overlayBtnText}>Grant Device Admin</Text>
                </Touchable>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* PHONE CALL — 'ringing' dismissible via "Continue exam"; 'answered' blocking (clears on
            IDLE) and penalised above. Suppressed while faculty-paused. */}
        {callPhase && !paused && !(callPhase === 'ringing' && ringDismissed) ? (
          <ExamCallOverlay
            phase={callPhase}
            onContinue={callPhase === 'ringing' ? () => setRingDismissed(true) : undefined}
          />
        ) : null}

        {/* Exam permission revoked (phone-state / DND) → block + re-grant. */}
        {permWatch.lost ? (
          <View style={styles.overlay}>
            <View style={styles.overlayCard}>
              <Icon.shield size={26} color={ST.danger} />
              <Text style={styles.overlayTitle}>Permission revoked</Text>
              <Text style={styles.overlaySub}>
                A permission needed for monitoring was turned off. Re-grant it to continue.
              </Text>
              <Touchable onPress={permWatch.regrant} style={styles.overlayBtn}>
                <Text style={styles.overlayBtnText}>Re-grant permission</Text>
              </Touchable>
            </View>
          </View>
        ) : null}
      </View>
    </ExamSessionGuard>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg, position: 'relative' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: T.bg,
    padding: 24,
  },
  errText: { fontSize: 14, color: T.muted, textAlign: 'center', fontFamily: FONTS.sansMedium },
  emptyBack: { alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 20, marginBottom: 40 },
  topBar: {
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink },
  topSub: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
  timer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  timerText: { fontFamily: FONTS.monoBold, fontSize: 13.5 },
  qBody: { paddingTop: 16, paddingHorizontal: 16, paddingBottom: 18 },
  qHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
    flexWrap: 'wrap',
  },
  qNum: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  qNumText: { fontFamily: FONTS.monoBold, fontSize: 13 },
  qHeadTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink, lineHeight: 15 },
  qHeadTopic: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginTop: 2,
  },
  fallbackBadge: {
    marginLeft: 'auto',
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 8,
    backgroundColor: ST.warningSoft,
  },
  fallbackText: { fontSize: 11, fontFamily: FONTS.monoBold, color: ST.warning },
  qText: {
    fontSize: 16,
    color: T.ink,
    lineHeight: 24,
    marginBottom: 18,
    fontFamily: FONTS.sansMedium,
  },
  opt: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  optLetter: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optLetterText: { fontFamily: FONTS.monoBold, fontSize: 12.5 },
  optText: { flex: 1, fontSize: 14.5, color: T.ink, lineHeight: 21, paddingTop: 2 },
  // Same image boxes as ObjectiveExamScreen — FIXED sizes so a load never reflows the page.
  qImageWrap: {
    marginBottom: 18,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  qImage: { width: '100%', height: 200 },
  optThumbWrap: { marginLeft: 4 },
  optThumb: { width: 46, height: 46, borderRadius: 8, backgroundColor: T.surfaceAlt },
  msqHint: { fontSize: 12, color: T.muted, fontFamily: FONTS.sansMedium, marginBottom: 10 },
  // Numeric (field_type 3) answer input — mirrors practice-tests ExamPhase.
  numLabel: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    letterSpacing: 0.3,
    marginBottom: 6,
  },
  numInput: {
    height: 48,
    borderWidth: 1.5,
    borderRadius: 11,
    paddingHorizontal: 14,
    fontSize: 15,
    fontFamily: FONTS.mono,
    color: T.ink,
    backgroundColor: T.surface,
  },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18 },
  hintText: { fontSize: 11, color: T.mutedSoft, fontFamily: FONTS.mono },
  footer: {
    paddingHorizontal: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  prevBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 48,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  prevText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(18,16,14,0.5)',
    zIndex: 60,
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 70,
    backgroundColor: T.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
  },
  grabber: {
    width: 40,
    height: 5,
    borderRadius: 5,
    backgroundColor: T.line,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 14,
  },
  endIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  confirmTitle: { fontFamily: FONTS.serif, fontSize: 21, color: T.ink },
  confirmSub: { fontSize: 13, color: T.muted, marginTop: 6, lineHeight: 20 },
  leaveBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: ST.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  leaveText: { fontFamily: FONTS.sansBold, fontSize: 14.5, color: '#fff' },
  keepBtn: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keepText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
  // Blocking overlays (paused / lockdown-lost / call / permission) — mirror the objective exam.
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 80,
    backgroundColor: 'rgba(18,16,14,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  overlayCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: T.surface,
    borderRadius: 18,
    padding: 22,
    alignItems: 'center',
    gap: 8,
  },
  overlayTitle: {
    fontFamily: FONTS.serif,
    fontSize: 20,
    color: T.ink,
    marginTop: 4,
    textAlign: 'center',
  },
  overlaySub: { fontSize: 13, color: T.muted, lineHeight: 20, textAlign: 'center' },
  lockGuide: { alignSelf: 'stretch', marginTop: 6 },
  overlayBtn: {
    marginTop: 12,
    height: 46,
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: TEAL.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlayBtnText: { fontFamily: FONTS.sansBold, fontSize: 14, color: inkOn(TEAL.solid) },
});
