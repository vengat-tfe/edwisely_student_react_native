// Objective results — 1:1 with the prototype. Tabs: Overview · Topics · Bloom's ·
// Time · Integrity · Review.
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader, Touchable } from '@core/components';
import { showAlert } from '@core/utils';

import { cardStyle, GradientFill } from '../components';
import { objErrorMessage, useObjectiveResults } from '../hooks/useObjectiveTest';
import type { ObjResultVM } from '../services/objectiveApi';
import { Icon } from '../Icons';
import { accColor, fmtT } from '../results/compute';
import {
  BarRow,
  Callout,
  IntegrityTab,
  type ReviewItem,
  ResultHeader,
  ResultTabs,
  ReviewTab,
  Ring,
  SecLabel,
  StatCard,
} from '../results/parts';
import type { AssessmentsStackParamList } from '../types';
import { FONTS, ORANGE, ST, T } from '../theme';

const GRAD = '#4A2858'; // objective gradient end (prototype TONES.objective.grad)
const TABS: [string, string][] = [
  ['overview', 'Overview'],
  ['topics', 'Topics'],
  ['bloom', "Bloom's"],
  ['time', 'Time'],
  ['integrity', 'Integrity'],
  ['review', 'Review'],
];

export const ObjectiveResultsScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { params } = useRoute<RouteProp<AssessmentsStackParamList, 'ObjectiveResults'>>();
  const tone = ORANGE;
  const [tab, setTab] = useState('overview');
  // Time-chart tooltip: which bar is selected (null = none) + measured widths for centering it.
  const [tipIdx, setTipIdx] = useState<number | null>(null);
  const [chartW, setChartW] = useState(0);
  const [tipW, setTipW] = useState(0);
  const resultsQ = useObjectiveResults(params.testId);

  // A terminal error (403 results-not-released / not-enrolled / 404 / …) → show the backend
  // message and close the page on OK. Fires once.
  const alertedRef = useRef(false);
  useEffect(() => {
    if (!resultsQ.isError || alertedRef.current) return;
    alertedRef.current = true;
    showAlert(objErrorMessage(resultsQ.error), () => navigation.goBack());
  }, [resultsQ.isError, resultsQ.error, navigation]);

  if (!resultsQ.data) {
    // Loading, or error (the alert above closes the page) — just show the loader meanwhile.
    return (
      <View style={styles.screen}>
        <ResultHeader
          title="Test results"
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

  const { result: A, computed: d, showAnswers }: ObjResultVM = resultsQ.data;

  const reviewItems: ReviewItem[] = A.questions.map((q, i) => ({
    q: q.q,
    options: q.options,
    answer: q.answer,
    topic: q.topic,
    bloom: q.bloom,
    sol: q.sol,
    picked: A.answers[i] ?? null,
    time: A.perQ[i] ?? 0,
  }));

  // Marking-note labels: a single value, or a "min–max" range when per-question marks vary.
  // negLabel is null when there's no negative marking (0) so the "−Y per wrong" clause is hidden.
  const posLabel =
    A.marksPerQMax && A.marksPerQMax > A.marksPerQ
      ? `${A.marksPerQ}–${A.marksPerQMax}`
      : `${A.marksPerQ}`;
  const negLabel =
    A.negativeMark > 0
      ? A.negativeMarkMax && A.negativeMarkMax > A.negativeMark
        ? `${A.negativeMark}–${A.negativeMarkMax}`
        : `${A.negativeMark}`
      : null;
  // With multiple parts each part can carry its OWN marking, so a single "+X per correct / −Y per
  // wrong" is misleading — drop that clause and show only the net score + pass mark.
  const markingNote =
    d.bySection.length > 1
      ? ''
      : `Marking: +${posLabel} per correct${negLabel ? `, −${negLabel} per wrong` : ''}. `;

  // Time-tab pacing note. If the slowest question (server-identified via d.slowestI) ran clearly
  // longer than the average (≥1.5×), call it out by number; otherwise keep the neutral "even pace".
  const slowestSec = d.slowestI >= 0 ? (d.perQ[d.slowestI] ?? 0) : 0;
  const paceNote =
    d.slowestI >= 0 && d.avgT > 0 && slowestSec >= d.avgT * 1.5
      ? `Q${d.slowestI + 1} took noticeably longer than your average — worth reviewing your approach there.`
      : 'Your pace was fairly even across questions.';

  return (
    <View style={styles.screen}>
      <ResultHeader
        title="Test results"
        sub={A.title}
        rightTop={`${d.pct}%`}
        rightBottom={`${d.marks}/${A.totalMarks}`}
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
            {/* gradient hero card */}
            <View style={styles.heroCard}>
              <GradientFill from={tone.solid} to={GRAD} />
              <View style={styles.heroRow}>
                <Ring
                  pct={d.pct}
                  size={76}
                  stroke={9}
                  color="#fff"
                  track="rgba(255,255,255,0.25)"
                  inner="#fff"
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.heroEyebrow}>{d.passed ? 'Passed' : 'Keep practising'}</Text>
                  <Text style={styles.heroBig}>
                    {d.marks} <Text style={styles.heroBigSub}>/ {A.totalMarks}</Text>
                  </Text>
                  <Text style={styles.heroSub}>
                    {d.correct} correct · {d.wrong} wrong · {d.skipped} unanswered
                  </Text>
                </View>
              </View>
              <View style={styles.heroStats}>
                {[
                  [`${d.accAtt}%`, 'Accuracy'],
                  [fmtT(d.timeUsed), 'Time used'],
                  [`${A.proctor.warnings}`, 'Flags'],
                ].map(([v, l]) => (
                  <View key={l} style={styles.heroStat}>
                    <Text style={styles.heroStatV}>{v}</Text>
                    <Text style={styles.heroStatL}>{l}</Text>
                  </View>
                ))}
              </View>
            </View>

            {/* stat grid */}
            <View style={styles.statgrid}>
              <StatCard v={d.correct} l="correct" c={ST.success} />
              <StatCard v={d.wrong} l="wrong" c={ST.danger} />
              <StatCard v={d.skipped} l="skipped" c={T.muted} />
              {/* Penalty display: normalise to a magnitude so we always show ONE leading "−"
                (the server may send it already signed, e.g. "-0.25" → guard against "−-0.25"),
                and no penalty → plain "0" in muted, not "−0.00" in red. */}
              {(() => {
                const mag = Math.abs(d.penalty);
                return (
                  <StatCard
                    v={mag > 0 ? `−${mag.toFixed(2)}` : '0'}
                    l="penalty"
                    c={mag > 0 ? ST.danger : T.muted}
                  />
                );
              })()}
              <StatCard v={`${d.accAtt}%`} l="accuracy" c={accColor(d.accAtt)} />
            </View>

            {/* answer breakdown */}
            <View style={cardStyle}>
              <SecLabel label="how you answered" title="Answer breakdown" />
              <View style={styles.breakBar}>
                {(
                  [
                    [d.correct, ST.success],
                    [d.wrong, ST.danger],
                    [d.skipped, T.mutedSoft],
                  ] as [number, string][]
                )
                  .filter((p) => p[0] > 0)
                  .map((p, i) => (
                    <View key={i} style={{ flex: p[0], backgroundColor: p[1] }} />
                  ))}
              </View>
              <View style={styles.legendRow}>
                {(
                  [
                    ['Correct', d.correct, ST.success],
                    ['Wrong', d.wrong, ST.danger],
                    ['Skipped', d.skipped, T.mutedSoft],
                  ] as [string, number, string][]
                ).map(([l, v, c]) => (
                  <View key={l} style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: c }]} />
                    <Text style={styles.legendText}>
                      {l} · <Text style={styles.legendNum}>{v}</Text>
                    </Text>
                  </View>
                ))}
              </View>
              <Text style={styles.breakNote}>
                {markingNote}Net{' '}
                <Text style={styles.bold}>
                  {d.marks}/{A.totalMarks}
                </Text>
                , pass mark {A.passPct}%.
              </Text>
            </View>

            {/* sections */}
            <View style={cardStyle}>
              <SecLabel label="section-wise" title="Performance by section" />
              {d.bySection.map((s) => (
                <BarRow
                  key={s.name}
                  label={s.name}
                  sub={`${s.correct}/${s.total}`}
                  pct={s.pct}
                  color={accColor(s.pct)}
                />
              ))}
            </View>

            {/* integrity summary */}
            <View style={cardStyle}>
              <View style={styles.intSummary}>
                <View
                  style={[
                    styles.intSummaryIcon,
                    { backgroundColor: A.proctor.warnings > 0 ? ST.warningSoft : ST.successSoft },
                  ]}
                >
                  <Icon.shield size={20} color={A.proctor.warnings > 0 ? ST.warning : ST.success} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.intSummaryTitle,
                      { color: A.proctor.warnings > 0 ? ST.warning : ST.success },
                    ]}
                  >
                    {A.proctor.warnings > 0 ? 'Minor warnings logged' : 'Clean attempt'}
                  </Text>
                  <Text style={styles.intSummarySub}>
                    {A.proctor.warnings} warning{A.proctor.warnings === 1 ? '' : 's'} ·{' '}
                    {A.proctor.events.length} event{A.proctor.events.length === 1 ? '' : 's'}{' '}
                    recorded
                  </Text>
                </View>
                <Touchable
                  accessibilityLabel="View log"
                  onPress={() => setTab('integrity')}
                  style={styles.viewLog}
                >
                  <Text style={styles.viewLogText}>View log</Text>
                </Touchable>
              </View>
            </View>

            {d.weakTopic && d.weakTopic.pct < 100 ? (
              <Callout
                bg={tone.soft}
                border={`${tone.solid}4D`}
                icon={<Icon.bulb size={17} color={tone.solid} />}
              >
                Your weakest area was <Text style={styles.bold}>{d.weakTopic.k}</Text> (
                {d.weakTopic.pct}%). A short practice set here would lift your readiness fastest.
              </Callout>
            ) : null}
          </>
        ) : null}

        {tab === 'topics' ? (
          <View style={cardStyle}>
            <SecLabel label={`${d.byTopic.length} topics covered`} title="Accuracy by topic" />
            {d.byTopic.map((r) => (
              <BarRow
                key={r.k}
                label={r.k}
                sub={`${r.correct}/${r.total}`}
                pct={r.pct}
                color={accColor(r.pct)}
              />
            ))}
            {/* Strongest/Weakest only makes sense with 3+ topics — with 1 or 2 it's redundant
                (1 topic → the same topic is both; 2 → it just restates the two rows). */}
            {d.byTopic.length > 2 && d.weakTopic && d.byTopic[0] ? (
              <View style={styles.noteBox}>
                <Text style={styles.noteText}>
                  Strongest: <Text style={styles.bold}>{d.byTopic[0].k}</Text> ({d.byTopic[0].pct}%)
                  · Weakest: <Text style={styles.bold}>{d.weakTopic.k}</Text> ({d.weakTopic.pct}%).
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {tab === 'bloom' ? (
          <View style={cardStyle}>
            <SecLabel label="cognitive levels" title="Accuracy by Bloom's level" />
            {d.byBloom.map((r) => (
              <BarRow
                key={r.k}
                label={r.k}
                sub={`${r.correct}/${r.total}`}
                pct={r.pct}
                color={accColor(r.pct)}
              />
            ))}
            <Text style={styles.bloomNote}>
              Lower levels (Remember, Understand) test recall; higher levels (Apply, Analyze) test
              reasoning.
            </Text>
          </View>
        ) : null}

        {tab === 'time' ? (
          <>
            {/* 2×2 grid (matches the prototype): the half-width style forces two per row. */}
            <View style={styles.statgrid2}>
              <StatCard style={styles.statHalf} v={fmtT(d.timeUsed)} l="Total time" />
              {/* Avg/question keeps the server's decimal (e.g. 28.0s), not rounded to a whole. */}
              <StatCard style={styles.statHalf} v={`${d.avgT.toFixed(1)}s`} l="Avg / question" />
              <StatCard
                style={styles.statHalf}
                v={d.fastestOrder > 0 ? `${d.fastestSec}s` : '—'}
                l={d.fastestOrder > 0 ? `Fastest (Q${d.fastestOrder})` : 'Fastest'}
              />
              <StatCard
                style={styles.statHalf}
                v={d.slowestOrder > 0 ? `${d.slowestSec}s` : '—'}
                l={d.slowestOrder > 0 ? `Slowest (Q${d.slowestOrder})` : 'Slowest'}
              />
            </View>
            <View style={[cardStyle, styles.chartCardRel]}>
              <SecLabel label="seconds per question" title="Time distribution" />
              <View style={styles.chart} onLayout={(e) => setChartW(e.nativeEvent.layout.width)}>
                {/* Reference line = the AVG time per question (from the API), not the median. */}
                {d.avgT > 0 ? (
                  <View
                    style={[
                      styles.medianLine,
                      { bottom: `${(d.avgT / d.maxPerQ) * 100}%`, borderTopColor: tone.solid },
                    ]}
                  >
                    <View style={[styles.medianTag, { backgroundColor: tone.soft }]}>
                      <Text style={[styles.medianTagText, { color: tone.ink }]}>
                        avg {d.avgT.toFixed(1)}s
                      </Text>
                    </View>
                  </View>
                ) : null}
                <View style={styles.chartBars}>
                  {d.perQ.map((s, i) => {
                    const st = d.status[i] ?? -1; // 1 correct · 0 wrong · -1 skipped
                    const cc = st === -1 ? T.line : st === 1 ? ST.success : ST.danger;
                    const above = s > d.avgT && d.avgT > 0;
                    // x-axis label = the real question NUMBER (backend `order`), not a plain index.
                    const qno = d.orders[i] ?? i + 1;
                    const on = tipIdx === i;
                    return (
                      // The COLUMN closes the tooltip (the empty space above a short bar is not an
                      // "open" target — tapping there just dismisses).
                      <Pressable key={i} style={styles.chartCol} onPress={() => setTipIdx(null)}>
                        <Pressable
                          // Only the BAR (plus a small hitSlop so a 2s bar is still tappable) opens/
                          // toggles the tooltip.
                          onPress={() => setTipIdx((t) => (t === i ? null : i))}
                          hitSlop={{ top: 14, bottom: 16, left: 6, right: 6 }}
                          style={[
                            styles.chartBar,
                            {
                              height: `${Math.max(3, (s / d.maxPerQ) * 100)}%`,
                              backgroundColor: cc,
                            },
                            above ? { borderWidth: 1.5, borderColor: tone.solid } : null,
                            on ? { opacity: 0.7 } : null,
                          ]}
                        />
                        <Text
                          style={[
                            styles.chartNum,
                            on ? { color: tone.ink, fontFamily: FONTS.monoBold } : null,
                          ]}
                        >
                          {qno}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                {/* Tooltip anchored above the selected bar (centred via measured widths). */}
                {tipIdx != null && d.perQ[tipIdx] != null ? (
                  <View
                    onLayout={(e) => setTipW(e.nativeEvent.layout.width)}
                    style={[
                      styles.chartTip,
                      {
                        left: chartW
                          ? Math.max(
                              2,
                              Math.min(
                                ((tipIdx + 0.5) / Math.max(1, d.perQ.length)) * chartW - tipW / 2,
                                Math.max(2, chartW - tipW - 2),
                              ),
                            )
                          : 2,
                        bottom: `${Math.min(84, Math.max(8, (d.perQ[tipIdx] / d.maxPerQ) * 100))}%`,
                      },
                    ]}
                  >
                    <Text style={styles.chartTipText}>
                      Q{d.orders[tipIdx] ?? tipIdx + 1}: {d.perQ[tipIdx]}s
                    </Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.chartLegend}>
                {(
                  [
                    ['Correct', ST.success],
                    ['Wrong', ST.danger],
                    ['Skipped', T.line],
                  ] as [string, string][]
                ).map(([l, c]) => (
                  <View key={l} style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: c }]} />
                    <Text style={styles.legendText}>{l}</Text>
                  </View>
                ))}
                <View style={styles.legendItem}>
                  <View style={[styles.medianSwatch, { borderTopColor: tone.solid }]} />
                  <Text style={styles.legendText}>Avg</Text>
                </View>
              </View>
              {/* Tap-outside-to-close: covers the card BELOW the chart (zIndex), so tapping the
                  title / legend / padding closes the tooltip, while a bar tap toggles/switches it. */}
              {tipIdx != null ? (
                <Pressable
                  accessibilityLabel="Close"
                  onPress={() => setTipIdx(null)}
                  style={styles.chartBackdrop}
                />
              ) : null}
            </View>
            <Callout
              bg={T.surfaceAlt}
              border={T.line}
              icon={<Icon.clock size={16} color={T.muted} />}
            >
              You used {fmtT(d.timeUsed)} of {A.durationMin} min. {paceNote}
            </Callout>
          </>
        ) : null}

        {tab === 'integrity' ? <IntegrityTab proctor={A.proctor} /> : null}

        {tab === 'review' ? (
          showAnswers === 'with_answers' ? (
            <ReviewTab items={reviewItems} tone={tone} />
          ) : (
            <View style={cardStyle}>
              <SecLabel label="review" title="Question review" />
              <Text style={styles.bloomNote}>
                Question-by-question review isn&apos;t available for this test.
              </Text>
            </View>
          )
        ) : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  body: { padding: 16, gap: 14 },
  heroCard: { borderRadius: 16, paddingVertical: 17, paddingHorizontal: 18, overflow: 'hidden' },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  heroEyebrow: {
    fontSize: 11,
    fontFamily: FONTS.mono,
    color: 'rgba(255,255,255,0.9)',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  heroBig: { fontSize: 29, fontFamily: FONTS.serif, color: '#fff', lineHeight: 30, marginTop: 1 },
  heroBigSub: { fontSize: 16, color: 'rgba(255,255,255,0.8)' },
  heroSub: { fontSize: 12, color: 'rgba(255,255,255,0.95)', marginTop: 2 },
  heroStats: { flexDirection: 'row', gap: 10, marginTop: 14 },
  heroStat: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 11,
    paddingVertical: 9,
    paddingHorizontal: 11,
    alignItems: 'center',
  },
  heroStatV: { fontSize: 16, fontFamily: FONTS.monoBold, color: '#fff' },
  heroStatL: {
    fontSize: 9,
    fontFamily: FONTS.mono,
    color: 'rgba(255,255,255,0.85)',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginTop: 2,
  },
  statgrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  statgrid2: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  // Half-width card → exactly two per row (2×2 grid). Overrides the base 18% flex-basis; flexGrow
  // (from the base `stat` style) then expands the pair to fill the row.
  statHalf: { flexBasis: '47%' },
  breakBar: {
    flexDirection: 'row',
    height: 12,
    borderRadius: 6,
    overflow: 'hidden',
    marginBottom: 10,
  },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 3 },
  legendText: { fontSize: 12, color: T.muted },
  legendNum: { color: T.ink, fontFamily: FONTS.monoBold },
  breakNote: { fontSize: 12, color: T.muted, marginTop: 12, lineHeight: 18 },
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
  viewLog: {
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    height: 32,
    paddingHorizontal: 11,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewLogText: { fontFamily: FONTS.sansSemibold, fontSize: 11.5, color: ORANGE.ink },
  noteBox: {
    marginTop: 6,
    backgroundColor: T.surfaceAlt,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  noteText: { fontSize: 12, color: T.muted, lineHeight: 18 },
  bloomNote: { fontSize: 12, color: T.muted, marginTop: 6, lineHeight: 18 },
  chartCardRel: { position: 'relative' },
  // zIndex 2 keeps the chart (and its tappable bars) ABOVE the close-backdrop (zIndex 1); the
  // title/legend sit below it so a tap there closes the tooltip.
  chart: { height: 120, position: 'relative', zIndex: 2 },
  chartBackdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1 },
  chartTip: {
    position: 'absolute',
    zIndex: 3,
    backgroundColor: 'rgba(20,18,24,0.92)',
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 7,
  },
  chartTipText: { fontSize: 11, fontFamily: FONTS.monoBold, color: '#fff' },
  medianLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: 1.5,
    borderStyle: 'dashed',
    zIndex: 2,
  },
  medianTag: {
    position: 'absolute',
    right: 0,
    top: -15,
    paddingVertical: 1,
    paddingHorizontal: 5,
    borderRadius: 4,
  },
  medianTagText: { fontSize: 9, fontFamily: FONTS.monoBold },
  chartBars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: '100%' },
  chartCol: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', gap: 3, height: '100%' },
  chartBar: { width: '100%', maxWidth: 13, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  chartNum: { fontSize: 7, fontFamily: FONTS.mono, color: T.mutedSoft },
  chartLegend: { flexDirection: 'row', gap: 12, marginTop: 12, flexWrap: 'wrap' },
  medianSwatch: { width: 14, height: 0, borderTopWidth: 1.5, borderStyle: 'dashed' },
});
