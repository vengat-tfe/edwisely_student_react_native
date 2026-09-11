// Record view (+ fullscreen variant) — per-question prep → record → save → review,
// with the takes picker, question panel and the three bottom sheets. 1:1 with the
// prototype's Record()/RecordFS()/camInner()/recControls()/takesPicker().
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';

import { Touchable } from '@core/components';

import { C, F, lh } from '../theme';
import type { Assessment, Question } from '../types';
import { attempts, mediaKey, mmss, type FlowState } from './flowState';
import { Icon } from './Icon';
import { Md } from './Md';
import { DarkPill, FrameGuide, RecBadge, RecDot, Spin, Waveform } from './mediaBits';
import { EndSheet, QNavSheet, SubmitSheet } from './sheets';
import { vs } from './styles';
import { RecordCamera } from './RecordCamera';
import { Btn, CameraGradient, Chip, Label } from './ui';

export interface RecActions {
  openEnd: () => void;
  openQnav: () => void;
  setFs: (v: boolean) => void;
  setQpeek: (v: boolean) => void;
  startRec: () => void;
  stopRec: () => void;
  retake: () => void;
  choose: (k: number) => void;
  useAnswer: () => void;
  /** Only reached when a take has no playable source (nothing recorded locally and no server
   *  URL) — the real play button plays the clip itself. */
  onPlay: () => void;
  /** The camera handed back a recorded file for this attempt. */
  onTakeRecorded: (info: { questionId: number; attemptNumber: number; localUri: string }) => void;
  /** This attempt finished uploading. */
  onTakeUploaded: (info: { questionId: number; attemptNumber: number }) => void;
  /** Live camera detected more than one face — counted toward restrictive_config's
   *  multi_face_limit (auto-submit when hit). */
  onMultiFace: () => void;
  // sheet handlers
  submitDismiss: () => void;
  submitKeep: () => void;
  submitNow: () => void;
  endDismiss: () => void;
  endSubmit: () => void;
  endLeave: () => void;
  endKeep: () => void;
  qnavDismiss: () => void;
  qnavClose: () => void;
  qnavJump: (i: number) => void;
  qnavSubmit: () => void;
}

/* ── per-question instructions list ── */
const InstructionsBlock = ({ q, dark }: { q: Question; dark?: boolean }): JSX.Element | null => {
  if (!q.instructions?.length) return null;
  return (
    <View style={{ marginTop: 13 }}>
      <View style={{ marginBottom: 8 }}>
        <Label
          left={<Icon name="docs" size={12} color={dark ? C.lav : C.primary} />}
          style={dark ? { color: '#cbb6d6' } : undefined}
        >
          Instructions for this question
        </Label>
      </View>
      <View style={{ gap: 7 }}>
        {q.instructions.map((t, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
            <View
              style={{
                width: 5,
                height: 5,
                borderRadius: 3,
                marginTop: 7,
                backgroundColor: dark ? C.lav : C.primary,
              }}
            />
            <Md
              text={t}
              style={{
                flex: 1,
                fontFamily: F.sans400,
                fontSize: 12,
                lineHeight: lh(12, 1.5),
                color: dark ? '#cbc6cf' : C.muted,
              }}
            />
          </View>
        ))}
      </View>
    </View>
  );
};

/* ── camera box content by stage ── */
const CamInner = ({ s, a }: { s: FlowState; a: RecActions }): JSX.Element => {
  const r = s.rec;
  if (r.stage === 'prep') {
    return (
      <>
        <FrameGuide />
        <View style={vs.bigPrep}>
          <Text
            style={{ fontFamily: F.mono700, fontSize: 10.5, letterSpacing: 1, color: '#cbb6d6' }}
          >
            PREPARATION
          </Text>
          <Text style={vs.prepRing}>{mmss(r.prepLeft)}</Text>
          <Text
            style={{
              fontFamily: F.sans400,
              fontSize: 11.5,
              color: '#cbc6cf',
              maxWidth: 230,
              marginTop: 4,
              lineHeight: lh(11.5, 1.5),
              textAlign: 'center',
            }}
          >
            Read the question below. Recording starts automatically at 0:00.
          </Text>
        </View>
      </>
    );
  }
  if (r.stage === 'recording') {
    return (
      <>
        <FrameGuide />
        <RecBadge label={`REC ${mmss(r.elapsed)}`} />
        {/* No silhouette here: the prototype drew one because it had no camera, but this stage
            now shows the REAL preview, so the icon just sat on top of the student's face. */}
        <Waveform bars={30} />
      </>
    );
  }
  if (r.stage === 'saving') {
    return (
      <View style={vs.bigPrep}>
        <Spin>
          <View
            style={{
              width: 42,
              height: 42,
              borderRadius: 21,
              borderWidth: 3,
              borderColor: 'rgba(255,255,255,0.25)',
              borderTopColor: '#fff',
            }}
          />
        </Spin>
        <Text style={{ fontFamily: F.sans700, fontSize: 13, color: '#fff', marginTop: 13 }}>
          Saving your take…
        </Text>
        <View
          style={{
            width: 170,
            height: 5,
            backgroundColor: 'rgba(255,255,255,0.2)',
            borderRadius: 3,
            overflow: 'hidden',
            marginTop: 11,
          }}
        >
          <View
            style={{
              height: '100%',
              width: `${r.savePct}%`,
              backgroundColor: C.lav,
              borderRadius: 3,
            }}
          />
        </View>
      </View>
    );
  }
  // review
  return <TakeReview s={s} a={a} />;
};

/* ── review stage: play back the selected take ──
   Its own component so the player's hooks are unconditional — CamInner returns early for the
   prep/recording/saving stages. */
const TakeReview = ({ s, a }: { s: FlowState; a: RecActions }): JSX.Element => {
  const takesArr = s.takes[s.idx] ?? [];
  const ti = s.chosen[s.idx] ?? 0;
  const tk = takesArr[ti];
  const n = takesArr.length;
  // A take recorded this session plays from the file on disk; one restored from a previous
  // session (getTest.recordings[]) plays from its server URL. Local wins — it needs no network
  // and exists the instant recording stops.
  const media = s.media[mediaKey(s.idx, ti + 1)];
  const uri = media?.localUri ?? tk?.videoUrl ?? null;
  // Only a take we recorded here can still be uploading; a restored one is already on the
  // server by definition.
  const uploading = media?.localUri != null && media.uploaded !== true;

  const [playing, setPlaying] = useState(false);
  const player = useVideoPlayer(uri, (pl) => {
    pl.loop = false;
  });

  // Switching takes (or questions) must not leave the previous clip playing underneath.
  useEffect(() => {
    setPlaying(false);
  }, [uri]);

  // Drive the player from `playing`. Deliberately no pause() in a cleanup: expo-video releases
  // the player itself when the source changes or the component unmounts, and calling into a
  // released player throws ("Cannot use shared object that was already released"). The release
  // also stops playback, so a cleanup pause would buy nothing.
  useEffect(() => {
    if (!uri) return;
    if (playing) {
      player.currentTime = 0;
      player.play();
    } else {
      player.pause();
    }
  }, [playing, uri, player]);

  // Reset to the poster state when the clip reaches the end, so the play button comes back.
  useEffect(() => {
    const sub = player.addListener('playToEnd', () => setPlaying(false));
    return () => {
      try {
        sub.remove();
      } catch {
        // The player was already released (source change / unmount) — nothing left to detach.
      }
    };
  }, [player]);

  return (
    <>
      {playing && uri ? (
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          nativeControls={false}
        />
      ) : null}
      <Touchable
        style={vs.play}
        accessibilityLabel={playing ? 'Stop playback' : 'Play this take'}
        onPress={() => {
          if (!uri) {
            a.onPlay();
            return;
          }
          setPlaying((v) => !v);
        }}
      >
        <Icon name={playing ? 'x' : 'play'} size={22} color={C.primary} />
      </Touchable>
      <View style={{ position: 'absolute', bottom: 10, left: 10 }}>
        <DarkPill label={`Take ${ti + 1} of ${n} · ${mmss(tk ? tk.dur : 0)}`} />
      </View>
      {uploading ? (
        <View style={{ position: 'absolute', bottom: 10, right: 10 }}>
          <DarkPill label="uploading…" icon="arrowUp" iconSize={11} />
        </View>
      ) : null}
    </>
  );
};

/* ── footer controls by stage ── */
const RecControls = ({ s, a }: { s: FlowState; a: RecActions }): JSX.Element => {
  const r = s.rec;
  const last = s.idx === s.cfg.n - 1;
  const n = attempts(s, s.idx);
  const canRetake = n < s.cfg.maxAttempts;
  if (r.stage === 'prep') {
    return (
      <Btn
        label="Start recording now"
        variant="primary"
        size="lg"
        leftIcon="video"
        onPress={a.startRec}
      />
    );
  }
  if (r.stage === 'recording') {
    const canStop = r.elapsed >= s.cfg.minRecordSec;
    return (
      <>
        <Text
          style={{ textAlign: 'center', fontSize: 11.5, color: C.muted, fontFamily: F.sans400 }}
        >
          {canStop
            ? 'Tap to stop and review your take'
            : `You can stop after ${s.cfg.minRecordSec}s · ${s.cfg.minRecordSec - r.elapsed}s left`}
        </Text>
        <Touchable
          style={[vs.stopbtn, { opacity: canStop ? 1 : 0.5 }]}
          onPress={a.stopRec}
          disabled={!canStop}
        >
          <View style={vs.stopbtnSq} />
        </Touchable>
      </>
    );
  }
  if (r.stage === 'saving') {
    return (
      <Text style={{ textAlign: 'center', fontSize: 11.5, color: C.muted, fontFamily: F.sans400 }}>
        This take uploads in the background once saved.
      </Text>
    );
  }
  return (
    <View style={{ flexDirection: 'row', gap: 9 }}>
      {canRetake ? (
        <Btn
          label={`New take (${s.cfg.maxAttempts - n} left)`}
          variant="ghost"
          size="md"
          leftIcon="redo"
          onPress={a.retake}
          style={{ flex: 1 }}
        />
      ) : (
        <View
          style={{
            flex: 1,
            height: 46,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: C.line,
            backgroundColor: C.surface,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: 0.5,
          }}
        >
          <Text style={{ fontFamily: F.sans600, fontSize: 14, color: C.ink }}>No takes left</Text>
        </View>
      )}
      <Btn
        label={last ? 'Use selected & finish' : 'Use selected & next'}
        variant="primary"
        size="md"
        rightIcon={last ? 'check' : 'arrowR'}
        onPress={a.useAnswer}
        style={{ flex: 1 }}
      />
    </View>
  );
};

/* ── takes picker (review) ── */
const TakesPicker = ({ s, a }: { s: FlowState; a: RecActions }): JSX.Element => {
  const idx = s.idx;
  const n = attempts(s, idx);
  return (
    <View>
      <Label style={{ marginBottom: 9 }}>
        Your takes · {n} of {s.cfg.maxAttempts}
      </Label>
      {(s.takes[idx] ?? []).map((tk, k) => {
        const sel = s.chosen[idx] === k;
        return (
          <Touchable key={k} style={[vs.takerow, sel && vs.takerowSel]} onPress={() => a.choose(k)}>
            <View style={[vs.tplay, sel && vs.tplaySel]}>
              <Icon name="play" size={13} color={sel ? C.primary : C.muted} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={vs.takeName}>
                Take {k + 1}
                {k === n - 1 ? ' · latest' : ''}
              </Text>
              <Text style={vs.takeDur}>{mmss(tk.dur)}</Text>
            </View>
            <View style={[vs.tradio, sel && vs.tradioSel]}>
              {sel ? <Icon name="check" size={12} color="#fff" sw={2.6} /> : null}
            </View>
          </Touchable>
        );
      })}
      <Text
        style={{
          fontFamily: F.sans400,
          fontSize: 11,
          color: C.mutedSoft,
          marginTop: 2,
          marginBottom: 16,
          lineHeight: lh(11, 1.5),
        }}
      >
        Tap a take to preview and select it. The selected take is the one submitted.
      </Text>
    </View>
  );
};

const QuestionPanel = ({
  s,
  q,
  disableCopyPaste,
}: {
  s: FlowState;
  q: Question;
  disableCopyPaste?: boolean;
}): JSX.Element => (
  <>
    <Label style={{ marginBottom: 8 }}>
      Question {s.idx + 1} of {s.cfg.n} · {q.topics.join(' · ')}
    </Label>
    <Text
      selectable={!disableCopyPaste}
      style={{ fontFamily: F.sans400, fontSize: 14, color: C.ink, lineHeight: lh(14, 1.55) }}
    >
      {q.q}
    </Text>
    <InstructionsBlock q={q} />
  </>
);

const Sheets = ({
  s,
  questions,
  bottomInset,
  a,
}: {
  s: FlowState;
  questions: Question[];
  bottomInset: number;
  a: RecActions;
}): JSX.Element => (
  <>
    {s.submitOpen ? (
      <SubmitSheet
        s={s}
        bottomInset={bottomInset}
        onDismiss={a.submitDismiss}
        onKeep={a.submitKeep}
        onSubmit={a.submitNow}
      />
    ) : null}
    {s.endOpen ? (
      <EndSheet
        s={s}
        bottomInset={bottomInset}
        onDismiss={a.endDismiss}
        onSubmit={a.endSubmit}
        onLeave={a.endLeave}
        onKeep={a.endKeep}
      />
    ) : null}
    {s.qnavOpen ? (
      <QNavSheet
        s={s}
        questions={questions}
        bottomInset={bottomInset}
        onDismiss={a.qnavDismiss}
        onClose={a.qnavClose}
        onJump={a.qnavJump}
        onSubmit={a.qnavSubmit}
      />
    ) : null}
  </>
);

interface Props {
  assessment: Assessment;
  s: FlowState;
  topInset: number;
  bottomInset: number;
  actions: RecActions;
  /** Real test id — drives real recording + upload; absent → live preview only (demo). */
  testId?: number;
  /** Overall test time remaining (seconds) — null when the test carries no time limit. */
  remainingSec?: number | null;
  /** QA-only: every camera/noise violation, by type — feeds the test-mode gate's end report.
   *  Only wired in `Record` (below) — RecordFS renders no camera, see its own note. */
  onViolation?: (type: string) => void;
}

/* ── normal record screen ── */
export const Record = ({
  assessment,
  s,
  topInset,
  bottomInset,
  actions: a,
  testId,
  remainingSec,
  onViolation,
}: Props): JSX.Element => {
  const q = assessment.questions[s.idx];
  const r = s.rec;
  if (!q) return <View style={vs.view} />;
  const canNav = r.stage === 'prep' || r.stage === 'review';
  const review = r.stage === 'review';
  // A live take is the one moment a fullscreen toggle must NOT be allowed — RecordCamera is
  // rendered separately in Record vs RecordFS, so swapping between them remounts it and would
  // orphan an in-progress recording. Safe at prep/review (nothing is actually being captured).
  const canToggleFs = r.stage !== 'recording';
  return (
    <View style={vs.view}>
      <View style={[vs.rectop, { paddingTop: topInset + 10 }]}>
        <Touchable
          style={[vs.iconbtn, { borderColor: 'rgba(216,58,42,0.35)' }]}
          onPress={a.openEnd}
          accessibilityLabel="End assessment"
        >
          <Icon name="x" size={16} color={C.danger} />
        </Touchable>
        <Chip
          label={`Q ${s.idx + 1}/${s.cfg.n}`}
          mono
          style={{ paddingVertical: 5, paddingHorizontal: 9, alignSelf: 'center' }}
        />
        {remainingSec != null ? (
          <Chip
            label={mmss(remainingSec)}
            mono
            style={{
              paddingVertical: 5,
              paddingHorizontal: 9,
              alignSelf: 'center',
              backgroundColor: remainingSec <= 60 ? C.dangerSoft : undefined,
            }}
            textStyle={remainingSec <= 60 ? { color: C.danger } : undefined}
          />
        ) : null}
        {r.stage === 'prep' ? (
          <View style={vs.timerPill}>
            <Icon name="clock" size={13} color={C.muted} />
            <Text style={vs.timerPillTx}>{mmss(r.prepLeft)} prep</Text>
          </View>
        ) : r.stage === 'recording' ? (
          <View style={[vs.timerPill, vs.timerPillRec]}>
            <RecDot color={C.danger} />
            <Text style={[vs.timerPillTx, vs.timerPillRecTx]}>{mmss(r.elapsed)}</Text>
          </View>
        ) : (
          <Text style={{ fontSize: 12, color: C.muted, fontFamily: F.sans600 }}>
            {r.stage === 'saving' ? 'Saving…' : 'Review & choose'}
          </Text>
        )}
        <View style={{ flex: 1 }} />
        {canNav ? (
          <Touchable style={vs.iconbtn} onPress={a.openQnav} accessibilityLabel="All questions">
            <Icon name="list" size={16} color={C.muted} />
          </Touchable>
        ) : null}
        <Touchable
          style={[vs.iconbtn, !canToggleFs && { opacity: 0.4 }]}
          onPress={() => canToggleFs && a.setFs(true)}
          disabled={!canToggleFs}
          accessibilityLabel="Fullscreen"
        >
          <Icon name="expand" size={16} color={C.muted} />
        </Touchable>
      </View>

      <View style={vs.cambox}>
        <CameraGradient />
        <RecordCamera
          stage={r.stage}
          testId={testId}
          questionId={q.qid}
          attemptNumber={attempts(s, s.idx) + 1}
          proctoringEvents={assessment.proctoringEvents}
          cameraRequired={assessment.proctoring?.cameraRequired ?? true}
          onMultiFace={a.onMultiFace}
          onViolation={onViolation}
          onTakeRecorded={a.onTakeRecorded}
          onTakeUploaded={a.onTakeUploaded}
        />
        <CamInner s={s} a={a} />
        {canToggleFs ? (
          <Touchable style={vs.fsbtn} onPress={() => a.setFs(true)}>
            <Icon name="expand" size={15} color="#fff" />
          </Touchable>
        ) : null}
      </View>

      <ScrollView
        style={vs.qpanel}
        contentContainerStyle={{ paddingBottom: 8 }}
        showsVerticalScrollIndicator={false}
      >
        {review ? <TakesPicker s={s} a={a} /> : null}
        <QuestionPanel s={s} q={q} disableCopyPaste={assessment.proctoring?.disableCopyPaste} />
      </ScrollView>

      <View style={[vs.recfoot, { paddingBottom: 12 + bottomInset }]}>
        <RecControls s={s} a={a} />
      </View>

      <Sheets s={s} questions={assessment.questions} bottomInset={bottomInset} a={a} />
    </View>
  );
};

/* ── fullscreen record ── */
export const RecordFS = ({
  assessment,
  s,
  topInset,
  bottomInset,
  actions: a,
  testId,
  remainingSec,
  onViolation,
}: Props): JSX.Element => {
  const q = assessment.questions[s.idx];
  const r = s.rec;
  if (!q) return <View style={[vs.view, { backgroundColor: '#000' }]} />;
  const review = r.stage === 'review';
  // Same rule as Record's own toggle — never remount the camera out from under a live take.
  const canToggleFs = r.stage !== 'recording';
  return (
    <View style={[vs.view, { backgroundColor: '#000' }]}>
      <View style={[vs.fsTop, { paddingTop: topInset + 14 }]}>
        <DarkPill label={`Q ${s.idx + 1}/${s.cfg.n}`} style={{ alignSelf: 'center' }} />
        {remainingSec != null ? (
          <DarkPill
            label={mmss(remainingSec)}
            style={{
              alignSelf: 'center',
              backgroundColor: remainingSec <= 60 ? 'rgba(216,58,42,0.85)' : undefined,
            }}
          />
        ) : null}
        {r.stage === 'prep' ? (
          <DarkPill
            label={`${mmss(r.prepLeft)} prep`}
            icon="clock"
            style={{ alignSelf: 'center' }}
          />
        ) : r.stage === 'recording' ? (
          <DarkPill
            label={`REC ${mmss(r.elapsed)}`}
            style={{ backgroundColor: 'rgba(216,58,42,0.85)', alignSelf: 'center' }}
          >
            <RecDot />
          </DarkPill>
        ) : (
          <DarkPill
            label={r.stage === 'saving' ? 'Saving…' : 'Review'}
            style={{ alignSelf: 'center' }}
          />
        )}
        <View style={{ flex: 1 }} />
        {/* proctoring.force_fullscreen: no way back to the windowed view while it's set —
            the whole point of forcing fullscreen is that the student can't leave it. Also
            hidden mid-take (canToggleFs) for the same remount-safety reason as Record's button. */}
        {!assessment.proctoring?.forceFullscreen && canToggleFs ? (
          <Touchable
            style={{
              width: 34,
              height: 34,
              borderRadius: 9,
              backgroundColor: 'rgba(0,0,0,0.45)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            onPress={() => a.setFs(false)}
          >
            <Icon name="minimize" size={16} color="#fff" />
          </Touchable>
        ) : null}
      </View>

      <View style={vs.fsCam}>
        <CameraGradient />
        <RecordCamera
          stage={r.stage}
          testId={testId}
          questionId={q.qid}
          attemptNumber={attempts(s, s.idx) + 1}
          proctoringEvents={assessment.proctoringEvents}
          cameraRequired={assessment.proctoring?.cameraRequired ?? true}
          onMultiFace={a.onMultiFace}
          onViolation={onViolation}
          onTakeRecorded={a.onTakeRecorded}
          onTakeUploaded={a.onTakeUploaded}
        />
        <CamInner s={s} a={a} />
      </View>

      <View style={[vs.fsFoot, { paddingBottom: 14 + bottomInset }]}>
        {review && attempts(s, s.idx) > 1 ? (
          <View style={{ flexDirection: 'row', gap: 7, justifyContent: 'center' }}>
            {(s.takes[s.idx] ?? []).map((_, k) => (
              <Touchable
                key={k}
                style={[vs.chipd, s.chosen[s.idx] === k && vs.chipdOn]}
                onPress={() => a.choose(k)}
              >
                <Text style={vs.chipdTx}>{k + 1}</Text>
              </Touchable>
            ))}
          </View>
        ) : null}
        <Touchable
          style={{
            alignSelf: 'center',
            backgroundColor: 'rgba(255,255,255,0.14)',
            paddingVertical: 7,
            paddingHorizontal: 14,
            borderRadius: 999,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
          }}
          onPress={() => a.setQpeek(true)}
        >
          <Icon name="list" size={13} color="#fff" />
          <Text style={{ fontFamily: F.sans600, fontSize: 12, color: '#fff' }}>View question</Text>
        </Touchable>
        <RecControls s={s} a={a} />
      </View>

      {s.qpeek ? (
        <>
          <Pressable
            style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
            onPress={() => a.setQpeek(false)}
          />
          <View style={[vs.qpeek, { paddingBottom: 18 + bottomInset }]}>
            <Touchable style={vs.qpeekX} onPress={() => a.setQpeek(false)}>
              <Icon name="x" size={16} color="#fff" />
            </Touchable>
            <View style={[vs.grab, { backgroundColor: 'rgba(255,255,255,0.3)' }]} />
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text
                style={{
                  fontFamily: F.mono700,
                  fontSize: 10.5,
                  letterSpacing: 0.5,
                  color: '#cbb6d6',
                  textTransform: 'uppercase',
                  marginBottom: 8,
                }}
              >
                Question {s.idx + 1} · {q.topics.join(' · ')}
              </Text>
              <Text
                selectable={!assessment.proctoring?.disableCopyPaste}
                style={{
                  fontFamily: F.sans400,
                  fontSize: 13.5,
                  color: '#fff',
                  lineHeight: lh(13.5, 1.6),
                }}
              >
                {q.q}
              </Text>
              <InstructionsBlock q={q} dark />
            </ScrollView>
          </View>
        </>
      ) : null}

      <Sheets s={s} questions={assessment.questions} bottomInset={bottomInset} a={a} />
    </View>
  );
};
