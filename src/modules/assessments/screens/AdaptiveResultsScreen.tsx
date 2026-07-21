// Adaptive results — 1:1 with the UPDATED prototype (ability-model redesign).
// Tabs: Overview · Topics · Bloom's · Time · Class · Integrity · Adaptive path.
// The centrepiece is the ability trajectory (theta), not percent correct. The
// Integrity tab is retained (per the brief) though the prototype dropped it.
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { Loader, Touchable } from '@core/components';

import { cardStyle } from '../components';
import { ADA_RESULT } from '../data/results';
import { adaptiveApi } from '../services/adaptiveApi';
import type { AssessmentsStackParamList } from '../types';
import { Icon } from '../Icons';
import {
  AbilityHero,
  AbilitySplit,
  AbilityTopics,
  ClassLeaderboard,
  CorrectnessPattern,
} from '../results/adaptiveParts';
import { abilityModel, accColor, adaComputed, fmtT } from '../results/compute';
import {
  BarRow,
  IntegrityTab,
  type ReviewItem,
  ResultHeader,
  ResultTabs,
  ReviewTab,
  SecLabel,
  StatCard,
} from '../results/parts';
import { FONTS, ST, T, TEAL } from '../theme';

const GRAD = '#4F2C5A'; // adaptive gradient end (prototype TONES.adaptive.grad)
const TABS: [string, string][] = [
  ['overview', 'Overview'],
  ['topics', 'Topics'],
  ['bloom', "Bloom's"],
  ['time', 'Time'],
  ['class', 'Class'],
  ['integrity', 'Integrity'],
  ['review', 'Adaptive path'],
];
const W = 300;
const CH = 70;
const REVIEW_INTRO =
  'Every question the test picked for you, in the order it served them — the difficulty it aimed ' +
  'at, your time against the class average, and the full question. This is what "the test adapted ' +
  'to me" looked like.';

export const AdaptiveResultsScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const tone = TEAL;
  const { params } = useRoute<RouteProp<AssessmentsStackParamList, 'AdaptiveResults'>>();
  const realTestId = params?.testId ?? 0;
  const [tab, setTab] = useState('overview');
  // MOB_012: a REAL adaptive assessment (from a course task) fetches the web's adaptiveGetTest
  // endpoint; the internal prototype/demo (no testId) falls through to the static mock below.
  const resultQ = useQuery({
    queryKey: ['adaptive', 'result', realTestId],
    queryFn: () => adaptiveApi.getTest(realTestId),
    enabled: realTestId > 0,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnReconnect: false,
    meta: { silent: true },
  });

  if (realTestId > 0) {
    // Fetched flow. Loading → loader; no data (or error) → "Test not found" (mirrors the web,
    // which shows exactly that for these empty tests); data present → the rich breakdown isn't
    // wired to this shape yet, so surface the title + a pointer instead of fake data.
    const notFound = resultQ.isError || (resultQ.data != null && !resultQ.data.found);
    if (resultQ.isPending) {
      return (
        <View style={styles.screen}>
          <ResultHeader
            title="Adaptive results"
            sub=""
            rightTop=""
            rightBottom=""
            onBack={() => navigation.goBack()}
            insetsTop={insets.top}
          />
          <Loader />
        </View>
      );
    }
    return (
      <View style={styles.screen}>
        <ResultHeader
          title="Adaptive results"
          sub={resultQ.data?.title ?? ''}
          rightTop=""
          rightBottom=""
          onBack={() => navigation.goBack()}
          insetsTop={insets.top}
        />
        <View style={styles.stateWrap}>
          <Text style={[styles.stateTitle, notFound ? { color: ST.danger } : null]}>
            {notFound ? 'Test not found.' : 'Results are ready'}
          </Text>
          <Text style={styles.stateMsg}>
            {notFound
              ? 'We couldn’t find results for this adaptive test.'
              : 'The detailed adaptive breakdown isn’t available in the app yet — view it on the web.'}
          </Text>
          <Touchable
            accessibilityLabel="Back"
            onPress={() => navigation.goBack()}
            style={styles.stateBack}
          >
            <Text style={styles.stateBackText}>Back</Text>
          </Touchable>
        </View>
      </View>
    );
  }

  const A = ADA_RESULT;
  const d = adaComputed();
  const AB = abilityModel(A.history, A.startDifficulty, A.title || 'ada');

  const reviewItems: ReviewItem[] = A.history.map((h, i) => ({
    q: h.q,
    options: h.options,
    answer: h.answer,
    topic: h.topic,
    bloom: h.bloom,
    sol: h.sol,
    picked: h.picked,
    time: (h.timeMs || 0) / 1000,
    diff: h.d,
    aimedAt: AB.path[i]?.thetaValue,
    timeSec: AB.path[i]?.timeSec,
    classSec: AB.path[i]?.classSec,
  }));
  // Weakest topic (accuracy-sorted) drives the Topics-tab hint.
  const weakest = d.byTopic.length
    ? { topic: d.byTopic[d.byTopic.length - 1]!.topic, acc: d.byTopic[d.byTopic.length - 1]!.acc }
    : null;

  const slowest = Math.max(d.slowest, 0.01);
  const trendX = (i: number): number => (d.trend.length < 2 ? 0 : (i / (d.trend.length - 1)) * W);
  const points = d.trend
    .map((v, i) => `${trendX(i)},${(CH - (v / 100) * CH).toFixed(1)}`)
    .join(' ');

  return (
    <View style={styles.screen}>
      <ResultHeader
        title="Adaptive results"
        sub={A.title}
        rightTop={`${d.pct}%`}
        rightBottom={`${d.correct}/${d.total}`}
        onBack={() => navigation.goBack()}
        insetsTop={insets.top}
      />
      <ResultTabs tabs={TABS} tab={tab} setTab={setTab} tone={tone} />

      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 28 }]}
        showsVerticalScrollIndicator={false}
      >
        {tab === 'overview' ? (
          <>
            <AbilityHero ab={AB} tone={tone} grad={GRAD} />
            <AbilitySplit ab={AB} />
            <CorrectnessPattern path={AB.path} />

            <View style={styles.statgrid}>
              <StatCard v={`${d.correct}/${d.total}`} l="Correct" />
              <StatCard v={`${d.pct}%`} l="Accuracy" c={accColor(d.pct)} />
              <StatCard v={fmtT(d.avgT)} l="Avg / Q" />
              <StatCard v={d.peakLabel} l="Peak level" />
            </View>

            {/* trend */}
            <View style={cardStyle}>
              <SecLabel label="cumulative accuracy" title="Performance trend" />
              <Svg viewBox={`0 0 ${W} ${CH}`} width="100%" height={74} preserveAspectRatio="none">
                <Line x1="0" y1={CH} x2={W} y2={CH} stroke={T.line} strokeWidth={1} />
                {d.trend.length > 1 ? (
                  <Polyline
                    points={points}
                    fill="none"
                    stroke={tone.solid}
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                ) : null}
                {d.H.map((h, i) => (
                  <Circle
                    key={i}
                    cx={trendX(i)}
                    cy={Number((CH - (d.trend[i]! / 100) * CH).toFixed(1))}
                    r={3.5}
                    fill={h.correct ? ST.success : ST.danger}
                  />
                ))}
              </Svg>
              <View style={styles.trendAxis}>
                <Text style={styles.trendAxisText}>Q1</Text>
                <Text style={styles.trendAxisText}>Q{d.total}</Text>
              </View>
            </View>

            {/* by difficulty */}
            <View style={cardStyle}>
              <SecLabel label="how the test adapted" title="By difficulty" />
              {d.byDiff.map((x) => (
                <BarRow key={x.d} label={x.d} sub={`${x.cc}/${x.n}`} pct={x.acc} color={x.c} />
              ))}
              <View style={styles.pathRow}>
                <Text style={styles.pathLabel}>PATH</Text>
                {d.H.map((h, i) => (
                  <View
                    key={i}
                    style={[styles.pathChip, { borderColor: h.correct ? ST.success : ST.danger }]}
                  >
                    <Text style={styles.pathChipText}>{h.d[0]}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.adaptNote}>
                Each correct answer pushed the next question harder; a miss eased it off. You
                reached <Text style={styles.bold}>{d.peakLabel}</Text>.
              </Text>
            </View>

            {/* integrity summary */}
            <View style={cardStyle}>
              <View style={styles.intSummary}>
                <View style={[styles.intSummaryIcon, { backgroundColor: ST.successSoft }]}>
                  <Icon.shield size={20} color={ST.success} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.intSummaryTitle, { color: ST.success }]}>
                    {A.proctor.flagged ? 'Flagged for review' : 'Clean attempt'}
                  </Text>
                  <Text style={styles.intSummarySub}>
                    Monitored, full-screen session · {A.proctor.events.length} events recorded
                  </Text>
                </View>
              </View>
            </View>
          </>
        ) : null}

        {tab === 'topics' ? <AbilityTopics ab={AB} weakest={weakest} /> : null}

        {tab === 'bloom' ? (
          <View style={cardStyle}>
            <SecLabel label="cognitive level" title="Bloom's taxonomy" />
            <Text style={styles.bloomIntro}>
              How you performed across levels of thinking — from recalling facts to higher-order
              reasoning.
            </Text>
            {d.byBloom.map((r) => (
              <BarRow
                key={r.bloom}
                label={r.bloom}
                sub={`${r.c}/${r.n}`}
                pct={r.acc}
                color={accColor(r.acc)}
              />
            ))}
          </View>
        ) : null}

        {tab === 'time' ? (
          <>
            <View style={styles.statgrid}>
              <StatCard v={fmtT(d.avgT)} l="Avg / Q" />
              <StatCard v={fmtT(d.fastest)} l="Fastest" />
              <StatCard v={fmtT(d.slowest)} l="Slowest" />
            </View>
            <View style={cardStyle}>
              <SecLabel label={`${fmtT(d.totalT)} total`} title="Time per question" />
              <View style={styles.timeBars}>
                {d.times.map((s, i) => (
                  <View key={i} style={styles.timeCol}>
                    <View
                      style={[
                        styles.timeBar,
                        {
                          height: Math.max(5, (s / slowest) * 92),
                          backgroundColor: d.H[i]!.correct ? tone.solid : '#D83A2A99',
                        },
                      ]}
                    />
                    <Text style={styles.timeNum}>{i + 1}</Text>
                  </View>
                ))}
              </View>
              <View style={styles.timeLegend}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendSquare, { backgroundColor: tone.solid }]} />
                  <Text style={styles.legendText}>Correct</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendSquare, { backgroundColor: '#D83A2A99' }]} />
                  <Text style={styles.legendText}>Wrong</Text>
                </View>
              </View>
            </View>
          </>
        ) : null}

        {tab === 'class' ? <ClassLeaderboard ab={AB} tone={tone} /> : null}

        {tab === 'integrity' ? <IntegrityTab proctor={A.proctor} /> : null}

        {tab === 'review' ? (
          <ReviewTab items={reviewItems} tone={tone} intro={REVIEW_INTRO} />
        ) : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  body: { padding: 16, gap: 14 },
  statgrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  trendAxis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  trendAxisText: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
  pathRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 10, flexWrap: 'wrap' },
  pathLabel: { fontSize: 9, fontFamily: FONTS.mono, color: T.mutedSoft, marginRight: 3 },
  pathChip: {
    width: 18,
    height: 18,
    borderRadius: 5,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  pathChipText: { fontSize: 9, fontFamily: FONTS.monoBold, color: T.ink },
  adaptNote: { fontSize: 11, color: T.mutedSoft, marginTop: 9, lineHeight: 17 },
  bold: { fontFamily: FONTS.sansBold, color: T.ink },
  intSummary: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  intSummaryIcon: {
    width: 40,
    height: 40,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  intSummaryTitle: { fontSize: 13, fontFamily: FONTS.sansBold },
  intSummarySub: { fontSize: 11.5, color: T.muted, marginTop: 1 },
  bloomIntro: { fontSize: 12, color: T.muted, lineHeight: 18, marginTop: 4, marginBottom: 14 },
  timeBars: { flexDirection: 'row', alignItems: 'flex-end', gap: 5, height: 110 },
  timeCol: { flex: 1, alignItems: 'center', gap: 3, minWidth: 0 },
  timeBar: { width: '100%', maxWidth: 22, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  timeNum: { fontSize: 8, fontFamily: FONTS.mono, color: T.mutedSoft },
  timeLegend: { flexDirection: 'row', gap: 16, marginTop: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendSquare: { width: 9, height: 9, borderRadius: 2 },
  legendText: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.muted },
  // MOB_012 fetched-flow states (loading handled by <Loader/>; these cover not-found / ready).
  stateWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12 },
  stateTitle: { fontSize: 18, fontFamily: FONTS.sansBold, color: T.ink },
  stateMsg: { fontSize: 13.5, color: T.muted, textAlign: 'center', maxWidth: 320, lineHeight: 20 },
  stateBack: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 26,
    backgroundColor: T.surface,
  },
  stateBackText: { fontSize: 15, fontFamily: FONTS.sansSemibold, color: T.ink },
});
