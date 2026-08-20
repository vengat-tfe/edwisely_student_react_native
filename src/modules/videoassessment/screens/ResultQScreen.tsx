// Per-question result — score ring + evaluation, then a Video Response tab (player
// with confidence arc, summary/transcript) and an AI Insights tab (insights, concept
// pacing, delivery radar, vocab, feedback). 1:1 with the prototype's ResultQ() +
// VideoTab()/InsightsTab()/PlayerFS(). Plays the real recorded answer (expo-video)
// when q.videoUrl is present; falls back to the demo "simulated" toast otherwise
// (fake/demo questions carry no real video).
import { useEffect, useState } from 'react';
import { StyleSheet, ScrollView, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback } from 'react';
import { SystemBars } from 'react-native-edge-to-edge';
import { useEvent, useEventListener } from 'expo';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';

import { Loader, Touchable } from '@core/components';
import { showToast } from '@core/utils';

import type { VideoAiEvalBlob } from '../apiTypes';
import { ConfidenceArc, RadarChart, ScoreRing } from '../components/charts';
import { mmss } from '../components/flowState';
import { Icon } from '../components/Icon';
import { ResultsGate } from '../components/ResultsGate';
import { vs } from '../components/styles';
import { Btn, Card, CardEyebrow, Chip } from '../components/ui';
import { useResults } from '../hooks/useVideoassessment';
import { mapAiEvalBlob } from '../services/adapters';
import { videoassessmentRemote } from '../services/videoassessmentRemote';
import { C, F, lh } from '../theme';
import type { InsightType, Question, VideoassessmentStackParamList } from '../types';

type Nav = NativeStackNavigationProp<VideoassessmentStackParamList, 'VideoAssessmentResultQ'>;
type Rt = RouteProp<VideoassessmentStackParamList, 'VideoAssessmentResultQ'>;

const ITYPE: Record<InsightType, { l: string; c: string }> = {
  strength: { l: 'Strength', c: C.success },
  correlation: { l: 'Correlation', c: C.primary },
  gap: { l: 'Gap', c: C.warning },
  pattern: { l: 'Pattern', c: C.blue },
};

const simulate = (): void => showToast('Playback is simulated in this demo');

/** Playback position (seconds), kept in sync via expo-video's timeUpdate event. */
const usePlaybackTime = (player: VideoPlayer): number => {
  const [t, setT] = useState(0);
  useEventListener(player, 'timeUpdate', ({ currentTime }) => setT(currentTime));
  return t;
};

/* ── Video Response tab ── */
const VideoTab = ({
  q,
  player,
  onFs,
}: {
  q: Question;
  player: VideoPlayer;
  onFs: () => void;
}): JSX.Element => {
  const [vtab, setVtab] = useState<'summary' | 'transcript'>('summary');
  const hasVideo = !!q.videoUrl;
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const currentTime = usePlaybackTime(player);
  const pct = q.dur > 0 ? Math.min(100, Math.round((currentTime / q.dur) * 100)) : 0;
  const togglePlay = (): void => {
    if (!hasVideo) return simulate();
    if (player.playing) player.pause();
    else player.play();
  };
  return (
    <View style={{ gap: 12 }}>
      <View style={vs.player}>
        {hasVideo ? (
          <VideoView
            player={player}
            style={StyleSheet.absoluteFill}
            nativeControls={false}
            contentFit="cover"
          />
        ) : null}
        <Text style={vs.arcLabel}>CONFIDENCE ARC</Text>
        <Touchable style={vs.fsbtn} onPress={onFs}>
          <Icon name="expand" size={15} color="#fff" />
        </Touchable>
        {!isPlaying ? (
          <View
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              marginTop: -25,
              marginLeft: -25,
            }}
          >
            <Touchable style={vs.play} onPress={togglePlay}>
              <Icon name="play" size={22} color={C.primary} />
            </Touchable>
          </View>
        ) : null}
        <View style={vs.arcwrap} pointerEvents="none">
          <ConfidenceArc values={q.confidence} />
        </View>
        <Touchable
          style={[vs.ptime, { right: 0 }]}
          onPress={togglePlay}
          accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
        >
          <Text style={vs.ptimeTx}>
            {mmss(currentTime)} / {mmss(q.dur)}
          </Text>
          <View style={vs.ptimeBar}>
            <View style={[vs.ptimeBarf, { width: `${pct}%` }]} />
          </View>
        </Touchable>
      </View>

      <View style={{ flexDirection: 'row', gap: 7 }}>
        {(['summary', 'transcript'] as const).map((v) => {
          const on = vtab === v;
          return (
            <Touchable
              key={v}
              onPress={() => setVtab(v)}
              style={{
                borderWidth: 1,
                borderColor: C.line,
                backgroundColor: on ? C.primarySoft : C.surface,
                paddingVertical: 7,
                paddingHorizontal: 14,
                borderRadius: 999,
              }}
            >
              <Text
                style={{ fontFamily: F.sans600, fontSize: 12, color: on ? C.primaryInk : C.muted }}
              >
                {v === 'summary' ? 'Summary' : 'Transcript'}
              </Text>
            </Touchable>
          );
        })}
      </View>

      {vtab === 'summary' ? (
        <Text
          style={{
            fontFamily: F.sans400,
            fontSize: 12.5,
            color: C.muted,
            lineHeight: lh(12.5, 1.6),
          }}
        >
          {q.summary}
        </Text>
      ) : (
        <View style={{ gap: 9 }}>
          {q.transcript.map((t, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 9 }}>
              <Text
                style={{ fontFamily: F.mono400, fontSize: 10, color: C.mutedSoft, marginTop: 2 }}
              >
                {mmss(Math.round((i / q.transcript.length) * q.dur))}
              </Text>
              <Text
                style={{
                  flex: 1,
                  fontFamily: F.sans400,
                  fontSize: 12.5,
                  color: C.ink,
                  lineHeight: lh(12.5, 1.55),
                }}
              >
                {t}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
};

/* ── AI Insights tab ── */
const InsightsTab = ({ q }: { q: Question }): JSX.Element => {
  const maxS = Math.max(...q.pacing.map((p) => p.s), 8);
  return (
    <View style={{ gap: 18 }}>
      <View>
        <Text style={[vs.panelPlTx, { color: C.muted, marginBottom: 10 }]}>Key insights</Text>
        {q.insights.map((o, i) => {
          const t = ITYPE[o.type];
          return (
            <View key={i} style={[vs.insight, { borderLeftColor: t.c }]}>
              <View style={vs.insightIhd}>
                <Text style={vs.ts}>{o.at}</Text>
                <Text style={[vs.itype, { color: t.c }]}>{t.l}</Text>
              </View>
              <Text style={vs.insightItx}>{o.text}</Text>
            </View>
          );
        })}
      </View>

      <View>
        <Text style={[vs.panelPlTx, { color: C.muted, marginBottom: 11 }]}>
          Concept pacing{' '}
          <Text style={{ textTransform: 'none', fontFamily: F.sans500, color: C.mutedSoft }}>
            · seconds spent
          </Text>
        </Text>
        {q.pacing.map((p, i) => (
          <View key={i} style={vs.paceRow}>
            <Text numberOfLines={1} style={vs.paceRowPl}>
              {p.l}
            </Text>
            <View style={vs.paceTrack}>
              <View style={[vs.paceFill, { width: `${Math.round((p.s / maxS) * 100)}%` }]} />
            </View>
            <Text style={vs.paceS}>{p.s}s</Text>
          </View>
        ))}
        <Text
          style={{
            fontFamily: F.serifItalic,
            fontSize: 11.5,
            color: C.muted,
            marginTop: 8,
            lineHeight: lh(11.5, 1.5),
          }}
        >
          {q.pacingNote}
        </Text>
      </View>

      <View>
        <Text style={[vs.panelPlTx, { color: C.muted, marginBottom: 6 }]}>
          Delivery &amp; speech
        </Text>
        <RadarChart data={q.delivery} />
        <Text style={[vs.panelPlTx, { color: C.muted, marginTop: 10, marginBottom: 7 }]}>
          Vocabulary used
        </Text>
        <View style={{ flexDirection: 'row', gap: 7, flexWrap: 'wrap' }}>
          {q.vocab.map((v, i) => (
            <Chip key={i} label={v} />
          ))}
        </View>
      </View>

      <View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 9 }}>
          <Icon name="chat" size={15} color={C.primary} />
          <Text style={{ fontFamily: F.sans700, fontSize: 13, color: C.ink }}>Feedback</Text>
        </View>
        <View style={[vs.panel, { backgroundColor: C.successSoft, marginBottom: 9 }]}>
          <View style={vs.panelPl}>
            <Icon name="check" size={13} color="#0F6E56" sw={2.2} />
            <Text style={[vs.panelPlTx, { color: '#0F6E56' }]}>Strengths</Text>
          </View>
          {q.strengths.map((t, i) => (
            <View key={i} style={vs.li}>
              <View style={[vs.dot, { backgroundColor: C.success }]} />
              <Text style={[vs.liTx, { color: '#085041' }]}>{t}</Text>
            </View>
          ))}
        </View>
        <View style={[vs.panel, { backgroundColor: C.warningSoft }]}>
          <View style={vs.panelPl}>
            <Icon name="upRight" size={13} color={C.warning} />
            <Text style={[vs.panelPlTx, { color: '#854F0B' }]}>Areas for improvement</Text>
          </View>
          {q.improve.map((t, i) => (
            <View key={i} style={vs.li}>
              <View style={[vs.dot, { backgroundColor: C.warning }]} />
              <Text style={[vs.liTx, { color: '#6B3F08' }]}>{t}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
};

/* ── fullscreen player ── */
const PlayerFS = ({
  q,
  player,
  topInset,
  bottomInset,
  onClose,
}: {
  q: Question;
  player: VideoPlayer;
  topInset: number;
  bottomInset: number;
  onClose: () => void;
}): JSX.Element => {
  const hasVideo = !!q.videoUrl;
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const currentTime = usePlaybackTime(player);
  const togglePlay = (): void => {
    if (!hasVideo) return simulate();
    if (player.playing) player.pause();
    else player.play();
  };
  return (
    <View
      style={[
        {
          position: 'absolute',
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          backgroundColor: '#000',
          zIndex: 40,
        },
      ]}
    >
      <View style={[vs.fsTop, { paddingTop: topInset + 14 }]}>
        <View style={vs.pillDark}>
          <Text style={vs.pillDarkTx}>{q.id} · video response</Text>
        </View>
        <View style={{ flex: 1 }} />
        <Touchable
          style={{
            width: 34,
            height: 34,
            borderRadius: 9,
            backgroundColor: 'rgba(0,0,0,0.45)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
          onPress={onClose}
        >
          <Icon name="minimize" size={16} color="#fff" />
        </Touchable>
      </View>
      <View style={vs.fsCam}>
        {hasVideo ? (
          <VideoView
            player={player}
            style={StyleSheet.absoluteFill}
            nativeControls={false}
            contentFit="contain"
          />
        ) : null}
        <Text style={[vs.arcLabel, { top: 6 }]}>CONFIDENCE ARC</Text>
        {!isPlaying ? (
          <Touchable style={vs.play} onPress={togglePlay}>
            <Icon name="play" size={24} color={C.primary} />
          </Touchable>
        ) : null}
        <View style={[vs.arcwrap, { height: '48%' }]} pointerEvents="none">
          <ConfidenceArc values={q.confidence} />
        </View>
      </View>
      <View style={[vs.fsFoot, { paddingBottom: 14 + bottomInset }]}>
        <Touchable
          style={[vs.pillDark, { alignSelf: 'center' }]}
          onPress={togglePlay}
          accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
        >
          <Text style={vs.pillDarkTx}>
            {mmss(currentTime)} / {mmss(q.dur)}
          </Text>
        </Touchable>
      </View>
    </View>
  );
};

const TabBtn = ({
  label,
  icon,
  on,
  onPress,
}: {
  label: string;
  icon: 'video' | 'sparkles';
  on: boolean;
  onPress: () => void;
}): JSX.Element => (
  <Touchable
    onPress={onPress}
    style={[
      {
        flex: 1,
        paddingVertical: 9,
        borderRadius: 9,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: on ? C.surface : 'transparent',
      },
      on && {
        shadowColor: '#000',
        shadowOpacity: 0.08,
        shadowRadius: 3,
        shadowOffset: { width: 0, height: 1 },
        elevation: 2,
      },
    ]}
  >
    <Icon name={icon} size={14} color={on ? C.primary : C.muted} />
    <Text style={{ fontFamily: F.sans600, fontSize: 12.5, color: on ? C.ink : C.muted }}>
      {label}
    </Text>
  </Touchable>
);

export const ResultQScreen = (): JSX.Element => {
  const route = useRoute<Rt>();
  const { data: a, isPending, isError, error, refetch } = useResults(route.params.testId);
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const [rq, setRq] = useState(route.params.index);
  const [tab, setTab] = useState<'video' | 'insights'>('video');
  const [pfs, setPfs] = useState(false);

  useFocusEffect(
    useCallback(() => {
      SystemBars.setStyle({ statusBar: pfs ? 'light' : 'dark' });
      return () => SystemBars.setStyle({ statusBar: 'light' });
    }, [pfs]),
  );

  // §5 getStudentVideoAiEval — pilot-gated: fetch as soon as the question loads (not just when
  // the tab opens) so the AI Insights tab can be HIDDEN outright for a 'not_generated' question
  // instead of showing an always-empty panel. The confidently-shaped parts of the blob are
  // mapped onto the displayed question below (see mapAiEvalBlob) once status === 'generated'.
  // `null` (fetch failed / demo data) keeps the tab visible, matching the pre-existing demo
  // behaviour, rather than hiding it on a network hiccup.
  const aiQid = a?.questions[rq]?.qid;
  const [aiStatus, setAiStatus] = useState<'generated' | 'not_generated' | null>(null);
  const [aiBlob, setAiBlob] = useState<VideoAiEvalBlob | undefined>(undefined);
  useEffect(() => {
    setAiStatus(null);
    setAiBlob(undefined);
    if (route.params.testId == null || aiQid == null) return undefined;
    let cancelled = false;
    videoassessmentRemote
      .getVideoAiEval(route.params.testId, aiQid)
      .then((r) => {
        if (cancelled) return;
        setAiStatus(r.status);
        if (r.status === 'generated') setAiBlob(r.data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [route.params.testId, aiQid]);
  const aiHidden = aiStatus === 'not_generated';
  useEffect(() => {
    if (aiHidden && tab === 'insights') setTab('video');
  }, [aiHidden, tab]);

  // One shared player per question — the inline (VideoTab) and fullscreen (PlayerFS) views
  // both render a <VideoView> against it, so switching to fullscreen doesn't restart playback.
  // Must be called unconditionally (before the loading/missing-question early returns) since
  // it's a hook; `null` source is valid (demo/fake questions have no real videoUrl).
  const player = useVideoPlayer(a?.questions[rq]?.videoUrl ?? null);

  if (isError) {
    return <ResultsGate error={error} onRetry={() => void refetch()} topInset={insets.top} />;
  }

  if (isPending || !a) {
    return (
      <View style={[vs.screen, { paddingTop: insets.top }]}>
        <Loader label="Loading result…" color={C.primary} />
      </View>
    );
  }

  const baseQ = a.questions[rq];
  if (!baseQ) return <View style={vs.screen} />;
  const q: Question = { ...baseQ, ...mapAiEvalBlob(aiBlob) };
  const first = rq === 0;
  const last = rq === a.questions.length - 1;

  return (
    <View style={vs.screen}>
      <View style={[vs.head, { paddingTop: insets.top + 13 }]}>
        <Touchable style={vs.headBb} onPress={() => nav.goBack()} accessibilityLabel="Back">
          <Icon name="back" size={16} color={C.muted} />
        </Touchable>
        <View style={{ flex: 1 }}>
          <Text style={[vs.headH1, { fontSize: 20 }]}>{q.id}</Text>
          <Text style={vs.headSub}>
            Part 1 · {q.level} ·{' '}
            <Text style={{ color: C.danger, fontFamily: F.sans600 }}>{q.diff}</Text>
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontFamily: F.mono700, fontSize: 17, color: C.primaryInk }}>
            {q.score}
          </Text>
          <Text style={{ fontFamily: F.mono400, fontSize: 9, color: C.mutedSoft }}>/ 10</Text>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[vs.pad, { gap: 14 }]}
        showsVerticalScrollIndicator={false}
      >
        <Text
          style={{
            fontFamily: F.sans400,
            fontSize: 13.5,
            color: C.ink,
            lineHeight: lh(13.5, 1.55),
          }}
        >
          {q.q}
        </Text>

        <View>
          <Text style={[vs.panelPlTx, { color: C.muted, marginBottom: 7 }]}>Topics tagged</Text>
          <View style={{ flexDirection: 'row', gap: 7, flexWrap: 'wrap' }}>
            {q.topics.map((t, i) => (
              <Chip key={i} label={t} />
            ))}
          </View>
        </View>

        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={vs.ring}>
              <ScoreRing score={q.score} marks={q.marks} />
              <View style={vs.ringV}>
                <Text style={vs.ringVTx}>{q.score}</Text>
                <Text
                  style={{
                    fontFamily: F.mono700,
                    fontSize: 8,
                    color: C.primaryInk,
                    opacity: 0.7,
                    lineHeight: 9,
                  }}
                >
                  /10
                </Text>
              </View>
            </View>
            <View style={{ flex: 1 }}>
              <CardEyebrow style={{ marginBottom: 4 }}>Evaluation breakdown</CardEyebrow>
              <View style={[vs.evrow, { borderTopWidth: 0, paddingTop: 0 }]}>
                <Text style={vs.evrowEn}>Content Accuracy &amp; Subject Mastery</Text>
                <Text style={vs.evrowEv}>{q.eval.content}</Text>
              </View>
              <View style={vs.evrow}>
                <Text style={vs.evrowEn}>Coherence of Response</Text>
                <Text style={vs.evrowEv}>{q.eval.coherence}</Text>
              </View>
            </View>
          </View>
          <Touchable
            onPress={simulate}
            style={{
              marginTop: 11,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 7,
              backgroundColor: C.surfaceAlt,
              borderRadius: 10,
              paddingVertical: 10,
              paddingHorizontal: 12,
            }}
          >
            <Text style={{ fontFamily: F.sans600, fontSize: 12, color: C.ink }}>
              See how grade is calculated
            </Text>
            <View style={{ marginLeft: 'auto' }}>
              <Icon name="chevR" size={15} color={C.mutedSoft} />
            </View>
          </Touchable>
        </Card>

        <View
          style={{
            flexDirection: 'row',
            backgroundColor: C.surfaceAlt,
            borderWidth: 1,
            borderColor: C.line,
            borderRadius: 11,
            padding: 3,
            gap: 3,
          }}
        >
          <TabBtn
            label="Video Response"
            icon="video"
            on={tab === 'video'}
            onPress={() => setTab('video')}
          />
          {aiHidden ? null : (
            <TabBtn
              label="AI Insights"
              icon="sparkles"
              on={tab === 'insights'}
              onPress={() => setTab('insights')}
            />
          )}
        </View>

        {tab === 'video' ? (
          <VideoTab q={q} player={player} onFs={() => setPfs(true)} />
        ) : (
          <InsightsTab q={q} />
        )}

        <View style={{ flexDirection: 'row', gap: 9 }}>
          <Btn
            label="Previous"
            variant="ghost"
            size="md"
            leftIcon="chevL"
            onPress={() => setRq((v) => Math.max(0, v - 1))}
            style={{ flex: 1, opacity: first ? 0.4 : 1 }}
            disabled={first}
          />
          {last ? (
            <Btn
              label="All questions"
              variant="primary"
              size="md"
              leftIcon="list"
              onPress={() => nav.goBack()}
              style={{ flex: 1 }}
            />
          ) : (
            <Btn
              label="Next"
              variant="primary"
              size="md"
              rightIcon="chevR"
              onPress={() => setRq((v) => Math.min(a.questions.length - 1, v + 1))}
              style={{ flex: 1 }}
            />
          )}
        </View>
      </ScrollView>

      {pfs ? (
        <PlayerFS
          q={q}
          player={player}
          topInset={insets.top}
          bottomInset={insets.bottom}
          onClose={() => setPfs(false)}
        />
      ) : null}
    </View>
  );
};
