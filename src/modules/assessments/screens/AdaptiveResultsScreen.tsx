// Adaptive results — 1:1 with the prototype + the Integrity tab copied from the
// objective design (per the brief). Tabs: Overview · Topics · Bloom's · Time ·
// Integrity · Review.
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { cardStyle, GradientFill } from '../components';
import { ADA_RESULT } from '../data/results';
import { Icon } from '../Icons';
import { accColor, adaComputed, fmtT } from '../results/compute';
import {
  BarRow,
  IntegrityTab,
  type ReviewItem,
  ResultHeader,
  ResultTabs,
  ReviewTab,
  Ring,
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
  ['integrity', 'Integrity'],
  ['review', 'Review'],
];
const W = 300;
const CH = 70;

export const AdaptiveResultsScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const tone = TEAL;
  const A = ADA_RESULT;
  const d = adaComputed();
  const [tab, setTab] = useState('overview');

  const reviewItems: ReviewItem[] = A.history.map((h) => ({
    q: h.q,
    options: h.options,
    answer: h.answer,
    topic: h.topic,
    bloom: h.bloom,
    sol: h.sol,
    picked: h.picked,
    time: (h.timeMs || 0) / 1000,
    diff: h.d,
  }));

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
            <View style={styles.heroCard}>
              <GradientFill from={tone.solid} to={GRAD} />
              <Ring
                pct={d.pct}
                size={76}
                stroke={9}
                color="#fff"
                track="rgba(255,255,255,0.25)"
                inner="#fff"
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.heroEyebrow}>Test complete · peak {d.peakLabel}</Text>
                <Text style={styles.heroBig}>
                  {d.correct} <Text style={styles.heroBigSub}>/ {d.total} correct</Text>
                </Text>
                <Text style={styles.heroSub}>
                  {fmtT(d.totalT)} taken · {d.byTopic.length} topic
                  {d.byTopic.length !== 1 ? 's' : ''}
                </Text>
              </View>
            </View>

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

        {tab === 'topics' ? (
          <View style={cardStyle}>
            <SecLabel label={`${d.byTopic.length} topics`} title="Accuracy by topic" />
            {d.byTopic.map((r) => (
              <BarRow
                key={r.topic}
                label={r.topic}
                sub={`${r.c}/${r.n}`}
                pct={r.acc}
                color={accColor(r.acc)}
              />
            ))}
            {d.byTopic.length && d.byTopic[d.byTopic.length - 1]!.acc < 60 ? (
              <View style={styles.noteBox}>
                <Text style={styles.noteText}>
                  Weakest topic:{' '}
                  <Text style={styles.bold}>{d.byTopic[d.byTopic.length - 1]!.topic}</Text>.
                  Consider a focused practice quiz here.
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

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

        {tab === 'integrity' ? <IntegrityTab proctor={A.proctor} /> : null}

        {tab === 'review' ? <ReviewTab items={reviewItems} tone={tone} /> : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  body: { padding: 16, gap: 14 },
  heroCard: {
    borderRadius: 16,
    paddingVertical: 17,
    paddingHorizontal: 18,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  heroEyebrow: {
    fontSize: 11,
    fontFamily: FONTS.mono,
    color: 'rgba(255,255,255,0.9)',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  heroBig: { fontSize: 28, fontFamily: FONTS.serif, color: '#fff', lineHeight: 29, marginTop: 1 },
  heroBigSub: { fontSize: 16, color: 'rgba(255,255,255,0.8)' },
  heroSub: { fontSize: 12, color: 'rgba(255,255,255,0.95)', marginTop: 2 },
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
  noteBox: {
    marginTop: 6,
    backgroundColor: T.surfaceAlt,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  noteText: { fontSize: 12, color: T.muted, lineHeight: 18 },
  bloomIntro: { fontSize: 12, color: T.muted, lineHeight: 18, marginTop: 4, marginBottom: 14 },
  timeBars: { flexDirection: 'row', alignItems: 'flex-end', gap: 5, height: 110 },
  timeCol: { flex: 1, alignItems: 'center', gap: 3, minWidth: 0 },
  timeBar: { width: '100%', maxWidth: 22, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  timeNum: { fontSize: 8, fontFamily: FONTS.mono, color: T.mutedSoft },
  timeLegend: { flexDirection: 'row', gap: 16, marginTop: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendSquare: { width: 9, height: 9, borderRadius: 2 },
  legendText: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.muted },
});
