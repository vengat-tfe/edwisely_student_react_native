// The recording-flow orchestrator: fetches the assessment, holds the flow state
// machine (see components/flowState), drives all the timers, and renders the
// current view (instructions → system check → record → done). The record view's
// camera is REAL (components/RecordCamera → @core/faceproctor): it records + uploads
// the answer and runs face proctoring. This screen only fires the extra "no-camera"
// telemetry (prep time / seen / app-background). Face ENROLL at system check is still
// simulated (see the registration gap — separate task).
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import {
  AppState,
  BackHandler,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SystemBars } from 'react-native-edge-to-edge';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import {
  ExamSessionGuard,
  requestExamAdmin,
  runPreFlightCheck,
  type LockdownLostReason,
  type PreFlightFailure,
  type ViolationType,
} from 'react-native-exam-guard';

import { ApiError } from '@core/api';
import { ErrorState, Loader, Touchable } from '@core/components';
import { env } from '@core/config/env';
import { DEFAULT_FACE_PROCTOR_CONFIG } from '@core/faceproctor';
import { isOnline, showAlert, showToast } from '@core/utils';

import { Done } from '../components/Done';
import { Icon } from '../components/Icon';
import { Instructions } from '../components/Instructions';
import { Record, RecordFS, type RecActions } from '../components/Record';
import { SystemCheck } from '../components/SystemCheck';
import { vs } from '../components/styles';
import {
  CHECKS,
  answeredCount,
  attempts,
  flowReducer,
  initFlow,
  type CheckStatus,
} from '../components/flowState';
import { useAssessment } from '../hooks/useVideoassessment';
import { clearPersistedViolations, useViolationLimits } from '../hooks/useViolationLimits';
import { videoassessmentRemote } from '../services/videoassessmentRemote';
import { TEST_TONE_DURATION_SEC, TEST_TONE_URI } from '../services/testTone';
import { C, F } from '../theme';
import type { Assessment, VideoassessmentStackParamList } from '../types';

type Nav = NativeStackNavigationProp<VideoassessmentStackParamList, 'VideoAssessmentFlow'>;

/** How recently the camera must have seen a face for the 'lighting' check to still read "good". */
const RECENT_FACE_WINDOW_MS = 3000;

/** exam-guard SDK violation → proctoring_events catalog code for recordProctorAction, mirroring
 *  the subjective module's VIOLATION_EVENT so nothing the SDK detects is silently dropped.
 *  APP_BACKGROUNDED (tab switch) and KIOSK_DISABLED (Guided Access / kiosk unpin) are handled
 *  specially where they're detected, so they're intentionally absent here. Anything with no
 *  dedicated catalog code falls back to 'warningIssued' (faculty still sees it in the log). */
const VIOLATION_EVENT: Partial<Record<ViolationType, string>> = {
  BACK_BUTTON_PRESSED: 'navigationAttempted',
  SCREENSHOT_TAKEN: 'screenCaptureAttempted',
  SCREEN_RECORD_STARTED: 'screenCaptureAttempted',
  SCREEN_MIRROR_DETECTED: 'screenCaptureAttempted',
  SCREEN_SHARING_DETECTED: 'screenCaptureAttempted',
  EXTERNAL_DISPLAY_DETECTED: 'multiMonitorDetected',
  WIFI_DISABLED_DURING_EXAM: 'networkDisconnected',
  SUSPICIOUS_APP_FOREGROUND: 'warningIssued',
  AI_APP_DETECTED: 'warningIssued',
  AI_API_CALL_DETECTED: 'warningIssued',
  AI_CLIPBOARD_CONTENT: 'warningIssued',
  AI_ACCESSIBILITY_SERVICE: 'warningIssued',
  USB_DEBUG_ENABLED: 'warningIssued',
  ADB_CONNECTION_DETECTED: 'warningIssued',
  DEVELOPER_OPTIONS_ENABLED: 'warningIssued',
  MULTI_TOUCH_SUSPICIOUS: 'warningIssued',
  DEVICE_NOT_SECURE: 'warningIssued',
  VOICE_ASSISTANT_TRIGGERED: 'warningIssued',
  PHONE_CALL_DETECTED: 'warningIssued',
  OVERLAY_APP_DETECTED: 'warningIssued',
  VPN_DETECTED: 'warningIssued',
  BLUETOOTH_DEVICE_CONNECTED: 'warningIssued',
  PHYSICAL_KEYBOARD_DETECTED: 'warningIssued',
  MOCK_LOCATION_DETECTED: 'warningIssued',
  APP_CLONER_DETECTED: 'warningIssued',
  HOTSPOT_SHARING_DETECTED: 'warningIssued',
  EMULATOR_DETECTED: 'warningIssued',
  APP_INTEGRITY_COMPROMISED: 'warningIssued',
  VOIP_CALL_DETECTED: 'warningIssued',
};

const Flow = ({ assessment, testId }: { assessment: Assessment; testId?: number }): JSX.Element => {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const [s, dispatch] = useReducer(flowReducer, assessment, initFlow);
  // Demo/fake tests keep requiring the face check (existing behavior); a real test defaults
  // to requiring it too unless the backend explicitly turns it off (Open book).
  const cameraRequired = testId == null || (assessment.proctoring?.cameraRequired ?? true);

  const checkTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const viewRef = useRef(s.view);
  useEffect(() => {
    viewRef.current = s.view;
  }, [s.view]);

  // Bridges the violation-limit recorders (defined below, after goDone) to the effects
  // above them — safe because effects only ever FIRE later (async), by which point this
  // render has already run the assignment further down.
  const violationsRef = useRef<{ recordTabSwitch: () => void; recordMultiFace: () => void }>({
    recordTabSwitch: () => {},
    recordMultiFace: () => {},
  });

  // QA-only local violations tally (type → count) — runs for EVERY test, real or demo, purely
  // client-side. Backs the test-mode gate's end-of-run report; has no bearing on any real
  // backend call. Not reactive (a ref) since it's only ever READ once, at submit.
  const tallyRef = useRef<Record<string, number>>({});
  const tally = useCallback((type: string): void => {
    tallyRef.current[type] = (tallyRef.current[type] ?? 0) + 1;
  }, []);

  // ── Real-API telemetry (the "no-camera" endpoints). Fire-and-forget, ONLY for real tests
  // (testId present) — purely additive. Record/upload + camera proctoring are handled in
  // RecordCamera (@core/faceproctor); face-enroll at system check is still to be wired.
  const curQid = assessment.questions[s.idx]?.qid;
  const qIndexOf = (qid: number): number => assessment.questions.findIndex((q) => q.qid === qid);
  const idxRef = useRef(s.idx);
  useEffect(() => {
    idxRef.current = s.idx;
  }, [s.idx]);

  // §1 getRegistrationDetails — read the student's registration state once.
  useEffect(() => {
    if (testId != null) void videoassessmentRemote.getRegistrationDetails(testId).catch(() => {});
  }, [testId]);

  // §2 updateSeenStatus — a question is shown in the record view.
  useEffect(() => {
    if (testId != null && curQid != null && s.view === 'record')
      void videoassessmentRemote
        .updateSeenStatus({ test_id: testId, question_id: curQid })
        .catch(() => {});
  }, [testId, curQid, s.view]);

  // §2 recordPrepTime — prep ended (recording began) → accrue the prep window.
  const prepStartRef = useRef(Date.now());
  useEffect(() => {
    if (s.rec.stage === 'prep') prepStartRef.current = Date.now();
  }, [s.rec.stage, s.idx]);
  useEffect(() => {
    if (testId != null && curQid != null && s.rec.stage === 'recording') {
      const start = Math.floor(prepStartRef.current / 1000);
      const end = Math.floor(Date.now() / 1000);
      void videoassessmentRemote
        .recordPrepTime({
          test_id: testId,
          question_id: curQid,
          prep_timetaken: [[start, end, Math.max(0, end - start)]],
        })
        .catch(() => {});
    }
  }, [testId, curQid, s.rec.stage]);

  // §2 recordQuestionTimer — recording stopped (stage → 'saving') → accrue the answer-time
  // window, mirroring recordPrepTime's start/end bookkeeping above (optional endpoint).
  const recStartRef = useRef(Date.now());
  useEffect(() => {
    if (s.rec.stage === 'recording') recStartRef.current = Date.now();
  }, [s.rec.stage, s.idx]);
  useEffect(() => {
    if (testId != null && curQid != null && s.rec.stage === 'saving') {
      const start = Math.floor(recStartRef.current / 1000);
      const end = Math.floor(Date.now() / 1000);
      void videoassessmentRemote
        .recordQuestionTimer({
          test_id: testId,
          question_id: curQid,
          timetaken: [[start, end, Math.max(0, end - start)]],
        })
        .catch(() => {});
    }
  }, [testId, curQid, s.rec.stage]);

  // Permission-prompt grace (both platforms): requesting camera/mic permission — which happens
  // right on entering the record view — raises a SYSTEM dialog that briefly steals focus, which
  // AppState reports as the app backgrounding. Without this, that dialog alone counts as a
  // tab-switch violation the student never actually committed. Same pattern (and reasoning) as
  // coding-assessment's kiosk pin-prompt grace, generalized to cover permission dialogs too,
  // which apply on iOS as well as Android (unlike that module's Android-only kiosk prompt).
  const armed = useRef(false);
  const graceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const disarmGrace = useCallback((ms: number): void => {
    armed.current = false;
    if (graceTimer.current) clearTimeout(graceTimer.current);
    graceTimer.current = setTimeout(() => {
      armed.current = true;
    }, ms);
  }, []);
  useEffect(() => {
    // BUG FIXED: this must re-arm when entering 'record' specifically, not just once on Flow's
    // mount. The camera/mic permission dialogs fire when RecordCamera mounts, inside the record
    // view — by then, Instructions + System Check have usually taken far longer than the grace
    // window to click through, so a mount-time-only timer had already expired and did nothing.
    if (s.view !== 'record') return undefined;
    disarmGrace(3000); // initial camera/mic permission prompts (+ kiosk pin prompt if lock_tab)
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') disarmGrace(2500); // a re-shown prompt on return
    });
    return () => {
      sub.remove();
      if (graceTimer.current) clearTimeout(graceTimer.current);
    };
  }, [s.view, disarmGrace]);

  // §3 recordProctorAction — app backgrounded while recording = a tab/app switch. The tally +
  // limit-counting run for EVERY test (real or demo); only the backend call needs a real testId.
  useEffect(() => {
    // tabHidden is the real catalog event_code (confirmed against a live getTest response) —
    // it was previously sent as 'TAB_SWITCH', which matches no entry in the test's
    // proctoring_events, so proctoring_event_id was always null.
    const evId = assessment.proctoringEvents?.tabHidden ?? null;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' || viewRef.current !== 'record' || !armed.current) return;
      tally('tabHidden'); // local QA report label only — unrelated to the backend action string
      violationsRef.current.recordTabSwitch();
      if (testId == null) return;
      const qid = assessment.questions[idxRef.current]?.qid;
      if (qid == null) return;
      void videoassessmentRemote
        .recordProctorAction({
          questionnaire_id: testId,
          question_id: qid,
          action: 'tabHidden',
          proctoring_event_id: evId,
        })
        .catch(() => {});
    });
    return () => sub.remove();
  }, [testId, assessment, tally]);

  const clearCheckTimers = useCallback(() => {
    checkTimers.current.forEach(clearTimeout);
    checkTimers.current = [];
  }, []);

  // Tracks the last 'face' status we pushed from the live camera, so the per-frame
  // onFaceCount only dispatches on an actual change (not every ~700ms sample).
  const faceStatusRef = useRef<CheckStatus | null>(null);
  // When did the live camera last see a face? 'lighting' rides on this SAME signal (a real
  // one — ML Kit genuinely can't detect a face in poor light or with the camera obstructed)
  // rather than a raw brightness/frame-processor analysis: writing a new per-frame worklet is
  // real native-pipeline risk that can't be verified without an iterative on-device test cycle,
  // whereas this reuses the camera pipeline that's already proven working.
  // ⚠️ Tracked as a TIMESTAMP, not a sticky boolean — real-device testing found a room that was
  // genuinely dark at check-time still showing "Lighting looks good", because an earlier
  // (brighter) moment had set a one-way flag that never got re-evaluated. RECENT_FACE_WINDOW_MS
  // below is how "current" the last detection must be to still count as good lighting now.
  const lastFaceSeenAtRef = useRef<number | null>(null);
  // Mean frame luma from the camera's brightness worklet — the 'lighting' check's REAL input.
  // Null until the first reading (or on a pixel format with no readable luma plane), in which
  // case lighting falls back to the old face-recency proxy rather than failing the student.
  const lastBrightnessRef = useRef<number | null>(null);
  const hasSeenFaceRecently = (): boolean =>
    lastFaceSeenAtRef.current != null &&
    Date.now() - lastFaceSeenAtRef.current < RECENT_FACE_WINDOW_MS;

  /** Lighting now reads MEASURED frame luma. The old proxy ("ML Kit found a face, so the light
   *  must be fine") passed in rooms dark enough that a student could not be seen, because the
   *  detector copes with far less light than a human reviewer needs. The face-recency fallback
   *  is inlined (rather than calling hasSeenFaceRecently) so this stays dependency-free and can
   *  be a stable useCallback for runChecks. */
  const isLightingOk = useCallback(
    (): boolean =>
      lastBrightnessRef.current != null
        ? lastBrightnessRef.current >= DEFAULT_FACE_PROCTOR_CONFIG.minBrightness
        : lastFaceSeenAtRef.current != null &&
          Date.now() - lastFaceSeenAtRef.current < RECENT_FACE_WINDOW_MS,
    [],
  );

  // Speaker test — a short synthesized tone (see services/testTone.ts), not a bare timer, so
  // "Sound confirmed" only follows an actual audio play. playsInSilentMode: without it iOS
  // silences the tone under its default (ambient) audio category, so a muted phone would still
  // show "pass" despite the student never actually hearing anything.
  const tonePlayer = useAudioPlayer(TEST_TONE_URI);
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  }, []);

  // startChecks() — stagger speaker/network/lighting from pending → checking → result.
  // Network + lighting resolve against REAL signals (see below); speaker goes to 'action' so the
  // student runs the sound test manually. 'face' is verified for REAL by the live camera
  // (SystemCheck's FaceProctorCamera → onFaceCount), so it is EXCLUDED here and stays pending
  // until a face is actually detected.
  const runChecks = useCallback(() => {
    clearCheckTimers();
    dispatch({ type: 'resetChecks' });
    faceStatusRef.current = null;
    // Open book (proctoring.camera_required: 0) has no face monitoring at all — the live
    // camera never drives 'face' to pass, so it's set directly, and 'lighting' (which
    // otherwise depends on a face having been seen) is treated the same as any other
    // camera-independent check.
    if (!cameraRequired) dispatch({ type: 'setCheck', key: 'face', status: 'pass' });
    const simulated = CHECKS.filter((c) => c.key !== 'face');
    simulated.forEach((c, i) => {
      checkTimers.current.push(
        setTimeout(
          () => {
            if (viewRef.current === 'check')
              dispatch({ type: 'setCheck', key: c.key, status: 'checking' });
          },
          360 * i + 250,
        ),
      );
      checkTimers.current.push(
        setTimeout(
          () => {
            if (viewRef.current !== 'check') return;
            const status: CheckStatus =
              c.key === 'speaker'
                ? 'action'
                : c.key === 'network'
                  ? isOnline()
                    ? 'pass'
                    : 'fail'
                  : c.key === 'lighting'
                    ? !cameraRequired || isLightingOk()
                      ? 'pass'
                      : 'fail'
                    : 'pass';
            dispatch({ type: 'setCheck', key: c.key, status });
            if (i === simulated.length - 1) dispatch({ type: 'checkRunning', v: false });
          },
          360 * i + 1050,
        ),
      );
    });
  }, [clearCheckTimers, cameraRequired, isLightingOk]);

  useEffect(() => clearCheckTimers, [clearCheckTimers]);

  // §1 proctoring.force_fullscreen — enter fullscreen the moment recording starts and stay
  // there; the minimize button itself is hidden in RecordFS when this flag is set (see its
  // props below), so this only needs to force ENTRY, never re-force after a manual exit.
  useEffect(() => {
    if (s.view === 'record' && assessment.proctoring?.forceFullscreen && !s.fs)
      dispatch({ type: 'setFs', v: true });
  }, [s.view, s.fs, assessment.proctoring?.forceFullscreen]);

  // ── record clock (1s): prep countdown, then recording elapsed ──
  useEffect(() => {
    if (s.view !== 'record') return;
    if (s.rec.stage === 'prep') {
      const id = setInterval(() => dispatch({ type: 'recPrepTick' }), 1000);
      return () => clearInterval(id);
    }
    if (s.rec.stage === 'recording') {
      const id = setInterval(() => dispatch({ type: 'recRecTick' }), 1000);
      return () => clearInterval(id);
    }
    return undefined;
  }, [s.view, s.rec.stage]);

  // ── save progress (170ms) ──
  useEffect(() => {
    if (s.view !== 'record' || s.rec.stage !== 'saving') return undefined;
    const id = setInterval(() => dispatch({ type: 'recSaveTick' }), 170);
    return () => clearInterval(id);
  }, [s.view, s.rec.stage]);

  // ── practice recording (1s) ──
  useEffect(() => {
    if (s.view !== 'check' || s.practice.stage !== 'recording') return undefined;
    const id = setInterval(() => dispatch({ type: 'pracTick' }), 1000);
    return () => clearInterval(id);
  }, [s.view, s.practice.stage]);

  // ── practice playback (200ms) ──
  useEffect(() => {
    if (s.view !== 'check' || s.practice.stage !== 'playing') return undefined;
    const total = Math.max(1, s.practice.elapsed);
    const inc = 100 / (total * 5);
    const id = setInterval(() => dispatch({ type: 'pracPlayTick', inc }), 200);
    return () => clearInterval(id);
  }, [s.view, s.practice.stage, s.practice.elapsed]);

  // ── status-bar content color per view ──
  useEffect(() => {
    const style = s.view === 'instructions' || s.fs ? 'light' : 'dark';
    SystemBars.setStyle({ statusBar: style });
  }, [s.view, s.fs]);
  useEffect(() => () => SystemBars.setStyle({ statusBar: 'light' }), []);

  // §1 proctoring.lock_tab — kiosk lockdown (screen-pinning / Guided Access), gated by a
  // pre-flight device check before entry (mirrors coding-assessment's Instructions screen —
  // see EXAM_GUARD.md §5a). Skipped entirely outside production so an emulator/staging build
  // can still run this module for QA — the library's EMULATOR_DETECTED / no-secure-lock /
  // Device Admin failures would otherwise block entry on every non-prod device, locked or not.
  const [preflightChecking, setPreflightChecking] = useState(false);
  const [preflightFailures, setPreflightFailures] = useState<PreFlightFailure[]>([]);
  const lockTab = testId != null && !!assessment.proctoring?.lockTab;

  // Kiosk lockdown lost mid-exam (unpinned / Device Admin revoked / Guided Access ended) —
  // mirrors the subjective module's handling. UNPINNED self-heals (the guard re-pins
  // immediately) so it's only logged, never blocks; the other two need the student to act.
  const [lockdownLost, setLockdownLost] = useState<LockdownLostReason | null>(null);
  const reportLockdownLost = useCallback(
    (reason: LockdownLostReason) => {
      if (testId != null) {
        const code = reason === 'GUIDED_ACCESS_OFF' ? 'guidedAccessExited' : 'warningIssued';
        const qid = assessment.questions[idxRef.current]?.qid;
        if (qid != null) {
          const knownId = assessment.proctoringEvents?.[code];
          void videoassessmentRemote
            .recordProctorAction({
              questionnaire_id: testId,
              question_id: qid,
              action: code,
              proctoring_event_id: knownId ?? null,
            })
            .catch(() => {});
        }
      }
      if (reason !== 'UNPINNED') setLockdownLost(reason);
    },
    [testId, assessment],
  );
  const beginAssessment = useCallback(async () => {
    if (!lockTab || env.appEnv !== 'production') {
      dispatch({ type: 'startAssessment' });
      return;
    }
    setPreflightChecking(true);
    try {
      const result = await runPreFlightCheck();
      // SIRI_CHECK (iOS) is unconditional and never clearable — dropped for the same reason
      // the coding-assessment gate drops it (an honor-system reminder, not a verifiable gate).
      const failures = result.failures.filter((f) => f.code !== 'SIRI_CHECK');
      if (failures.length === 0) dispatch({ type: 'startAssessment' });
      else setPreflightFailures(failures);
    } catch {
      dispatch({ type: 'startAssessment' });
    } finally {
      setPreflightChecking(false);
    }
  }, [lockTab]);

  const exit = useCallback(() => nav.goBack(), [nav]);

  // ⚠️ PLATFORM: Android-only — hardware back. Closes the top-most layer first
  // (peek → sheet → fullscreen), mirrors the in-UI back on check/record, else pops.
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (s.qpeek) return (dispatch({ type: 'setQpeek', v: false }), true);
      if (s.submitOpen) return (dispatch({ type: 'setSheet', which: 'submit', v: false }), true);
      if (s.endOpen) return (dispatch({ type: 'setSheet', which: 'end', v: false }), true);
      if (s.qnavOpen) return (dispatch({ type: 'setSheet', which: 'qnav', v: false }), true);
      // proctoring.force_fullscreen: hardware back must NOT be a bypass for the same lock the
      // minimize button is hidden for (RecordFS) — consume the press instead of exiting.
      if (s.fs)
        return assessment.proctoring?.forceFullscreen
          ? true
          : (dispatch({ type: 'setFs', v: false }), true);
      if (s.view === 'check') return (dispatch({ type: 'setView', v: 'instructions' }), true);
      if (s.view === 'record') return (dispatch({ type: 'setSheet', which: 'end', v: true }), true);
      return false;
    });
    return () => sub.remove();
  }, [
    s.qpeek,
    s.submitOpen,
    s.endOpen,
    s.qnavOpen,
    s.fs,
    s.view,
    assessment.proctoring?.forceFullscreen,
  ]);

  // QA-only — snapshot of tallyRef at submit time, shown on Done as the violations report.
  const [violationReport, setViolationReport] = useState<Record<string, number> | null>(null);

  const goDone = useCallback(() => {
    dispatch({ type: 'setSheet', which: 'submit', v: false });
    dispatch({ type: 'setSheet', which: 'end', v: false });
    dispatch({ type: 'setFs', v: false });
    dispatch({ type: 'setView', v: 'done' });
    setViolationReport({ ...tallyRef.current });
    // §4 testSubmission — finalize the whole test (real tests only).
    if (testId != null) {
      clearPersistedViolations(testId);
      void videoassessmentRemote
        .submitTest({ questionnaire_id: testId, test_submission_type: 1 })
        .catch(() => {});
    } else {
      clearPersistedViolations('demo');
    }
  }, [testId]);

  // §3 restrictive_config — tab-switch / multi-face malpractice limits. recordTabSwitch()
  // is fed by the tabHidden effect above (via violationsRef); recordMultiFace() is fed by
  // RecordCamera's live face detection (via recActions.onMultiFace below). Hitting either
  // limit auto-submits through the SAME path as a manual "Submit & end" (goDone).
  const violationLimits = useViolationLimits(testId, assessment.restrictiveConfig, () => {
    showAlert(
      "You've exceeded the allowed violations for this proctored test. Your test is being submitted automatically.",
    );
    goDone();
  });
  violationsRef.current = violationLimits;

  // §1 timelimit/remaining_test_duration/date_of_expiry — overall test time budget (both
  // fields are MINUTES per the doc's landing-tile annotation). Seeded once from the server's
  // remainingMin (kept internally as seconds for a smooth per-second countdown display) and
  // ticks down only while actually recording — NOT during prep/review, matching how the
  // per-question timers are already gated. Hits 0 → auto-submit through the same goDone path
  // as a manual submit. expiryAt is a hard backstop checked on the same tick, for a student who
  // resumes after the absolute deadline has already passed even with time nominally left.
  const [remainingSec, setRemainingSec] = useState(() =>
    assessment.remainingMin != null ? Math.round(assessment.remainingMin * 60) : null,
  );
  const timeUpRef = useRef(false);
  useEffect(() => {
    if (assessment.remainingMin == null || s.view !== 'record' || timeUpRef.current)
      return undefined;
    const expiryMs = assessment.expiryAt ? new Date(assessment.expiryAt).getTime() : null;
    const id = setInterval(() => {
      const expired = expiryMs != null && Date.now() >= expiryMs;
      setRemainingSec((prev) => {
        if (prev == null) return prev;
        const next = expired ? 0 : prev - 1;
        if (next <= 0 && !timeUpRef.current) {
          timeUpRef.current = true;
          showAlert("Time's up for this assessment — your test is being submitted automatically.");
          goDone();
        }
        return Math.max(0, next);
      });
    }, 1000);
    return () => clearInterval(id);
  }, [assessment.remainingMin, assessment.expiryAt, s.view, goDone]);

  const recActions: RecActions = {
    openEnd: () => dispatch({ type: 'setSheet', which: 'end', v: true }),
    openQnav: () => dispatch({ type: 'setSheet', which: 'qnav', v: true }),
    setFs: (v) => dispatch({ type: 'setFs', v }),
    setQpeek: (v) => dispatch({ type: 'setQpeek', v }),
    startRec: () => dispatch({ type: 'recBegin' }),
    stopRec: () => dispatch({ type: 'recStop' }),
    retake: () => {
      if (attempts(s, s.idx) < s.cfg.maxAttempts) dispatch({ type: 'recBegin' });
    },
    choose: (k) => dispatch({ type: 'choose', take: k }),
    useAnswer: () =>
      s.idx >= s.cfg.n - 1
        ? dispatch({ type: 'setSheet', which: 'submit', v: true })
        : dispatch({ type: 'nextQuestion' }),
    // Reached only when a take has no playable source at all — the take itself is played by
    // the review stage, from the local file or the restored server URL.
    onPlay: () => showToast('This take is still being saved.'),
    // Resolve the question from the id the camera snapshotted when recording STARTED, never
    // from the current index: the upload finishes asynchronously, by which point the student
    // may already have moved to the next question.
    onTakeRecorded: (info) => {
      const qIdx = qIndexOf(info.questionId);
      if (qIdx < 0) return;
      dispatch({
        type: 'takeRecorded',
        qIdx,
        attemptNumber: info.attemptNumber,
        localUri: info.localUri,
      });
    },
    onTakeUploaded: (info) => {
      const qIdx = qIndexOf(info.questionId);
      if (qIdx < 0) return;
      dispatch({ type: 'takeUploaded', qIdx, attemptNumber: info.attemptNumber });
    },
    onMultiFace: () => violationLimits.recordMultiFace(),
    submitDismiss: () => dispatch({ type: 'setSheet', which: 'submit', v: false }),
    submitKeep: () => dispatch({ type: 'setSheet', which: 'submit', v: false }),
    submitNow: goDone,
    endDismiss: () => dispatch({ type: 'setSheet', which: 'end', v: false }),
    endSubmit: goDone,
    endLeave: () => {
      dispatch({ type: 'setSheet', which: 'end', v: false });
      exit();
    },
    endKeep: () => dispatch({ type: 'setSheet', which: 'end', v: false }),
    qnavDismiss: () => dispatch({ type: 'setSheet', which: 'qnav', v: false }),
    qnavClose: () => dispatch({ type: 'setSheet', which: 'qnav', v: false }),
    qnavJump: (i) => {
      dispatch({ type: 'setSheet', which: 'qnav', v: false });
      dispatch({ type: 'goQuestion', idx: i });
    },
    qnavSubmit: () => {
      dispatch({ type: 'setSheet', which: 'qnav', v: false });
      dispatch({ type: 'setSheet', which: 'submit', v: true });
    },
  };

  return (
    <View style={vs.screen}>
      {s.view === 'instructions' ? (
        <Instructions
          assessment={assessment}
          agreed={s.agreed}
          topInset={insets.top}
          bottomInset={insets.bottom}
          onExit={exit}
          onToggleAgree={() => dispatch({ type: 'setAgreed', v: !s.agreed })}
          onContinue={() => {
            dispatch({ type: 'setView', v: 'check' });
            runChecks();
          }}
          testId={testId}
        />
      ) : s.view === 'check' ? (
        <SystemCheck
          assessment={assessment}
          s={s}
          topInset={insets.top}
          actions={{
            onBack: () => dispatch({ type: 'setView', v: 'instructions' }),
            pracRec: () => dispatch({ type: 'pracStart' }),
            pracStop: () => dispatch({ type: 'pracStop' }),
            pracPlay: () => dispatch({ type: 'pracPlay' }),
            pracAgain: () => dispatch({ type: 'pracAgain' }),
            speakerTest: () => {
              dispatch({ type: 'speakerPlaying', v: true });
              tonePlayer.seekTo(0);
              tonePlayer.play();
              setTimeout(
                () => {
                  dispatch({ type: 'speakerPlaying', v: false });
                  dispatch({ type: 'setCheck', key: 'speaker', status: 'pass' });
                },
                Math.round(TEST_TONE_DURATION_SEC * 1000) + 400,
              );
            },
            retry: (key) => {
              // 'face' is real: just re-arm it — the live camera drives it back to pass/fail.
              if (key === 'face') {
                faceStatusRef.current = 'checking';
                dispatch({ type: 'setCheck', key: 'face', status: 'checking' });
                return;
              }
              dispatch({ type: 'setCheck', key, status: 'checking' });
              setTimeout(() => {
                const status: CheckStatus =
                  key === 'network'
                    ? isOnline()
                      ? 'pass'
                      : 'fail'
                    : key === 'lighting'
                      ? !cameraRequired || hasSeenFaceRecently()
                        ? 'pass'
                        : 'fail'
                      : 'pass';
                dispatch({ type: 'setCheck', key, status });
              }, 800);
            },
            rerun: runChecks,
            // Live face detection from the system-check camera → the 'face' readiness check.
            // Exactly one face = pass; otherwise keep it 'checking' ("looking for your face").
            // Also stamps lastFaceSeenAtRef, which the 'lighting' check reads (see runChecks/retry).
            // Open book (!cameraRequired) forces 'face' to pass in runChecks and never watches
            // it again — these two no-op so the live camera can't flip it back.
            onFaceMetrics: (m) => {
              if (!cameraRequired) return;
              if (m.faceCount >= 1) lastFaceSeenAtRef.current = Date.now();
              if (m.brightness != null) lastBrightnessRef.current = m.brightness;
              // "Face centred" now means what it says: exactly one face AND that face near the
              // middle of the frame. Previously any single detected face passed the check, so a
              // student half out of shot still read "Face centred".
              const centred = (m.offCentre ?? 0) <= DEFAULT_FACE_PROCTOR_CONFIG.centreTolerance;
              const status: CheckStatus = m.faceCount === 1 && centred ? 'pass' : 'checking';
              if (faceStatusRef.current === status) return;
              faceStatusRef.current = status;
              dispatch({ type: 'setCheck', key: 'face', status });
            },
            onCameraUnavailable: () => {
              if (!cameraRequired) return;
              if (faceStatusRef.current === 'fail') return;
              faceStatusRef.current = 'fail';
              dispatch({ type: 'setCheck', key: 'face', status: 'fail' });
            },
            startAssess: () => {
              const allPass = CHECKS.every((c) => s.checks[c.key] === 'pass');
              if (s.testDone && allPass && !preflightChecking) void beginAssessment();
            },
          }}
          checking={preflightChecking}
          testId={testId}
        />
      ) : s.view === 'record' ? (
        // Kiosk (screen-pin / Guided Access) engages only when THIS test sets proctoring.lock_tab
        // (disableKiosk otherwise) — same rule coding-assessment uses. examId/candidateId reuse the
        // numeric testId (no separate candidate id is threaded into this module today).
        <ExamSessionGuard
          examId={String(testId ?? 'demo')}
          candidateId={String(testId ?? 'demo')}
          config={{
            disableKiosk: !lockTab,
            // Forward the guard's own detections (screenshot/screen-record/VOIP call/emulator/
            // physical keyboard/…) into the SAME backend log as the camera + tab-switch events,
            // via the same violation → catalog-code mapping the subjective module uses. Anything
            // with no dedicated code falls back to 'warningIssued' with a null id: visible to the
            // faculty proctoring trail, but not counted toward any specific flag threshold.
            onViolation: (v) => {
              // APP_BACKGROUNDED duplicates our OWN tabHidden detection (both fire off the exact
              // same AppState 'background' transition) — tabHidden is the one the backend
              // actually recognizes (getTest.proctoring_events) and the one that drives real
              // tab_switch_limit enforcement, so it's kept; this generic, unresolvable-to-any-
              // real-event-id duplicate is dropped rather than double-counted.
              if (v.type === 'APP_BACKGROUNDED') return;
              tally(v.type);
              if (testId == null) return;
              const qid = assessment.questions[idxRef.current]?.qid;
              if (qid == null) return;
              const code = VIOLATION_EVENT[v.type] ?? 'warningIssued';
              const knownId = assessment.proctoringEvents?.[code];
              void videoassessmentRemote
                .recordProctorAction({
                  questionnaire_id: testId,
                  question_id: qid,
                  action: code,
                  proctoring_event_id: knownId ?? null,
                })
                .catch(() => {});
            },
            onLockdownLost: reportLockdownLost,
            onLockdownRestored: () => setLockdownLost(null),
          }}
        >
          {s.fs ? (
            <RecordFS
              assessment={assessment}
              s={s}
              topInset={insets.top}
              bottomInset={insets.bottom}
              actions={recActions}
              testId={testId}
              remainingSec={remainingSec}
              onViolation={tally}
            />
          ) : (
            <Record
              assessment={assessment}
              s={s}
              topInset={insets.top}
              bottomInset={insets.bottom}
              actions={recActions}
              testId={testId}
              remainingSec={remainingSec}
              onViolation={tally}
            />
          )}
        </ExamSessionGuard>
      ) : (
        <Done
          assessment={assessment}
          answered={answeredCount(s)}
          topInset={insets.top}
          onExit={exit}
          violations={testId == null ? violationReport : undefined}
        />
      )}

      <Modal
        visible={preflightFailures.length > 0}
        transparent
        animationType="fade"
        onRequestClose={() => setPreflightFailures([])}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: C.surface,
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              padding: 20,
              paddingBottom: 32 + insets.bottom,
              maxHeight: '80%',
            }}
          >
            <Text style={{ fontFamily: F.sans700, fontSize: 17, color: C.ink, marginBottom: 6 }}>
              Device check failed
            </Text>
            <Text style={{ fontFamily: F.sans400, fontSize: 13, color: C.muted, marginBottom: 14 }}>
              Resolve the issues below before starting this proctored test.
            </Text>
            <ScrollView style={{ maxHeight: 300 }} showsVerticalScrollIndicator={false}>
              {preflightFailures.map((f) => (
                <View
                  key={f.code}
                  style={{
                    flexDirection: 'row',
                    gap: 10,
                    paddingVertical: 10,
                    borderBottomWidth: 1,
                    borderBottomColor: C.line,
                  }}
                >
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: C.danger,
                      marginTop: 5,
                    }}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: F.sans600, fontSize: 13, color: C.ink }}>
                      {f.message}
                    </Text>
                    <Text
                      style={{
                        fontFamily: F.sans400,
                        fontSize: 12,
                        color: C.muted,
                        lineHeight: 17,
                        marginTop: 2,
                      }}
                    >
                      {f.instruction}
                    </Text>
                    {f.code === 'DEVICE_ADMIN_OFF' ? (
                      <Touchable
                        onPress={requestExamAdmin}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          alignSelf: 'flex-start',
                          gap: 7,
                          marginTop: 9,
                          backgroundColor: C.primary,
                          borderRadius: 9,
                          paddingVertical: 8,
                          paddingHorizontal: 12,
                        }}
                      >
                        <Text style={{ fontFamily: F.sans600, fontSize: 12.5, color: '#fff' }}>
                          Grant Device Admin
                        </Text>
                      </Touchable>
                    ) : null}
                  </View>
                </View>
              ))}
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
              <Touchable
                onPress={() => setPreflightFailures([])}
                style={{
                  flex: 1,
                  borderRadius: 12,
                  height: 46,
                  borderWidth: 1,
                  borderColor: C.line,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontFamily: F.sans600, fontSize: 14, color: C.muted }}>Dismiss</Text>
              </Touchable>
              <Touchable
                onPress={() => {
                  setPreflightFailures([]);
                  void beginAssessment();
                }}
                style={{
                  flex: 1,
                  borderRadius: 12,
                  height: 46,
                  backgroundColor: C.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontFamily: F.sans700, fontSize: 14, color: '#fff' }}>
                  Retry check
                </Text>
              </Touchable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Kiosk lockdown lost — blocking, no dismiss. Clears itself via onLockdownRestored once
          the guard sees the lockdown back in force. */}
      {lockdownLost ? (
        <View
          style={{
            ...StyleSheet.absoluteFillObject,
            zIndex: 50,
            backgroundColor: 'rgba(20,18,16,0.92)',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 28,
          }}
        >
          <View
            style={{
              width: '100%',
              maxWidth: 340,
              backgroundColor: C.surface,
              borderRadius: 20,
              padding: 22,
              alignItems: 'center',
            }}
          >
            <View
              style={{
                width: 54,
                height: 54,
                borderRadius: 16,
                backgroundColor: C.dangerSoft,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 14,
              }}
            >
              <Icon name="shield" size={26} color={C.danger} />
            </View>
            <Text
              style={{
                fontFamily: F.sans700,
                fontSize: 17,
                color: C.ink,
                marginBottom: 6,
                textAlign: 'center',
              }}
            >
              Exam lock removed
            </Text>
            <Text
              style={{
                fontFamily: F.sans400,
                fontSize: 13,
                color: C.muted,
                textAlign: 'center',
                lineHeight: 20,
                marginBottom:
                  lockdownLost === 'DEVICE_ADMIN_OFF' && Platform.OS === 'android' ? 18 : 0,
              }}
            >
              {lockdownLost === 'GUIDED_ACCESS_OFF'
                ? 'Guided Access was turned off. Triple-click the side button to turn it back on — your test stays paused until then.'
                : 'Screen pinning permission was removed, so this test can no longer be locked. Enable it to continue — your test stays paused until then.'}
            </Text>
            {Platform.OS === 'android' && lockdownLost === 'DEVICE_ADMIN_OFF' ? (
              <Touchable
                accessibilityLabel="Enable screen pinning"
                onPress={() => requestExamAdmin()}
                style={{
                  height: 46,
                  alignSelf: 'stretch',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: C.primary,
                  borderRadius: 12,
                }}
              >
                <Text style={{ fontFamily: F.sans700, fontSize: 14, color: '#fff' }}>Enable</Text>
              </Touchable>
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  );
};

export const AssessmentFlowScreen = (): JSX.Element => {
  const route = useRoute<RouteProp<VideoassessmentStackParamList, 'VideoAssessmentFlow'>>();
  const nav = useNavigation<Nav>();
  const testId = route.params?.testId;
  const { data, isPending, isError, error, refetch } = useAssessment(testId);
  const insets = useSafeAreaInsets();

  // 409 "Test is already submitted!" is not a failure to recover from — the test is simply
  // over, so a "something went wrong" screen with a Retry button is both wrong and a dead end
  // (retrying can only 409 again). Leave the screen; the global API error handler surfaces
  // the server's sentence.
  const alreadySubmitted = isError && error instanceof ApiError && error.status === 409;
  const submittedHandledRef = useRef(false);
  useEffect(() => {
    if (!alreadySubmitted || submittedHandledRef.current) return;
    submittedHandledRef.current = true;
    // NO showAlert here: every ApiError already raises one through the app-wide handler in
    // GlobalErrorHost. Adding a second produced two stacked dialogs for one failure. This
    // screen's job is only to leave — the message is the global host's responsibility.
    nav.goBack();
  }, [alreadySubmitted, error, nav]);

  // getTest can genuinely fail server-side (a real test has 500'd with a null-datetime crash) —
  // without this, isPending goes false with no data and the student was stuck on an infinite
  // "Loading assessment…" spinner with no way out.
  // While the effect above navigates back, render the plain loader rather than the error
  // screen — otherwise "something went wrong" flashes on the way out.
  if (alreadySubmitted) {
    return (
      <View style={[vs.screen, { paddingTop: insets.top }]}>
        <Loader label="Closing assessment…" color={C.primary} />
      </View>
    );
  }
  if (isError) {
    return (
      <View style={[vs.screen, { paddingTop: insets.top }]}>
        <Touchable
          style={{ padding: 13 + insets.top, alignSelf: 'flex-start' }}
          onPress={() => nav.goBack()}
          accessibilityLabel="Back"
        >
          <Icon name="back" size={16} color={C.muted} />
        </Touchable>
        <ErrorState error={error} onRetry={() => void refetch()} />
      </View>
    );
  }
  if (isPending || !data) {
    return (
      <View style={[vs.screen, { paddingTop: insets.top }]}>
        <Loader label="Loading assessment…" color={C.primary} />
      </View>
    );
  }
  return <Flow assessment={data} testId={testId} />;
};
