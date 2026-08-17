// Adaptive (IRT) exam runner — wired to the real adaptive Lambda via useAdaptiveRunner.
// The engine serves ONE question at a time (forward-only, no going back); the backend
// grades, so the client never shows correctness. Timer, options (SCQ) and the end sheet
// keep the prototype look; difficulty is not exposed per-question (the fallback badge and
// topic replace the mock difficulty pill).
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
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

import {
  ErrorState,
  ExamCallOverlay,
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
import { isRichContent, RichText } from '../RichContent';
import { useAdaptiveRunner, type AdaptiveSubmitReasonKey } from '../hooks/useAdaptiveRunner';
import { appendAdpProctorLog, labelForViolation } from '../proctorLog';
import type { AssessmentsStackParamList } from '../types';
import { clockOf, FONTS, inkOn, ST, T, TEAL } from '../theme';

const ADAPTIVE_FEATURE_ID = 32;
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
  const meta = runner.init.data;
  const current = runner.current;

  const [sel, setSel] = useState<number | null>(null); // selected option id (SCQ)
  const [secs, setSecs] = useState<number | null>(null);
  const [sheet, setSheet] = useState<'end' | null>(null);
  const selRef = useRef<number | null>(null);
  selRef.current = sel;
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

  // New question → clear the selection.
  useEffect(() => {
    setSel(null);
  }, [current?.id]);

  // Seed the countdown once the meta loads (capped at the test's end-time `doe`).
  useEffect(() => {
    if (secs == null && meta) setSecs(capToDoe(meta.durationSec));
  }, [meta, secs, capToDoe]);

  // Final submit (stable — reads the latest selection via ref) → receipt.
  const submitFinal = useCallback(
    async (trigger: AdaptiveSubmitReasonKey): Promise<void> => {
      if (finishingRef.current) return;
      finishingRef.current = true;
      setLive(false); // release the realtime channels — the test is finishing
      // Blocking loader for the FINAL submit — the student must wait on this one call (unlike the
      // per-question advance, which shows a button spinner). Held until the receipt replaces us.
      showLoader('Submitting…');
      try {
        const res = await runner.finalSubmit(
          selRef.current != null ? [selRef.current] : [],
          trigger,
        );
        navigation.replace('AssessmentsSubmitted', {
          kind: 'adp',
          answered: res.submittedCount || runner.count,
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

  // ── Tab-away → adaptive logTabSwitch + local threshold (allow N, auto-submit on N+1) ──
  const tabRef = useRef<(v: ViolationType) => void>(() => {});
  tabRef.current = (type) => {
    if (finishingRef.current || awayRef.current) return;
    if (!tabArmedRef.current) {
      logger.info(`[SEB][adaptive] away ignored — kiosk pin-prompt grace [${type}]`);
      return;
    }
    awayRef.current = true;
    runner.logTabSwitch(); // adaptive proctoring log (fire-and-forget)
    const threshold = proctoring?.tabSwitchThreshold ?? 0;
    tabCountRef.current += 1;
    appendAdpProctorLog(testId, `Left the app #${tabCountRef.current}`); // Submitted-screen log
    logger.info(
      `[SEB][adaptive] tab-away #${tabCountRef.current}` +
        (threshold > 0 ? ` / ${threshold}` : ' (unlimited)') +
        ` [${type}]`,
    );
    if (threshold > 0 && tabCountRef.current > threshold) {
      logger.info('[SEB][adaptive] tab-switch limit exceeded → auto-submit');
      void submitRef.current('tabSwitch');
    }
  };

  // Violations from the exam-guard SDK. AWAY → tab counting; everything else is (for now) just
  // logged — adaptive has no recordProctorAction catalog yet (uses logTabSwitch only).
  const onViolation = useCallback(
    (v: Violation) => {
      if (!monitoredRef.current) return; // open book → detect nothing (kiosk still off; see config)
      // Phone calls are handled via onCallStateChange (ring vs answered) — skip the generic
      // PHONE_CALL_DETECTED violation to avoid double logging.
      if (v.type === 'PHONE_CALL_DETECTED') return;
      if (AWAY_VIOLATIONS.has(v.type)) tabRef.current(v.type);
      else {
        // No recordProctorAction catalog on adaptive yet, but still surface it in the Submitted log.
        appendAdpProctorLog(testId, labelForViolation(v.type));
        logger.info(`[SEB][adaptive] (unreported) violation ${v.type}`);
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
    runner.logTabSwitch(); // adaptive proctoring log (fire-and-forget)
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

  // Whole-test countdown; frozen while faculty-paused; auto-submit (timeout) at 0.
  useEffect(() => {
    if (secs == null || paused) return undefined;
    if (secs <= 0) {
      void submitFinal('timeout');
      return undefined;
    }
    const t = setTimeout(() => setSecs((s) => (s == null ? s : s - 1)), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- per-tick effect
  }, [secs, paused]);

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
      if (away <= 0 || finishingRef.current || pausedRef.current) return;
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

  const onPrimary = (): void => {
    if (runner.advancing || runner.submitting) return;
    // Offline guard: bail cleanly before the submit/advance action (shows the shared
    // "No internet" alert). If offline the api seam would reject anyway — this avoids the flash.
    if (!ensureOnline()) return;
    if (runner.noMore) void submitFinal('manual');
    else void runner.advance(sel != null ? [sel] : []);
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
      }}
    >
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
              <Text style={styles.topSub}>Question {runner.count}</Text>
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
              <Text style={[styles.qNumText, { color: tone.ink }]}>{runner.count}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.qHeadTitle}>Question {runner.count}</Text>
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

          <View style={{ gap: 10 }}>
            {current.options.map((opt, k) => {
              const on = sel === opt.id;
              return (
                <Touchable
                  key={opt.id}
                  accessibilityLabel={opt.name}
                  onPress={() => setSel(opt.id)}
                  style={[
                    styles.opt,
                    {
                      borderColor: on ? tone.solid : T.line,
                      backgroundColor: on ? tone.soft : T.surface,
                    },
                  ]}
                >
                  <View
                    style={[styles.optLetter, { backgroundColor: on ? tone.solid : T.surfaceAlt }]}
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
                </Touchable>
              );
            })}
          </View>

          <View style={styles.hintRow}>
            <Icon.info size={13} color={T.mutedSoft} />
            <Text style={styles.hintText}>
              Submit to get the next question — you can&apos;t go back.
            </Text>
          </View>
        </ScrollView>

        {/* footer */}
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          <PrimaryButton
            label={runner.noMore ? 'Submit test' : 'Submit & next'}
            bg={tone.solid}
            height={48}
            fontSize={14.5}
            full
            disabled={busy}
            // Per-question advance shows a button spinner; the FINAL submit is covered by the
            // global blocking loader (submitFinal), so no spinner there — just the dimmed disabled.
            loading={runner.advancing}
            trailing={
              runner.noMore ? undefined : <Icon.arrowRight size={15} color={inkOn(tone.solid)} />
            }
            onPress={onPrimary}
          />
        </View>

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
                  ? 'Guided Access ended. Re-enable it (triple-click the side button) to continue.'
                  : 'The exam can no longer be pinned. Re-grant Device Admin to continue.'}
              </Text>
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
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18 },
  hintText: { fontSize: 11, color: T.mutedSoft, fontFamily: FONTS.mono },
  footer: {
    paddingHorizontal: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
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
