// Catch-up track runner — auto-built step timeline (read / watch / practice /
// checkpoint), each opening an in-screen step-detail overlay, then a celebration.
// 1:1 with the prototype TrackRunner. Step-detail is a local overlay (not a route)
// so step-completion state stays co-located, matching the prototype's behaviour.
import { useEffect, useMemo, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Touchable } from '@core/components';

import { Celebration } from '../Celebration';
import { MiniQuiz } from '../components/MiniQuiz';
import { PrimaryButton, Ring } from '../components';
import { Icon } from '../Icons';
import { buildTrack, getQuestions, readContent } from '../services/fakeData';
import { C, FONTS, ST, T, TRACK_STEP_KINDS, inkOn } from '../theme';
import type { CatchupStackParamList } from '../types';

type Nav = NativeStackNavigationProp<CatchupStackParamList>;
type Rt = RouteProp<CatchupStackParamList, 'TrackRunner'>;

// Measured linear-gradient rectangle (RN has no CSS gradient) — the video poster.
const GradientRect = ({ from, to }: { from: string; to: string }): JSX.Element => {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const id = `vid-${from}-${to}`.replace(/[^a-z0-9-]/gi, '');
  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((q) => (q.w === width && q.h === height ? q : { w: width, h: height }));
      }}
    >
      {size.w > 0 ? (
        <Svg width={size.w} height={size.h}>
          <Defs>
            <LinearGradient
              id={id}
              x1="0"
              y1="0"
              x2={size.w}
              y2={size.h}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0" stopColor={from} />
              <Stop offset="1" stopColor={to} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={size.w} height={size.h} fill={`url(#${id})`} />
        </Svg>
      ) : null}
    </View>
  );
};

export const TrackRunnerScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Rt>();
  const { topic, course } = params;
  const tone = C.orange;

  const steps = useMemo(() => buildTrack(topic), [topic]);
  const qs = useMemo(() => getQuestions(topic), [topic]);
  const [done, setDone] = useState<boolean[]>(() => steps.map(() => false));
  const [active, setActive] = useState<number | null>(null);
  const [celebrate, setCelebrate] = useState(false);

  const completed = done.filter(Boolean).length;
  const allDone = completed === steps.length;

  const finishStep = (i: number): void => {
    setDone((d) => {
      const n = [...d];
      n[i] = true;
      return n;
    });
    const nextIdx = steps.findIndex((_, j) => j > i && !done[j]);
    setActive(nextIdx > -1 ? nextIdx : null);
  };
  const finish = (): void => setCelebrate(true);

  // Android hardware back: while a step detail is open, close it instead of popping
  // the whole runner (matches the prototype's overlay back). iOS uses the on-screen
  // back button; disable the swipe-to-pop gesture while a step is open (below).
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (active != null) {
        setActive(null);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [active]);
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: active == null });
  }, [active, navigation]);

  return (
    <View style={styles.root}>
      {/* ── STEP LIST ── */}
      <View style={[styles.header, { paddingTop: 14 + insets.top }]}>
        <Touchable
          accessibilityLabel="Close"
          onPress={() => navigation.goBack()}
          style={styles.iconBtn}
        >
          <Icon.x size={16} color={T.muted} />
        </Touchable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.hTitle}>Catch-up track</Text>
          <Text style={styles.hSub} numberOfLines={1}>
            {topic}
            {course ? ` · ${course}` : ''}
          </Text>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.summaryRow}>
          <Ring
            value={Math.round((completed / steps.length) * 100)}
            size={50}
            stroke={6}
            color={tone.solid}
          >
            <Text style={styles.ringLabel}>
              {completed}/{steps.length}
            </Text>
          </Ring>
          <View>
            <Text style={styles.summaryTitle}>
              {allDone ? 'All steps done' : 'Open a step to begin'}
            </Text>
            <Text style={styles.summarySub}>Auto-built from your weak spots · ~25 min</Text>
          </View>
        </View>

        <View>
          {steps.map((st, i) => {
            const k = TRACK_STEP_KINDS[st.kind]!;
            const KI = Icon[k.icon];
            const isDone = done[i];
            const last = i === steps.length - 1;
            return (
              <View key={i} style={styles.stepRow}>
                <View style={styles.stepRail}>
                  <View
                    style={[
                      styles.stepMarker,
                      {
                        borderWidth: isDone ? 0 : 1.5,
                        borderColor: k.tone.solid,
                        backgroundColor: isDone ? k.tone.solid : k.tone.soft,
                      },
                    ]}
                  >
                    {isDone ? (
                      <Icon.check size={15} color={inkOn(k.tone.solid)} />
                    ) : (
                      <KI size={14} color={k.tone.solid} />
                    )}
                  </View>
                  {!last ? <View style={styles.stepConnector} /> : null}
                </View>
                <Touchable
                  accessibilityLabel={st.title}
                  onPress={() => setActive(i)}
                  style={[styles.stepCardWrap, { marginBottom: last ? 0 : 12 }]}
                >
                  <View
                    style={[
                      styles.stepCard,
                      { borderColor: isDone ? `${k.tone.solid}55` : T.line },
                    ]}
                  >
                    <View style={styles.stepBadgeRow}>
                      <Text
                        style={[
                          styles.stepKind,
                          { color: k.tone.ink, backgroundColor: k.tone.soft },
                        ]}
                      >
                        {k.label}
                      </Text>
                      <Text style={styles.stepMins}>{st.mins} min</Text>
                      {isDone ? <Text style={styles.stepDone}>DONE</Text> : null}
                    </View>
                    <View style={styles.stepBody}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.stepTitle}>{st.title}</Text>
                        <Text style={styles.stepDetail}>{st.detail}</Text>
                      </View>
                      <View style={styles.stepOpen}>
                        <Text style={[styles.stepOpenText, { color: k.tone.ink }]}>
                          {isDone ? 'Review' : 'Open'}
                        </Text>
                        <Icon.arrowRight size={13} color={k.tone.solid} />
                      </View>
                    </View>
                  </View>
                </Touchable>
              </View>
            );
          })}
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <PrimaryButton
          label={allDone ? 'Finish & log outcome' : `${steps.length - completed} steps left`}
          leftIcon="check"
          tone={tone}
          onPress={finish}
          disabled={!allDone}
          style={{ width: '100%' }}
        />
      </View>

      {/* ── STEP DETAIL (overlay) ── */}
      {active != null ? (
        <StepDetail
          index={active}
          topic={topic}
          tone={tone}
          questions={qs}
          onBack={() => setActive(null)}
          onFinish={() => finishStep(active)}
        />
      ) : null}

      <Celebration
        visible={celebrate}
        onClose={() => {
          setCelebrate(false);
          navigation.goBack();
        }}
        xp={40}
        accent={tone}
        title="Catch-up complete!"
        subtitle={`${topic} — gap closed.`}
      />
    </View>
  );
};

// ── Step detail overlay ─────────────────────────────────────────────
const StepDetail = ({
  index,
  topic,
  tone,
  questions,
  onBack,
  onFinish,
}: {
  index: number;
  topic: string;
  tone: (typeof C)['orange'];
  questions: ReturnType<typeof getQuestions>;
  onBack: () => void;
  onFinish: () => void;
}): JSX.Element => {
  const insets = useSafeAreaInsets();
  const steps = useMemo(() => buildTrack(topic), [topic]);
  const st = steps[index]!;
  const k = TRACK_STEP_KINDS[st.kind]!;

  return (
    <View style={styles.detailRoot}>
      <View style={[styles.detailHeader, { paddingTop: 12 + insets.top }]}>
        <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.iconBtn}>
          <Icon.chevronLeft size={17} color={T.muted} />
        </Touchable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.detailEyebrow, { color: k.tone.ink }]}>
            {k.label} · step {index + 1} of {steps.length}
          </Text>
          <Text style={styles.detailTitle} numberOfLines={1}>
            {st.title}
          </Text>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 18,
          paddingBottom: 24 + insets.bottom,
          gap: 14,
        }}
        showsVerticalScrollIndicator={false}
      >
        {st.kind === 'read' ? (
          <>
            {readContent(topic).map((para, i) => (
              <Text key={i} style={styles.readPara}>
                {para}
              </Text>
            ))}
            <PrimaryButton
              label="Mark as read"
              leftIcon="check"
              tone={tone}
              onPress={onFinish}
              style={{ marginTop: 4 }}
            />
          </>
        ) : null}

        {st.kind === 'watch' ? (
          <>
            <View style={styles.videoBox}>
              <View style={styles.videoPoster}>
                <GradientRect from={tone.solid} to={tone.ink} />
                <View style={styles.playCircle}>
                  <Icon.play size={26} color="#fff" />
                </View>
                <Text style={styles.videoDur}>6:00</Text>
              </View>
            </View>
            <Text style={styles.watchText}>
              A worked example walks through a representative {topic} problem end to end, pausing at
              each decision so you can see the reasoning, not just the answer.
            </Text>
            <PrimaryButton
              label="Mark as watched"
              leftIcon="check"
              tone={tone}
              onPress={onFinish}
            />
          </>
        ) : null}

        {st.kind === 'practice' ? (
          <>
            <Text style={styles.leadText}>
              Answer all {questions.length} questions, then submit to see how you did with
              explanations for each.
            </Text>
            <MiniQuiz
              questions={questions}
              tone={tone}
              ctaLabel="Save practice & continue"
              onComplete={onFinish}
            />
          </>
        ) : null}

        {st.kind === 'checkpoint' ? (
          <>
            <View style={[styles.checkpointNote, { backgroundColor: tone.soft }]}>
              <Icon.flag size={14} color={tone.solid} />
              <Text style={[styles.checkpointNoteText, { color: tone.ink }]}>
                A short recheck to confirm the gap actually closed.
              </Text>
            </View>
            <MiniQuiz
              questions={questions.slice(0, 2)}
              tone={tone}
              ctaLabel="Finish checkpoint"
              onComplete={onFinish}
            />
          </>
        ) : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  header: {
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hTitle: { fontFamily: FONTS.serif, fontSize: 19, color: T.ink, lineHeight: 22 },
  hSub: { fontSize: 11.5, color: T.muted, marginTop: 2 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 16 },
  ringLabel: { fontSize: 11, fontFamily: FONTS.monoBold, color: T.ink },
  summaryTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  summarySub: { fontSize: 11.5, color: T.muted, marginTop: 1 },
  stepRow: { flexDirection: 'row', gap: 11, alignItems: 'stretch' },
  stepRail: { alignItems: 'center' },
  stepMarker: {
    width: 30,
    height: 30,
    borderRadius: 9,
    marginTop: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepConnector: { flex: 1, width: 2, backgroundColor: T.line, marginTop: 2 },
  stepCardWrap: { flex: 1, minWidth: 0 },
  stepCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  stepBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 3 },
  stepKind: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },
  stepMins: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  stepDone: { marginLeft: 'auto', fontSize: 9.5, fontFamily: FONTS.monoBold, color: ST.success },
  stepBody: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  stepDetail: { fontSize: 12, color: T.muted, lineHeight: 18, marginTop: 3 },
  stepOpen: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepOpenText: { fontSize: 11.5, fontFamily: FONTS.sansBold },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  // detail overlay
  detailRoot: { ...StyleSheet.absoluteFillObject, backgroundColor: T.bg, zIndex: 20 },
  detailHeader: {
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  detailEyebrow: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  detailTitle: { fontSize: 15, fontFamily: FONTS.sansBold, color: T.ink, marginTop: 1 },
  readPara: { fontSize: 14.5, color: T.ink, lineHeight: 25 },
  videoBox: { borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: T.line },
  videoPoster: { aspectRatio: 16 / 9, alignItems: 'center', justifyContent: 'center' },
  playCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoDur: {
    position: 'absolute',
    bottom: 10,
    right: 12,
    fontSize: 11,
    fontFamily: FONTS.mono,
    color: '#fff',
    backgroundColor: 'rgba(0,0,0,0.35)',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 6,
    overflow: 'hidden',
  },
  watchText: { fontSize: 13.5, color: T.muted, lineHeight: 22 },
  leadText: { fontSize: 13, color: T.muted, lineHeight: 21 },
  checkpointNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 13,
  },
  checkpointNoteText: { flex: 1, fontSize: 12.5, lineHeight: 18 },
});
