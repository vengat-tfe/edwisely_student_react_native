// Self-learning VIDEO-ANSWER player (handoff §11.5).
//   1. Device check — camera + microphone permission, a live front-camera preview, a sample clip
//      played back to hear the microphone, and on-device face detection (@core/faceproctor) that
//      only passes with one face, centred and lit well enough (ISS_080).
//      It runs BEFORE startAttempt, so backing out of it never uses an open (the 3rd open submits
//      the attempt — ISS_047). Passing it opens the attempt and starts the held timer (heartbeat
//      begin:true, handoff §10.3).
//   2. Per question — a prep countdown (`prep_sec`, "Start now" skips), then recording starts on
//      its own; the student can stop only after `min_sec`; it stops itself at `max_sec`.
//   3. Each take uploads through the presigned multipart flow as `video_take`; complete() selects
//      it. Up to `takes` per question ("Record again (k left)"); any earlier take can be selected.
//   4. Any submit — manual, time-up or a proctoring limit — first stops a take being recorded and
//      waits for it to upload (useSLAttempt's finalize step), so the answer isn't lost. Near the
//      deadline a running take stops on its own, leaving time for the upload before time is up.
//      Offline, an upload pauses until the connection is back.
//
//   5. While answering, the same detection warns as soon as the face leaves the centre, the frame
//      is too dark, or someone else is in it (ISS_082).
//
// ⚠️ PLATFORM: iOS records QuickTime (.mov) via VisionCamera, Android records MP4. The backend
// accepts only webm/mp4 takes, so both upload as `take.mp4` / video/mp4 — the iOS container
// compatibility is the open backend question (handoff open question 9).
// ⚠️ PLATFORM: both — ML Kit face detection runs on iOS and Android devices. iOS simulator builds
// (FACE_PROCTOR=0) get the no-op camera, so the camera check can't pass there; test on a phone.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import { useVideoPlayer, VideoView } from 'expo-video';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';
import {
  DEFAULT_FACE_PROCTOR_CONFIG,
  FaceProctorCamera,
  type FaceMetrics,
} from '@core/faceproctor';

import { Icon } from '../Icons';
import { useSLAttempt } from '../hooks/useSLAttempt';
import { fmtClock } from '../selflearn/flow';
import type { SLFileView, SLQuestion } from '../selflearn/types';
import { selfLearnApi, slErrorMessage } from '../services/selfLearnApi';
import { slUpload } from '../services/slUpload';
import { FONTS, ST, T, type Tone } from '../theme';
import { SLAttemptFrame, SLSubmitSheet } from './SLAttemptFrame';
import { mBody, mk, SLButton, SLGhost, SLStepIcon, slStyles } from './SLAtoms';
import { SLRich } from './SLRich';

type Stage = 'check' | 'ready' | 'prep' | 'recording' | 'uploading';

/** Stop a running take this many seconds before the deadline so it can still upload. */
const DEADLINE_STOP_SEC = 15;

/** Plays a sample clip or an uploaded take. `onPlayed` fires once playback has actually run. */
const ClipPlayer = ({ uri, onPlayed }: { uri: string; onPlayed?: () => void }): JSX.Element => {
  const player = useVideoPlayer(uri);
  const playedRef = useRef(onPlayed);
  playedRef.current = onPlayed;
  useEffect(() => {
    const sub = player.addListener('playingChange', (e) => {
      if (e.isPlaying) playedRef.current?.();
    });
    return () => sub.remove();
  }, [player]);
  return <VideoView player={player} style={styles.clip} nativeControls contentFit="contain" />;
};

/** A sample shorter than this has nothing to hear (ISS_081). */
const MIN_CLIP_SEC = 2;

/** What face detection sees right now (ISS_080 / ISS_082). */
type Framing = 'none' | 'many' | 'dark' | 'off' | 'ok';
const framingOf = (m: FaceMetrics): Framing =>
  m.faceCount === 0
    ? 'none'
    : m.faceCount > 1
      ? 'many'
      : m.brightness != null && m.brightness < DEFAULT_FACE_PROCTOR_CONFIG.minBrightness
        ? 'dark'
        : m.offCentre != null && m.offCentre > DEFAULT_FACE_PROCTOR_CONFIG.centreTolerance
          ? 'off'
          : 'ok';
const FRAMING_TEXT: Record<Framing, string> = {
  none: 'We can’t see your face. Sit facing the camera.',
  many: 'Only you should be in the frame.',
  dark: 'It’s too dark. Move somewhere brighter.',
  off: 'Move so your face is in the centre of the frame.',
  ok: 'Your face is centred and clearly lit.',
};
/** A reading must hold this long before the shown state changes, so it doesn't flicker. */
const FRAMING_HOLD_MS = 1000;
/** If a stop never produces a file (the take never started), give up waiting after this. */
const STOP_GIVE_UP_MS = 5000;

export const SLVideoPlayer = ({
  blockId,
  graded,
  tone,
  insets,
  kicker,
  title,
  onSubmitted,
  onClose,
  onSkipped,
}: {
  blockId: number;
  graded: boolean;
  tone: Tone;
  insets: EdgeInsets;
  kicker: string;
  title: string;
  onSubmitted: (attemptId: number) => void;
  onClose: () => void;
  /** Catch-up practice with no questions (`no_questions`): it counts as done — go on. */
  onSkipped?: () => void;
}): JSX.Element => {
  const A = useSLAttempt(blockId, onSubmitted, { deferStart: true });
  const questions: SLQuestion[] = A.payload?.questions ?? [];
  const [camPerm, askCam, getCam] = useCameraPermissions();
  const [micPerm, askMic, getMic] = useMicrophonePermissions();
  // Back from Settings: re-read what was granted there.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      void getCam();
      void getMic();
    });
    return () => sub.remove();
  }, [getCam, getMic]);
  const [camReady, setCamReady] = useState(false);
  const [stage, setStage] = useState<Stage>('check');
  const [i, setI] = useState(0);
  const [count, setCount] = useState(0); // prep countdown / recording elapsed
  const [takesOf, setTakesOf] = useState<Record<number, SLFileView[]>>({});
  const [sheet, setSheet] = useState(false);
  const [progress, setProgress] = useState(0);
  const [waiting, setWaiting] = useState(false);
  // Device check: the sample clip and the student's own confirmations.
  const [clipUri, setClipUri] = useState<string | null>(null);
  const [clipRec, setClipRec] = useState(false);
  const [heard, setHeard] = useState(false);
  const [clipSec, setClipSec] = useState(0);
  const [clipPlayed, setClipPlayed] = useState(false);
  const [framing, setFraming] = useState<Framing | null>(null);
  const framingRef = useRef<{ f: Framing; since: number } | null>(null);
  const [playing, setPlaying] = useState<number | null>(null); // the take being played back
  // VisionCamera records through a prop (FaceProctorCamera `recording`), not a promise: recRef
  // holds the pending recording so record → stop → file still reads as one await.
  const [recOn, setRecOn] = useState(false);
  const recRef = useRef<{
    resolve: (uri: string | null) => void;
    reject: (e: unknown) => void;
    timers: ReturnType<typeof setTimeout>[];
  } | null>(null);
  const startedAtRef = useRef(0);
  // The take in flight (recording → upload); a submit awaits it. stageRef mirrors `stage` for it.
  const takeRef = useRef<Promise<void> | null>(null);
  const stageRef = useRef<Stage>(stage);
  stageRef.current = stage;
  const q = questions[i];
  const rec = q?.recording ?? {};
  const prepSec = rec.prep_sec ?? 30;
  const minSec = rec.min_sec ?? 10;
  const maxSec = rec.max_sec ?? 180;
  const maxTakes = rec.takes ?? 2;

  const takesFor = (qq: SLQuestion): SLFileView[] =>
    takesOf[qq.id] ??
    (A.payload?.answers.find((a) => a.pl_question_id === qq.id)?.files ?? []).filter(
      (f) => f.kind === 'video_take',
    );
  const takes = q ? takesFor(q) : [];
  const left = Math.max(0, maxTakes - takes.length);
  const camOk = !!camPerm?.granted && camReady;
  // Detected, not self-confirmed (ISS_080).
  const lightOk = framing === 'ok';
  const checksOk = camOk && !!micPerm?.granted && heard && lightOk;

  // Every detection sample (~0.7 s). The first one also proves the camera is live.
  const onFaceMetrics = useCallback((m: FaceMetrics): void => {
    setCamReady(true);
    const f = framingOf(m);
    const now = Date.now();
    const cur = framingRef.current;
    if (!cur || cur.f !== f) framingRef.current = { f, since: now };
    const held = framingRef.current as { f: Framing; since: number };
    setFraming((prev) => (prev == null || now - held.since >= FRAMING_HOLD_MS ? f : prev));
  }, []);

  const settleRec = (fn: (r: NonNullable<typeof recRef.current>) => void): void => {
    const r = recRef.current;
    if (!r) return;
    recRef.current = null;
    r.timers.forEach(clearTimeout);
    fn(r);
  };
  /** Record until stopRec() or `maxSecs`; resolves with the file uri (null if nothing recorded). */
  const startRec = (maxSecs: number): Promise<string | null> =>
    new Promise((resolve, reject) => {
      settleRec((r) => r.resolve(null));
      recRef.current = { resolve, reject, timers: [setTimeout(() => stopRec(), maxSecs * 1000)] };
      setRecOn(true);
    });
  const stopRec = (): void => {
    setRecOn(false);
    const r = recRef.current;
    if (r) r.timers.push(setTimeout(() => settleRec((x) => x.resolve(null)), STOP_GIVE_UP_MS));
  };
  const onRecordingFinished = useCallback((video: { path: string }): void => {
    const uri = video.path.startsWith('file://') ? video.path : `file://${video.path}`;
    settleRec((r) => r.resolve(uri));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const onRecordingError = useCallback((e: unknown): void => {
    setRecOn(false);
    settleRec((r) => r.reject(e));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ask for both permissions once the check opens.
  useEffect(() => {
    void A.ignoreAway(async () => {
      if (camPerm && !camPerm.granted && camPerm.canAskAgain) await askCam();
      if (micPerm && !micPerm.granted && micPerm.canAskAgain) await askMic();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camPerm?.granted, micPerm?.granted]);

  // The attempt is open (also after "Continue here"): start the held timer, go to the questions.
  useEffect(() => {
    if (A.phase !== 'running' || stage !== 'check') return;
    void A.beginTimer();
    // The preview remounts inside the question view — wait for its first detection sample.
    setCamReady(false);
    setStage('ready');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [A.phase, stage]);

  // The question on screen gets the time spent on it (§10.5).
  useEffect(() => {
    if (q && stage !== 'check') A.showQuestion(q.id);
    setPlaying(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q?.id, stage === 'check']);

  // Prep countdown → recording starts on its own; recording clock.
  useEffect(() => {
    if (stage !== 'prep' && stage !== 'recording') return undefined;
    const id = setInterval(() => setCount((c) => (stage === 'prep' ? c - 1 : c + 1)), 1000);
    return () => clearInterval(id);
  }, [stage]);
  useEffect(() => {
    if (stage === 'prep' && count <= 0) void record();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, count]);

  // Every submit (manual, time-up, proctoring) stops a running take and waits for its upload.
  useEffect(() => {
    A.setFinalize(async () => {
      if (stageRef.current === 'prep') setStage('ready');
      if (stageRef.current === 'recording') stopRec();
      if (takeRef.current) await takeRef.current;
    });
    return () => A.setFinalize(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Close to the deadline, stop a running take (even under min_sec) so it uploads in time.
  useEffect(() => {
    if (stage === 'recording' && A.remaining != null && A.remaining <= DEADLINE_STOP_SEC) stopRec();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, A.remaining]);

  const recordClip = async (): Promise<void> => {
    if (!camReady || clipRec) return;
    setClipRec(true);
    setClipUri(null);
    setHeard(false);
    setClipPlayed(false);
    const startedAt = Date.now();
    try {
      const uri = await startRec(10);
      setClipSec((Date.now() - startedAt) / 1000);
      if (uri) setClipUri(uri);
    } catch (e) {
      A.setError(slErrorMessage(e, 'Couldn’t record a sample. Try again.'));
    } finally {
      setClipRec(false);
    }
  };
  const startPrep = (): void => {
    setCount(prepSec);
    setStage('prep');
  };

  const record = (): Promise<void> => {
    const run = recordAndUpload().finally(() => {
      if (takeRef.current === run) takeRef.current = null;
    });
    takeRef.current = run;
    return run;
  };
  const recordAndUpload = async (): Promise<void> => {
    if (!camReady || !q) return;
    setCount(0);
    setStage('recording');
    startedAtRef.current = Date.now();
    try {
      const uri = await startRec(maxSec);
      const duration = (Date.now() - startedAtRef.current) / 1000;
      if (!uri) {
        setStage('ready');
        return;
      }
      await upload(uri, duration);
    } catch (e) {
      A.setError(slErrorMessage(e, 'Recording failed. Try again.'));
      setStage('ready');
    }
  };
  const stop = (): void => {
    if (count < minSec) return;
    stopRec();
  };

  const upload = async (uri: string, duration: number): Promise<void> => {
    const ref = A.getRef();
    if (!ref || !q) return;
    setStage('uploading');
    setProgress(0);
    try {
      const fv = await slUpload(ref, {
        plQuestionId: q.id,
        kind: 'video_take',
        uri,
        name: 'take.mp4',
        mime: 'video/mp4',
        durationSec: Math.round(duration * 10) / 10,
        timeSpentSec: A.takeTime(),
        onProgress: (sent, total) => setProgress(total ? sent / total : 0),
        onWaiting: setWaiting,
      });
      const qid = q.id;
      setTakesOf((m) => ({
        ...m,
        [qid]: [
          ...takesFor(q).map((t) => ({ ...t, is_selected: false })),
          { ...fv, is_selected: true },
        ],
      }));
    } catch (e) {
      if (!A.guard(e))
        A.setError(
          slErrorMessage(e, 'Your take didn’t upload. Check your connection and record again.'),
        );
    } finally {
      setStage('ready');
    }
  };

  const selectTake = async (f: SLFileView): Promise<void> => {
    if (!q || f.is_selected) return;
    try {
      await selfLearnApi.uploadSelectTake(f.file_id, A.takeTime());
      const qid = q.id;
      setTakesOf((m) => ({
        ...m,
        [qid]: takesFor(q).map((t) => ({ ...t, is_selected: t.file_id === f.file_id })),
      }));
    } catch (e) {
      if (!A.guard(e)) A.setError(slErrorMessage(e));
    }
  };

  const camera = (
    <View style={styles.camWrap}>
      {camPerm?.granted ? (
        <FaceProctorCamera
          active
          recording={recOn}
          onFaceMetrics={onFaceMetrics}
          onRecordingFinished={onRecordingFinished}
          onRecordingError={onRecordingError}
        />
      ) : (
        <View style={styles.camOff}>
          <Icon.video size={26} color="#fff" />
        </View>
      )}
      {stage === 'recording' ? (
        <View style={styles.recBadge}>
          <View style={styles.recDot} />
          <Text style={styles.recText}>
            {fmtClock(count)} / {fmtClock(maxSec)}
          </Text>
        </View>
      ) : null}
      {/* Centring guide: green once detection sees one face, centred and lit. */}
      {camReady && stage === 'check' ? (
        <View
          pointerEvents="none"
          style={[styles.guide, { borderColor: lightOk ? ST.success : 'rgba(255,255,255,0.75)' }]}
        />
      ) : null}
      {/* Warn the moment the face leaves the frame while answering (ISS_082). */}
      {camReady && stage !== 'check' && framing && framing !== 'ok' ? (
        <View style={styles.faceWarn}>
          <Icon.alert size={13} color="#fff" />
          <Text style={styles.faceWarnText}>{FRAMING_TEXT[framing]}</Text>
        </View>
      ) : null}
      {stage === 'prep' ? (
        <View style={styles.prep}>
          <Text style={styles.prepNum}>{count}</Text>
          <Text style={styles.prepText}>Recording starts automatically</Text>
        </View>
      ) : null}
    </View>
  );

  let body: JSX.Element;
  let foot: JSX.Element | null;
  if (stage === 'check') {
    const row = (ok: boolean, label: string): JSX.Element => (
      <View style={styles.checkRow}>
        <SLStepIcon state={ok ? 'done' : 'todo'} tone={tone} size={18} />
        <Text style={[mBody(12.5), { color: T.ink, flex: 1 }]}>{label}</Text>
      </View>
    );
    body = (
      <ScrollView contentContainerStyle={styles.body}>
        {camera}
        <View style={slStyles.card}>
          <Text style={mk(T.muted)}>Device check</Text>
          {row(camOk, 'Camera connected')}
          {row(!!micPerm?.granted, 'Microphone allowed')}
          {row(heard, 'Sample clip: you heard yourself on playback')}
          {row(lightOk, 'Good light, with your face in the centre of the frame')}
          {!camPerm?.granted || !micPerm?.granted ? (
            <Text style={[mBody(12), { marginTop: 6 }]}>
              Allow camera and microphone access to record your answers. If you denied it earlier,
              enable it in your phone’s settings.
            </Text>
          ) : null}
          <Text style={[mBody(12), { marginTop: 6 }]}>
            The timer starts after this check. Leaving here doesn’t use an open or an attempt.
          </Text>
        </View>
        <View style={[slStyles.card, { gap: 8 }]}>
          <Text style={mk(T.muted)}>Test your microphone</Text>
          <Text style={mBody(12)}>
            Record a short clip (up to 10 seconds), then play it back to check you can hear
            yourself.
          </Text>
          <SLGhost
            label={clipRec ? 'Stop recording' : clipUri ? 'Record again' : 'Record a sample clip'}
            h={38}
            fs={12.5}
            leading={Icon.video}
            disabled={!camOk || !micPerm?.granted}
            onPress={() => (clipRec ? stopRec() : void recordClip())}
          />
          {clipUri && clipSec < MIN_CLIP_SEC ? (
            <Text style={[mBody(12), { color: ST.danger }]}>
              That clip was too short to hear anything. Record at least {MIN_CLIP_SEC} seconds.
            </Text>
          ) : clipUri ? (
            <>
              <ClipPlayer uri={clipUri} onPlayed={() => setClipPlayed(true)} />
              {/* Only after the clip has actually been played back (ISS_081). */}
              <SLGhost
                label={
                  heard
                    ? 'You heard yourself ✓'
                    : clipPlayed
                      ? 'Yes, I heard myself'
                      : 'Play the clip first'
                }
                h={38}
                fs={12.5}
                disabled={!clipPlayed}
                onPress={() => setHeard(true)}
              />
            </>
          ) : null}
        </View>
        <View style={[slStyles.card, { gap: 8 }]}>
          <Text style={mk(T.muted)}>Light and framing</Text>
          {/* Checked by face detection — no self-confirm button to tap through (ISS_080). */}
          <Text style={[mBody(12.5), { color: lightOk ? ST.success : T.ink }]}>
            {!camOk
              ? 'Waiting for the camera…'
              : framing
                ? FRAMING_TEXT[framing]
                : 'Checking your face…'}
          </Text>
          <Text style={mBody(12)}>
            Keep your face inside the circle, in good light, until this turns green.
          </Text>
        </View>
      </ScrollView>
    );
    foot = (
      <>
        {!camPerm?.granted || !micPerm?.granted ? (
          <SLGhost
            label={
              camPerm?.canAskAgain === false || micPerm?.canAskAgain === false
                ? 'Open settings'
                : 'Allow access'
            }
            onPress={() =>
              void A.ignoreAway(async () => {
                // Once denied, the OS won't ask again — only Settings can grant it (ISS_078).
                if (camPerm?.canAskAgain === false || micPerm?.canAskAgain === false) {
                  await Linking.openSettings();
                  return;
                }
                const c = await askCam();
                const m = await askMic();
                if (!c.granted && !c.canAskAgain) await Linking.openSettings();
                else if (!m.granted && !m.canAskAgain) await Linking.openSettings();
              })
            }
          />
        ) : null}
        <SLButton
          label={checksOk ? 'Start' : 'Complete the checks to continue'}
          color={tone.solid}
          disabled={!checksOk || clipRec}
          onPress={A.begin}
          style={{ flex: 1 }}
        />
      </>
    );
  } else if (!q) {
    body = (
      <View style={{ padding: 16 }}>
        <Text style={mBody()}>No questions in this set.</Text>
      </View>
    );
    foot = null;
  } else {
    body = (
      <ScrollView contentContainerStyle={styles.body}>
        {/* Camera first: a long question must never push the live preview off screen (ISS_032). */}
        {camera}
        <Text style={mk(T.mutedSoft)}>
          Question {i + 1} of {questions.length}
        </Text>
        <SLRich html={q.text} style={styles.q} background={T.bg} />
        {q.instructions ? (
          <SLRich html={q.instructions} style={mBody(12)} background={T.bg} />
        ) : null}
        {/* How this question works, before the first take (ISS_048). */}
        <Text style={mBody(12)}>
          {takes.length} of {maxTakes} {maxTakes === 1 ? 'take' : 'takes'} used. {fmtClock(prepSec)}{' '}
          to prepare, then record for {fmtClock(minSec)} to {fmtClock(maxSec)}. The selected take is
          the one that gets graded.
        </Text>
        {stage === 'uploading' ? (
          <View style={[slStyles.card, { flexDirection: 'row', gap: 10, alignItems: 'center' }]}>
            <ActivityIndicator color={tone.solid} />
            <Text style={[mBody(12), { flex: 1 }]}>
              {waiting
                ? 'You’re offline. Your take is saved on this device and will upload when you reconnect.'
                : `Saving your take… ${Math.round(progress * 100)}%`}
            </Text>
          </View>
        ) : null}
        {takes.length ? (
          <View style={slStyles.card}>
            <Text style={mk(T.muted)}>Your takes</Text>
            {takes.map((t, k) => (
              <View key={t.file_id}>
                <Touchable
                  accessibilityLabel={`Take ${k + 1}`}
                  onPress={() => void selectTake(t)}
                  style={styles.takeRow}
                >
                  <SLStepIcon state={t.is_selected ? 'done' : 'todo'} tone={tone} size={18} />
                  <Text style={[mBody(12.5), { color: T.ink, flex: 1 }]}>
                    Take {t.take_no ?? k + 1}
                    {t.duration_sec ? ` · ${fmtClock(t.duration_sec)}` : ''}
                  </Text>
                  {t.url ? (
                    <Touchable
                      accessibilityLabel={`Play take ${k + 1}`}
                      onPress={() => setPlaying((v) => (v === t.file_id ? null : t.file_id))}
                      style={styles.play}
                    >
                      <Icon.play size={12} color={T.ink} />
                      <Text style={styles.playText}>{playing === t.file_id ? 'Hide' : 'Play'}</Text>
                    </Touchable>
                  ) : null}
                  <Text style={mk(t.is_selected ? ST.success : T.mutedSoft)}>
                    {t.is_selected ? 'Selected' : 'Use this'}
                  </Text>
                </Touchable>
                {playing === t.file_id && t.url ? <ClipPlayer uri={t.url} /> : null}
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    );
    const last = i === questions.length - 1;
    foot =
      stage === 'prep' ? (
        <SLButton
          label="Start now"
          color={ST.danger}
          onPress={() => void record()}
          style={{ flex: 1 }}
        />
      ) : stage === 'recording' ? (
        <SLButton
          label={
            count < minSec
              ? `Record at least ${fmtClock(minSec)} before stopping`
              : 'Stop recording'
          }
          color={ST.danger}
          disabled={count < minSec}
          onPress={stop}
          style={{ flex: 1 }}
        />
      ) : (
        <>
          {left > 0 ? (
            <SLGhost
              label={takes.length ? `Record again (${left} left)` : 'Record'}
              disabled={stage === 'uploading' || !camReady}
              onPress={startPrep}
            />
          ) : (
            <Text style={[mBody(12), { flex: 1 }]}>No takes left</Text>
          )}
          {last ? (
            <SLButton
              label="Submit"
              color={tone.solid}
              disabled={stage === 'uploading'}
              onPress={() => setSheet(true)}
              style={{ flex: 1 }}
            />
          ) : (
            <SLButton
              label="Next question"
              color={tone.solid}
              arrow
              disabled={stage === 'uploading'}
              onPress={() => setI(i + 1)}
              style={{ flex: 1 }}
            />
          )}
        </>
      );
  }

  const answered = questions.filter((qq) => takesFor(qq).length > 0).length;
  return (
    <SLAttemptFrame
      A={A}
      onSkipped={onSkipped}
      tone={tone}
      insets={insets}
      kicker={kicker}
      title={title}
      graded={graded}
      onClose={() => {
        if (stage === 'recording') stopRec();
        onClose();
      }}
      body={body}
      foot={foot}
      sheets={
        sheet ? (
          <SLSubmitSheet
            title="Submit your answers?"
            sub="You can’t record again after submitting."
            insets={insets}
            tone={tone}
            onCancel={() => setSheet(false)}
            onSubmit={() => {
              setSheet(false);
              void A.submit();
            }}
          >
            <Text style={mBody()}>
              Recorded {answered} of {questions.length}. Your selected take for each question is
              what gets evaluated.
            </Text>
          </SLSubmitSheet>
        ) : null
      }
    />
  );
};

const styles = StyleSheet.create({
  body: { padding: 14, gap: 12 },
  q: { fontSize: 15, lineHeight: 22, fontFamily: FONTS.sansSemibold, color: T.ink },
  camWrap: {
    // Capped height + 3:4 → narrower than the screen on tall phones; keep it centred.
    alignSelf: 'center',
    width: '100%',
    aspectRatio: 3 / 4,
    maxHeight: 320,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#1E2230',
  },
  camOff: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  // Oval in the middle of the preview: where the face should sit.
  guide: {
    position: 'absolute',
    alignSelf: 'center',
    top: '18%',
    width: '52%',
    aspectRatio: 3 / 4,
    borderRadius: 999,
    borderWidth: 2,
    borderStyle: 'dashed',
  },
  faceWarn: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(200,40,40,0.88)',
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  faceWarnText: { flex: 1, color: '#fff', fontFamily: FONTS.sansSemibold, fontSize: 12 },
  recBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  recDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: ST.danger },
  recText: { color: '#fff', fontFamily: FONTS.monoBold, fontSize: 12 },
  prep: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  prepNum: { color: '#fff', fontFamily: FONTS.monoBold, fontSize: 44 },
  prepText: { color: '#fff', fontFamily: FONTS.sansSemibold, fontSize: 13 },
  clip: { width: '100%', height: 200, borderRadius: 12, backgroundColor: '#000' },
  play: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 26,
    paddingHorizontal: 8,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: T.line,
  },
  playText: { fontSize: 11, fontFamily: FONTS.sansSemibold, color: T.ink },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 6 },
  takeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
});
