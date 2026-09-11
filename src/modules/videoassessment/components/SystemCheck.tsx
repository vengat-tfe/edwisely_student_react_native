// System-check view — a practice camera/mic clip (TestClip) plus four animated
// readiness checks, then "Start the assessment". 1:1 with the prototype's
// SystemCheck() + TestClip().
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';
import { useVideoPlayer, VideoView } from 'expo-video';

import {
  DEFAULT_FACE_PROCTOR_CONFIG,
  FaceProctorCamera,
  type FaceMetrics,
  type FaceProctorCameraHandle,
} from '@core/faceproctor';

import type { FileRef } from '../apiTypes';
import { videoassessmentRemote } from '../services/videoassessmentRemote';
import { C, F } from '../theme';
import type { Assessment } from '../types';
import { CHECKS, mmss, type CheckKey, type CheckStatus, type FlowState } from './flowState';
import { Icon } from './Icon';
import { CameraGradient, Card, CardEyebrow, Chip } from './ui';
import { DarkPill, MicMeter, RecBadge, SilhGlow, Spin, Waveform } from './mediaBits';
import { vs } from './styles';

/** Live framing guidance shown over the preview. Undebounced on purpose: this is coaching,
 *  not violation logging — the student needs it to track their movement in real time. */
interface FaceHint {
  label: string;
  ok: boolean;
}

const hintFor = (m: FaceMetrics): FaceHint => {
  if (m.brightness != null && m.brightness < DEFAULT_FACE_PROCTOR_CONFIG.minBrightness)
    return { label: 'Too dark — move to brighter light', ok: false };
  if (m.faceCount === 0) return { label: 'Your face is not visible', ok: false };
  if (m.faceCount > 1) return { label: 'More than one face in frame', ok: false };
  if ((m.offCentre ?? 0) > DEFAULT_FACE_PROCTOR_CONFIG.centreTolerance)
    return { label: 'Stay centred in frame', ok: false };
  return { label: 'Face centred', ok: true };
};

interface Actions {
  onBack: () => void;
  pracRec: () => void;
  pracStop: () => void;
  pracPlay: () => void;
  pracAgain: () => void;
  speakerTest: () => void;
  retry: (key: CheckKey) => void;
  rerun: () => void;
  startAssess: () => void;
  /** live, undebounced camera reading (count + centring) — drives the 'face' readiness
   *  check AND the on-screen framing guidance. */
  onFaceMetrics: (metrics: FaceMetrics) => void;
  /** camera/mic could not start (permission denied / no device). */
  onCameraUnavailable: () => void;
}

const ctlBtn = (
  primary: boolean,
  label: string,
  icon: JSX.Element,
  onPress: () => void,
  tone?: string,
  disabled?: boolean,
): JSX.Element => (
  <Touchable
    onPress={disabled ? () => {} : onPress}
    disabled={disabled}
    style={{
      flex: 1,
      height: 38,
      borderRadius: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      opacity: disabled ? 0.55 : 1,
      backgroundColor: primary ? C.primary : C.surface,
      borderWidth: primary ? 0 : 1,
      borderColor: tone ?? C.line,
    }}
  >
    {icon}
    <Text
      style={{ fontFamily: F.sans600, fontSize: 13, color: primary ? '#fff' : (tone ?? C.ink) }}
    >
      {label}
    </Text>
  </Touchable>
);

const TestClip = ({
  s,
  a,
  testId,
  cameraRequired = true,
}: {
  s: FlowState;
  a: Actions;
  /** Real test id — drives the §1 postFacialFeatures capture below (real tests only). */
  testId?: number;
  /** getTest.proctoring.camera_required — Open book has no face monitoring, so the capture
   *  below never fires. */
  cameraRequired?: boolean;
}): JSX.Element => {
  const p = s.practice;
  const faceOk = s.checks.face === 'pass';
  // The live camera is producing frames once onFaceMetrics has fired at least once.
  const [cameraLive, setCameraLive] = useState(false);
  const [faceHint, setFaceHint] = useState<FaceHint | null>(null);
  // The REAL recorded test clip. Before this, "play" only animated a progress bar — nothing
  // was ever captured, so a student could not actually verify their camera and mic.
  const [clipUri, setClipUri] = useState<string | null>(null);
  const player = useVideoPlayer(clipUri, (pl) => {
    pl.loop = false;
  });
  // Drive the player from the practice stage: play from the top on entry, pause on leaving so
  // a backgrounded screen never keeps audio running.
  useEffect(() => {
    if (p.stage === 'playing' && clipUri) {
      player.currentTime = 0;
      player.play();
    } else {
      player.pause();
    }
  }, [p.stage, clipUri, player]);
  let cam: JSX.Element;
  let ctrl: JSX.Element;

  // §1 postFacialFeatures — one capture at system-check, per the doc's "call at system-check
  // and while recording". Fires once, the first time the 'face' readiness check passes — not
  // on every render. Best-effort: a failed capture/upload never blocks system-check itself.
  const camHandleRef = useRef<FaceProctorCameraHandle>(null);
  const capturedRef = useRef(false);
  useEffect(() => {
    if (!faceOk || capturedRef.current || testId == null || !cameraRequired) return;
    capturedRef.current = true;
    void (async () => {
      const photo = await camHandleRef.current?.takePhoto();
      if (!photo) return;
      const screenshot: FileRef = {
        uri: `file://${photo.path}`,
        type: 'image/jpeg',
        name: 'screenshot.jpg',
      };
      await videoassessmentRemote.postFacialFeatures(testId, screenshot);
    })().catch(() => {});
  }, [faceOk, testId, cameraRequired]);

  if (p.stage === 'idle') {
    cam = (
      <>
        {!cameraLive ? (
          <View style={{ alignItems: 'center', gap: 7 }}>
            <Icon name="user" size={42} color="rgba(255,255,255,0.4)" />
            <Text
              style={{ fontFamily: F.mono400, fontSize: 10.5, color: 'rgba(255,255,255,0.55)' }}
            >
              Starting camera…
            </Text>
          </View>
        ) : null}
        <View style={vs.faceOvalWrap} pointerEvents="none">
          <View style={[vs.faceOval, faceOk && vs.faceOvalOk]} />
        </View>
        {cameraLive && faceHint ? (
          <View style={{ position: 'absolute', bottom: 9, alignSelf: 'center' }}>
            <DarkPill label={faceHint.label} icon={faceHint.ok ? 'check' : 'user'} iconSize={11} />
          </View>
        ) : null}
      </>
    );
    ctrl = ctlBtn(
      true,
      cameraLive ? 'Record test clip' : 'Starting camera…',
      <Icon name="video" size={14} color="#fff" />,
      a.pracRec,
      undefined,
      !cameraLive,
    );
  } else if (p.stage === 'recording') {
    cam = (
      <>
        <RecBadge label={mmss(p.elapsed)} />
        <View style={{ position: 'absolute', top: 9, right: 9 }}>
          <DarkPill icon="mic">
            <MicMeter />
          </DarkPill>
        </View>
        {!cameraLive ? <SilhGlow /> : null}
        <Waveform bars={26} />
      </>
    );
    ctrl = ctlBtn(
      false,
      'Stop',
      <Icon name="x" size={13} color={C.danger} />,
      a.pracStop,
      C.danger,
    );
  } else if (p.stage === 'playing') {
    cam = (
      <>
        {clipUri ? (
          <VideoView
            player={player}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            nativeControls={false}
          />
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <Icon name="play" size={14} color="#fff" />
          <Text style={{ fontFamily: F.mono400, fontSize: 11, color: '#fff' }}>Playing back…</Text>
        </View>
        <View style={vs.playbar}>
          <View style={[vs.playbarFill, { width: `${p.playPct}%` }]} />
        </View>
      </>
    );
    ctrl = ctlBtn(false, 'Record again', <Icon name="redo" size={13} color={C.ink} />, a.pracAgain);
  } else {
    cam = (
      <>
        <Touchable style={vs.play} onPress={a.pracPlay}>
          <Icon name="play" size={20} color={C.primary} />
        </Touchable>
        <View style={{ position: 'absolute', bottom: 9, left: 10 }}>
          <DarkPill label={`Test clip · ${mmss(p.elapsed)}`} />
        </View>
      </>
    );
    ctrl = (
      <>
        {ctlBtn(false, 'Play', <Icon name="play" size={13} color={C.primary} />, a.pracPlay)}
        {ctlBtn(false, 'Record again', <Icon name="redo" size={13} color={C.ink} />, a.pracAgain)}
      </>
    );
  }

  return (
    <Card>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 10,
        }}
      >
        <CardEyebrow>Camera &amp; microphone</CardEyebrow>
        {s.testDone ? (
          <Chip
            label="Verified"
            left={<Icon name="check" size={12} color={C.success} sw={2.4} />}
            style={{ backgroundColor: C.successSoft }}
            textStyle={{ color: C.success, fontFamily: F.sans700 }}
          />
        ) : (
          <Chip label="Not verified" />
        )}
      </View>
      <View style={vs.pcam}>
        <CameraGradient />
        <FaceProctorCamera
          ref={camHandleRef}
          active
          facing="front"
          enablePhotoCapture
          // 300ms (~3 samples/sec) instead of the 700ms default: at 700ms the fps formula
          // rounds 1000/700 down to 1 frame per second, so the on-screen guidance lagged a
          // full second behind the student actually moving. Detection only runs while this
          // one setup screen is open, so the extra sampling is not a battery concern.
          config={{ sampleMs: 300 }}
          recording={p.stage === 'recording'}
          onRecordingFinished={(video) => setClipUri(`file://${video.path}`)}
          onFaceMetrics={(m) => {
            setCameraLive(true);
            // Samples arrive ~3×/sec; keep the previous object when the message is unchanged
            // so React bails out of the re-render instead of churning the whole screen.
            const next = hintFor(m);
            setFaceHint((prev) => (prev?.label === next.label ? prev : next));
            a.onFaceMetrics(m);
          }}
          onUnavailable={() => {
            setCameraLive(false);
            a.onCameraUnavailable();
          }}
        />
        {cam}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>{ctrl}</View>
      <Text
        style={{
          fontSize: 11,
          color: C.mutedSoft,
          marginTop: 9,
          lineHeight: 17,
          fontFamily: F.sans400,
        }}
      >
        Record a short clip and play it back — confirm your camera shows you clearly and your
        microphone (level meter) picks up your voice.
      </Text>
    </Card>
  );
};

const CheckRow = ({
  status,
  def,
  a,
  playing,
}: {
  status: CheckStatus;
  def: (typeof CHECKS)[number];
  a: Actions;
  playing: boolean;
}): JSX.Element => {
  const col =
    status === 'pass'
      ? C.success
      : status === 'fail'
        ? C.danger
        : status === 'checking' || status === 'action'
          ? C.primary
          : C.mutedSoft;
  const stxt =
    status === 'pass'
      ? def.ok
      : status === 'checking' || status === 'action'
        ? def.desc
        : 'Waiting…';
  let trail: JSX.Element | null = null;
  if (def.key === 'speaker' && status === 'action') {
    trail = (
      <Touchable
        onPress={a.speakerTest}
        style={{
          borderWidth: 1,
          borderColor: C.primary,
          backgroundColor: playing ? C.primarySoft : C.surface,
          height: 28,
          paddingHorizontal: 10,
          borderRadius: 8,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
        }}
      >
        <Icon name={playing ? 'bell' : 'play'} size={playing ? 12 : 11} color={C.primary} />
        <Text style={{ fontFamily: F.sans700, fontSize: 11, color: C.primaryInk }}>
          {playing ? 'Playing…' : 'Test'}
        </Text>
      </Touchable>
    );
  } else if (status === 'checking') {
    trail = (
      <Spin>
        <Icon name="refresh" size={14} color={C.primary} />
      </Spin>
    );
  } else if (status === 'pass') {
    trail = (
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: 10,
          backgroundColor: C.success,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="check" size={11} color="#fff" sw={2.4} />
      </View>
    );
  } else if (status === 'fail') {
    trail = (
      <Touchable
        onPress={() => a.retry(def.key)}
        style={{
          borderWidth: 1,
          borderColor: 'rgba(216,58,42,0.4)',
          backgroundColor: C.surface,
          height: 28,
          paddingHorizontal: 10,
          borderRadius: 8,
          justifyContent: 'center',
        }}
      >
        <Text style={{ fontFamily: F.sans700, fontSize: 11, color: C.danger }}>Retry</Text>
      </Touchable>
    );
  }
  return (
    <View style={[vs.chk, status === 'pass' && vs.chkPass]}>
      <View
        style={[vs.chkCi, { backgroundColor: status === 'pass' ? C.successSoft : C.surfaceAlt }]}
      >
        <Icon name={def.icon} size={14} color={col} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={vs.chkCl}>{def.label}</Text>
        <Text style={vs.chkCs} numberOfLines={1}>
          {stxt}
        </Text>
      </View>
      {trail}
    </View>
  );
};

interface Props {
  assessment: Assessment;
  s: FlowState;
  topInset: number;
  actions: Actions;
  /** A device pre-flight check (proctoring.lock_tab) is running against "Start". */
  checking?: boolean;
  /** Real test id — drives TestClip's §1 postFacialFeatures capture (real tests only). */
  testId?: number;
}

export const SystemCheck = ({
  assessment,
  s,
  topInset,
  actions,
  checking,
  testId,
}: Props): JSX.Element => {
  const allPass = CHECKS.every((c) => s.checks[c.key] === 'pass');
  const anyFail = CHECKS.some((c) => s.checks[c.key] === 'fail');
  const ready = s.testDone && allPass && !checking;
  const startLabel = !s.testDone
    ? 'Record a test clip to verify camera & mic'
    : s.checks.speaker === 'action'
      ? 'Run the speaker test to continue'
      : s.checkRunning
        ? 'Running checks…'
        : !allPass
          ? 'Complete all checks to start'
          : checking
            ? 'Checking device…'
            : 'Start the assessment';

  return (
    <View style={vs.view}>
      <View style={[vs.head, { paddingTop: topInset + 13 }]}>
        <Touchable style={vs.headBb} onPress={actions.onBack} accessibilityLabel="Back">
          <Icon name="back" size={16} color={C.muted} />
        </Touchable>
        <View style={{ flex: 1 }}>
          <Text style={vs.headH1}>System check</Text>
          <Text style={vs.headSub}>
            {assessment.title} · check your camera, mic, speaker &amp; setup
          </Text>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[vs.pad, { gap: 14 }]}
        showsVerticalScrollIndicator={false}
      >
        <TestClip
          s={s}
          a={actions}
          testId={testId}
          cameraRequired={assessment.proctoring?.cameraRequired ?? true}
        />

        <View>
          <Text
            style={[
              vs.chkCl,
              {
                fontFamily: F.mono700,
                fontSize: 10.5,
                color: C.muted,
                textTransform: 'uppercase',
                letterSpacing: 0.4,
                marginBottom: 9,
              },
            ]}
          >
            Readiness checks
          </Text>
          {CHECKS.map((c) => (
            <CheckRow
              key={c.key}
              def={c}
              status={s.checks[c.key]}
              a={actions}
              playing={s.speakerPlaying}
            />
          ))}
        </View>

        <View style={{ gap: 9 }}>
          {anyFail && !s.checkRunning ? (
            <Touchable
              onPress={actions.rerun}
              style={{
                height: 46,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: C.line,
                backgroundColor: C.surface,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 7,
              }}
            >
              <Icon name="refresh" size={14} color={C.muted} />
              <Text style={{ fontFamily: F.sans600, fontSize: 14, color: C.ink }}>
                Re-run all checks
              </Text>
            </Touchable>
          ) : null}
          <Touchable
            onPress={actions.startAssess}
            disabled={!ready}
            style={{
              height: 48,
              borderRadius: 12,
              backgroundColor: C.primary,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              opacity: ready ? 1 : 0.5,
            }}
          >
            {ready ? <Icon name="play" size={15} color="#fff" /> : null}
            <Text style={{ fontFamily: F.sans600, fontSize: 15, color: '#fff' }}>
              {ready ? 'Start the assessment' : startLabel}
            </Text>
          </Touchable>
          {ready ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <Icon name="check" size={13} color={C.success} />
              <Text style={{ fontSize: 11.5, color: C.success, fontFamily: F.sans400 }}>
                Camera, mic, speaker &amp; setup all verified.
              </Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
};
