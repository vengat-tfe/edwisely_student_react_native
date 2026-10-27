// Adaptive results — wired to the real adaptive-results API (Adaptive_Result_FRONTEND_HANDOFF).
// The redesigned ability-model UI (theta hero, ability split, class leaderboard, topic mastery,
// adaptive path) is fed by real server data — no synthetic cohort. `percentage` is an ABILITY
// score (difficulty-adjusted), never percent-correct; accuracy is shown separately.
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { EmptyState, ErrorState, Loader } from '@core/components';

import { cardStyle } from '../components';
import { Icon } from '../Icons';
import {
  AbilityHero,
  AbilitySplit,
  AbilityTopics,
  ClassLeaderboard,
  CorrectnessPattern,
} from '../results/adaptiveParts';
import { accColor, fmtT } from '../results/compute';
import {
  BarRow,
  type ReviewItem,
  ResultHeader,
  ResultTabs,
  ReviewTab,
  SecLabel,
  StatCard,
} from '../results/parts';
import { useAdaptiveResults, useAdaptiveReview } from '../hooks/useAdaptiveResults';
import type { AdaptiveResultsVM, AdaptiveReviewQ } from '../services/adaptiveResultsApi';
import type { AssessmentsStackParamList, Difficulty } from '../types';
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

const asDifficulty = (v: string): Difficulty | undefined =>
  v === 'Easy' || v === 'Medium' || v === 'Hard' ? v : undefined;

export const AdaptiveResultsScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const { params } = useRoute<RouteProp<AssessmentsStackParamList, 'AdaptiveResults'>>();
  const insets = useSafeAreaInsets();
  const tone = TEAL;
  const testId = params?.testId ?? 0;
  const resultsQ = useAdaptiveResults(testId);
  const [tab, setTab] = useState('overview');
  const reviewQ = useAdaptiveReview(testId, tab === 'review');

  if (resultsQ.isLoading) {
    return (
      <View style={styles.screen}>
        <Loader
          label="Loading your results…"
          color={tone.solid}
          labelStyle={{ fontFamily: FONTS.serif }}
        />
      </View>
    );
  }
  // Not viewable yet: an error/empty response, or the backend's explicit `results: 0` (class
  // analytics cron hasn't run). Show the release time when test_details carries one.
  if (resultsQ.isError || !resultsQ.data || !resultsQ.data.ready) {
    const releaseLabel = resultsQ.data?.releaseLabel;
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <ResultHeader
          title={resultsQ.data?.title ?? 'Adaptive results'}
          sub=""
          rightTop=""
          rightBottom=""
          onBack={() => navigation.goBack()}
          insetsTop={insets.top}
        />
        <EmptyState
          title="Results aren't ready yet"
          body={
            releaseLabel
              ? `Results will be released on ${releaseLabel}.`
              : 'Your adaptive results will appear here once grading is complete.'
          }
        />
      </View>
    );
  }

  const { title, ab: AB, d }: AdaptiveResultsVM = resultsQ.data;

  const weakest = d.byTopic.length
    ? { topic: d.byTopic[d.byTopic.length - 1]!.topic, acc: d.byTopic[d.byTopic.length - 1]!.acc }
    : null;

  const reviewData: AdaptiveReviewQ[] = reviewQ.data ?? [];
  const reviewItems: ReviewItem[] = reviewData.map((q, i) => ({
    q: q.q,
    options: q.options,
    answer: q.answer,
    topic: AB.topics[0]?.topic ?? '',
    sol: q.sol,
    picked: q.picked,
    qImg: q.qImg,
    optionImgs: q.optionImgs,
    solImg: q.solImg,
    time: AB.path[i]?.timeSec ?? 0,
    diff: asDifficulty(d.perQ[i]?.diff ?? ''),
    aimedAt: AB.path[i]?.thetaValue,
    timeSec: AB.path[i]?.timeSec,
    classSec: AB.path[i]?.classSec,
  }));

  const slowest = Math.max(d.slowest, 0.01);
  const trendX = (i: number): number =>
    d.cumTrend.length < 2 ? 0 : (i / (d.cumTrend.length - 1)) * W;
  const points = d.cumTrend
    .map((v, i) => `${trendX(i)},${(CH - (v / 100) * CH).toFixed(1)}`)
    .join(' ');

  return (
    <View style={styles.screen}>
      <ResultHeader
        title="Adaptive results"
        sub={title}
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
            {/* Grade + learning efficiency (handoff Flow 12) — only when the backend sends them. */}
            {d.grade != null || d.learningEfficiency != null ? (
              <View style={styles.statgrid}>
                {d.grade != null ? <StatCard v={d.grade} l="Grade" /> : null}
                {d.learningEfficiency != null ? (
                  <StatCard v={`${d.learningEfficiency}%`} l="Learning efficiency" />
                ) : null}
              </View>
            ) : null}

            {/* trend */}
            <View style={cardStyle}>
              <SecLabel label="cumulative accuracy" title="Performance trend" />
              <Svg viewBox={`0 0 ${W} ${CH}`} width="100%" height={74} preserveAspectRatio="none">
                <Line x1="0" y1={CH} x2={W} y2={CH} stroke={T.line} strokeWidth={1} />
                {d.cumTrend.length > 1 ? (
                  <Polyline
                    points={points}
                    fill="none"
                    stroke={tone.solid}
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                ) : null}
                {d.perQ.map((p, i) => (
                  <Circle
                    key={i}
                    cx={trendX(i)}
                    cy={Number((CH - ((d.cumTrend[i] ?? 0) / 100) * CH).toFixed(1))}
                    r={3.5}
                    fill={p.correct ? ST.success : p.skipped ? T.mutedSoft : ST.danger}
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
                {d.perQ.map((p, i) => (
                  <View
                    key={i}
                    style={[
                      styles.pathChip,
                      {
                        borderColor: p.correct ? ST.success : p.skipped ? T.mutedSoft : ST.danger,
                      },
                    ]}
                  >
                    <Text style={styles.pathChipText}>{p.diff[0]}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.adaptNote}>
                Each correct answer pushed the next question harder; a miss eased it off. You
                reached <Text style={styles.bold}>{d.peakLabel}</Text>.
              </Text>
            </View>

            {/* integrity summary — placeholder until the backend ships proctoring data */}
            <View style={cardStyle}>
              <View style={styles.intSummary}>
                <View style={[styles.intSummaryIcon, { backgroundColor: T.surfaceAlt }]}>
                  <Icon.shield size={20} color={T.mutedSoft} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.intSummaryTitle, { color: T.muted }]}>
                    {d.integrityAvailable ? 'Clean attempt' : 'Integrity — not available'}
                  </Text>
                  <Text style={styles.intSummarySub}>
                    {d.integrityAvailable
                      ? 'Monitored, full-screen session'
                      : 'Proctoring data isn’t available for this attempt yet.'}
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
                          backgroundColor: d.perQ[i]?.correct
                            ? tone.solid
                            : d.perQ[i]?.skipped
                              ? `${T.mutedSoft}99`
                              : '#D83A2A99',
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

        {tab === 'integrity' ? (
          <View style={cardStyle}>
            <SecLabel label="proctoring" title="Integrity" />
            <Text style={styles.bloomIntro}>
              Integrity / proctoring data isn’t available for adaptive attempts yet.
            </Text>
          </View>
        ) : null}

        {tab === 'review' ? (
          reviewQ.isLoading ? (
            <View style={styles.tabLoading}>
              <Loader label="Loading your answers…" color={tone.solid} />
            </View>
          ) : reviewQ.isError ? (
            <ErrorState error={reviewQ.error} onRetry={() => void reviewQ.refetch()} />
          ) : (
            <ReviewTab items={reviewItems} tone={tone} intro={REVIEW_INTRO} />
          )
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
  tabLoading: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
});
