// The recording-flow orchestrator: fetches the assessment, holds the flow state
// machine (see components/flowState), drives all the timers, and renders the
// current view (instructions → system check → record → done). Camera/mic are
// simulated — there is no real recording.
import { useCallback, useEffect, useReducer, useRef } from 'react';
import { AppState, BackHandler, Platform, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SystemBars } from 'react-native-edge-to-edge';

import { Loader } from '@core/components';
import { showToast } from '@core/utils';

import { Done } from '../components/Done';
import { Instructions } from '../components/Instructions';
import { Record, RecordFS, type RecActions } from '../components/Record';
import { SystemCheck } from '../components/SystemCheck';
import { vs } from '../components/styles';
import { CHECKS, answeredCount, attempts, flowReducer, initFlow } from '../components/flowState';
import { useAssessment } from '../hooks/useVideoassessment';
import { videoassessmentRemote } from '../services/videoassessmentRemote';
import { C } from '../theme';
import type { Assessment, VideoassessmentStackParamList } from '../types';

type Nav = NativeStackNavigationProp<VideoassessmentStackParamList, 'VideoAssessmentFlow'>;

const Flow = ({ assessment, testId }: { assessment: Assessment; testId?: number }): JSX.Element => {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const [s, dispatch] = useReducer(flowReducer, assessment, initFlow);

  const checkTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const viewRef = useRef(s.view);
  useEffect(() => {
    viewRef.current = s.view;
  }, [s.view]);

  // ── Real-API telemetry (the "no-camera" endpoints). Fire-and-forget, ONLY for real tests
  // (testId present) — purely additive, never affects the simulated flow. The record/upload/
  // face-enroll calls stay dormant until the camera lands.
  const curQid = assessment.questions[s.idx]?.qid;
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

  // §3 recordProctorAction — app backgrounded while recording = a tab/app switch.
  useEffect(() => {
    if (testId == null) return undefined;
    const evId = assessment.proctoringEvents?.tabHidden ?? null;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' || viewRef.current !== 'record') return;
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
  }, [testId, assessment]);

  const clearCheckTimers = useCallback(() => {
    checkTimers.current.forEach(clearTimeout);
    checkTimers.current = [];
  }, []);

  // startChecks() — stagger each readiness check from pending → checking → pass
  // (speaker goes to 'action' so the student runs the sound test).
  const runChecks = useCallback(() => {
    clearCheckTimers();
    dispatch({ type: 'resetChecks' });
    CHECKS.forEach((c, i) => {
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
            dispatch({
              type: 'setCheck',
              key: c.key,
              status: c.key === 'speaker' ? 'action' : 'pass',
            });
            if (i === CHECKS.length - 1) dispatch({ type: 'checkRunning', v: false });
          },
          360 * i + 1050,
        ),
      );
    });
  }, [clearCheckTimers]);

  useEffect(() => clearCheckTimers, [clearCheckTimers]);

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
      if (s.fs) return (dispatch({ type: 'setFs', v: false }), true);
      if (s.view === 'check') return (dispatch({ type: 'setView', v: 'instructions' }), true);
      if (s.view === 'record') return (dispatch({ type: 'setSheet', which: 'end', v: true }), true);
      return false;
    });
    return () => sub.remove();
  }, [s.qpeek, s.submitOpen, s.endOpen, s.qnavOpen, s.fs, s.view]);

  const goDone = useCallback(() => {
    dispatch({ type: 'setSheet', which: 'submit', v: false });
    dispatch({ type: 'setSheet', which: 'end', v: false });
    dispatch({ type: 'setFs', v: false });
    dispatch({ type: 'setView', v: 'done' });
    // §4 testSubmission — finalize the whole test (real tests only).
    if (testId != null)
      void videoassessmentRemote
        .submitTest({ questionnaire_id: testId, test_submission_type: 1 })
        .catch(() => {});
  }, [testId]);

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
    onPlay: () => showToast('Playback is simulated in this demo'),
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
              setTimeout(() => {
                dispatch({ type: 'speakerPlaying', v: false });
                dispatch({ type: 'setCheck', key: 'speaker', status: 'pass' });
              }, 1300);
            },
            retry: (key) => {
              dispatch({ type: 'setCheck', key, status: 'checking' });
              setTimeout(() => dispatch({ type: 'setCheck', key, status: 'pass' }), 800);
            },
            rerun: runChecks,
            startAssess: () => {
              const allPass = CHECKS.every((c) => s.checks[c.key] === 'pass');
              if (s.testDone && allPass) dispatch({ type: 'startAssessment' });
            },
          }}
        />
      ) : s.view === 'record' ? (
        s.fs ? (
          <RecordFS
            assessment={assessment}
            s={s}
            topInset={insets.top}
            bottomInset={insets.bottom}
            actions={recActions}
          />
        ) : (
          <Record
            assessment={assessment}
            s={s}
            topInset={insets.top}
            bottomInset={insets.bottom}
            actions={recActions}
            testId={testId}
          />
        )
      ) : (
        <Done
          assessment={assessment}
          answered={answeredCount(s)}
          topInset={insets.top}
          onExit={exit}
          onResults={() => nav.navigate('VideoAssessmentResults', { testId })}
        />
      )}
    </View>
  );
};

export const AssessmentFlowScreen = (): JSX.Element => {
  const route = useRoute<RouteProp<VideoassessmentStackParamList, 'VideoAssessmentFlow'>>();
  const { data, isPending } = useAssessment(route.params?.testId);
  const insets = useSafeAreaInsets();
  if (isPending || !data) {
    return (
      <View style={[vs.screen, { paddingTop: insets.top }]}>
        <Loader label="Loading assessment…" color={C.primary} />
      </View>
    );
  }
  return <Flow assessment={data} testId={route.params?.testId} />;
};
