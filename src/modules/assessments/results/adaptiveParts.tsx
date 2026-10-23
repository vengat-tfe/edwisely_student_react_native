// Adaptive-only result building blocks — 1:1 with the updated prototype's ability
// model UI (theta trajectory hero, ability split, correctness pattern, class
// leaderboard, topic mastery). Objective results don't use any of these.
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';

import { cardStyle, GradientFill } from '../components';
import { FONTS, ST, T, type Tone } from '../theme';
import type { AbilityModel, AbilityPathEntry } from '../types';
import { accColor, clampT, fmtMMSS, fmtTheta, TH_MAX, TH_MIN } from './compute';

// ── ability trajectory chart (the centrepiece hero graphic) ──
const TW = 300;
const THh = 96;
const PADX = 24;
const PADY = 12;
const tx = (i: number, n: number): number => PADX + (n <= 1 ? 0 : (i / (n - 1)) * (TW - PADX * 2));
const ty = (t: number): number =>
  PADY + (1 - (clampT(t) - TH_MIN) / (TH_MAX - TH_MIN)) * (THh - PADY * 2);
const GRID = [-2, -1, 0, 1, 2];

export const AbilityTrendChart = ({ trend }: { trend: number[] }): JSX.Element | null => {
  if (!trend || trend.length < 2) return null;
  const n = trend.length;
  const f = trend[0]!;
  const l = trend[n - 1]!;
  const line = trend
    .map((t, i) => `${i ? 'L' : 'M'}${tx(i, n).toFixed(1)},${ty(t).toFixed(1)}`)
    .join(' ');
  const area = `${line} L${tx(n - 1, n).toFixed(1)},${ty(TH_MIN).toFixed(1)} L${tx(0, n).toFixed(
    1,
  )},${ty(TH_MIN).toFixed(1)} Z`;
  return (
    <Svg viewBox={`0 0 ${TW} ${THh}`} preserveAspectRatio="none" width="100%" height={96}>
      {GRID.map((g) => (
        <Line
          key={`l${g}`}
          x1={PADX}
          x2={TW - PADX}
          y1={ty(g)}
          y2={ty(g)}
          stroke="rgba(255,255,255,0.28)"
          strokeWidth={g === 0 ? 1 : 0.6}
          strokeDasharray={g === 0 ? undefined : '3 3'}
        />
      ))}
      {GRID.map((g) => (
        <SvgText
          key={`t${g}`}
          x={1}
          y={ty(g) + 3}
          fill="rgba(255,255,255,0.75)"
          fontSize={7}
          fontFamily={FONTS.mono}
        >
          {g > 0 ? `+${g}` : `${g}`}
        </SvgText>
      ))}
      <Path d={area} fill="#fff" opacity={0.18} />
      <Path
        d={line}
        fill="none"
        stroke="#fff"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {trend.map((t, i) => (
        <Circle
          key={`d${i}`}
          cx={tx(i, n)}
          cy={ty(t)}
          r={i === 0 || i === n - 1 ? 3.2 : 1.8}
          fill={i === n - 1 ? '#fff' : 'rgba(255,255,255,0.25)'}
          stroke="#fff"
          strokeWidth={1.3}
        />
      ))}
      <SvgText
        x={tx(0, n)}
        y={ty(f) - 7}
        fill="rgba(255,255,255,0.9)"
        fontSize={8}
        fontFamily={FONTS.mono}
        textAnchor="start"
      >
        start {fmtTheta(f)}
      </SvgText>
      <SvgText
        x={tx(n - 1, n)}
        y={ty(l) - 7}
        fill="#fff"
        fontSize={8.5}
        fontFamily={FONTS.monoBold}
        textAnchor="end"
      >
        end {fmtTheta(l)}
      </SvgText>
    </Svg>
  );
};

// ── gradient hero: "Your ability grew as you went" + trajectory + 6 stats ──
export const AbilityHero = ({
  ab,
  tone,
  grad,
}: {
  ab: AbilityModel;
  tone: Tone;
  grad: string;
}): JSX.Element => {
  const stats: [string, string, string][] = [
    [fmtTheta(ab.finalTheta), 'Final ability', `from ${fmtTheta(ab.initialTheta)}`],
    [`${ab.growth > 0 ? '+' : ''}${ab.growth}`, 'Growth', 'theta gained'],
    [`${ab.percentile}th`, 'Percentile', `of ${ab.board.length} in class`],
    [`#${ab.rank}`, 'Class rank', 'by ability'],
    [fmtMMSS(ab.totalTimeSec), 'Time', 'mm:ss'],
    [`${ab.abilityScore}`, 'Ability score', ab.mastery.label],
  ];
  return (
    <View style={styles.hero}>
      <GradientFill from={tone.solid} to={grad} />
      <View style={styles.heroHeader}>
        <Text style={styles.heroEyebrow}>Your ability grew as you went</Text>
        <Text style={styles.heroCount}>{ab.servedCount} questions</Text>
      </View>
      <AbilityTrendChart trend={ab.trend} />
      <View style={styles.heroStats}>
        {stats.map(([v, lbl, sb], i) => (
          <View key={i} style={styles.heroStatCell}>
            <Text style={styles.heroStatV}>{v}</Text>
            <Text style={styles.heroStatL}>{lbl}</Text>
            <Text style={styles.heroStatSub}>{sb}</Text>
          </View>
        ))}
      </View>
    </View>
  );
};

// ── two side-by-side cards: Accuracy · Ability score ──
export const AbilitySplit = ({ ab }: { ab: AbilityModel }): JSX.Element => (
  <View style={styles.splitRow}>
    <View style={[cardStyle, styles.splitCard]}>
      <Text style={styles.label}>Accuracy</Text>
      <View style={[styles.splitBig, { gap: 5 }]}>
        <Text style={styles.splitBigNum}>{ab.correctCount}</Text>
        <Text style={styles.splitBigSub}>of {ab.servedCount} given</Text>
      </View>
      <Text style={styles.splitWrong}>{ab.wrongCount} wrong</Text>
      <Text style={styles.splitDesc}>
        How many you got right, out of the questions the test actually gave you.
      </Text>
    </View>
    <View style={[cardStyle, styles.splitCard]}>
      <Text style={styles.label}>Ability score</Text>
      <View style={[styles.splitBig, { gap: 6 }]}>
        <Text style={styles.splitBigNum}>{ab.abilityScore}</Text>
        <Text style={[styles.splitMastery, { color: ab.mastery.tone }]}>{ab.mastery.label}</Text>
      </View>
      <Text style={styles.splitTheta}>
        theta {fmtTheta(ab.finalTheta)} · class avg {ab.classAvgAbility}
      </Text>
      <Text style={styles.splitDesc}>
        Difficulty-adjusted — <Text style={styles.descBold}>not</Text> percent correct. Harder
        questions raise it.
      </Text>
    </View>
  </View>
);

// ── correctness squares in answer order ──
export const CorrectnessPattern = ({ path }: { path: AbilityPathEntry[] }): JSX.Element => (
  <View style={cardStyle}>
    <Text style={styles.label}>in the order you answered</Text>
    <Text style={styles.secL}>Correctness pattern</Text>
    <View style={styles.patternRow}>
      {path.map((p) => (
        <View
          key={p.order}
          style={[
            styles.patternSq,
            {
              backgroundColor: p.isCorrect
                ? ST.successSoft
                : p.state === 'skipped'
                  ? T.chip
                  : ST.dangerSoft,
              borderColor: p.isCorrect
                ? `${ST.success}55`
                : p.state === 'skipped'
                  ? `${T.mutedSoft}55`
                  : `${ST.danger}55`,
            },
          ]}
        />
      ))}
    </View>
  </View>
);

// ── Class tab: leaderboard ranked by ability (synthetic cohort — UI only) ──
export const ClassLeaderboard = ({ ab, tone }: { ab: AbilityModel; tone: Tone }): JSX.Element => (
  <View style={cardStyle}>
    <Text style={styles.label}>{ab.board.length} students · ranked by ability</Text>
    <Text style={styles.secLTight}>Class leaderboard</Text>
    <Text style={styles.desc}>
      Everyone saw a different set of questions, so the number each person was given sits next to
      their ability score. <Text style={styles.descBold}>Rank</Text> is your position;{' '}
      <Text style={styles.descBold}>percentile</Text> is the share of the class you&apos;re above —
      different measures.
    </Text>
    <View style={{ gap: 5 }}>
      {ab.board.map((p) => (
        <View
          key={p.id}
          style={[
            styles.leaderRow,
            {
              backgroundColor: p.you ? tone.soft : T.surfaceAlt,
              borderColor: p.you ? tone.solid : 'transparent',
            },
          ]}
        >
          <Text style={[styles.leaderRank, { color: p.rank <= 3 ? tone.ink : T.mutedSoft }]}>
            #{p.rank}
          </Text>
          <View style={styles.leaderNameWrap}>
            <Text
              style={[
                styles.leaderName,
                { fontFamily: p.you ? FONTS.sansBold : FONTS.sansSemibold },
              ]}
              numberOfLines={1}
            >
              {p.name}
            </Text>
            {p.you ? <Text style={[styles.youBadge, { color: tone.ink }]}>YOU</Text> : null}
          </View>
          <Text style={styles.leaderServed}>{p.served} Qs</Text>
          <Text style={styles.leaderScore}>{p.abilityScore}</Text>
        </View>
      ))}
    </View>
  </View>
);

// ── Topics tab: ability start→end + delta + mastery per topic ──
export const AbilityTopics = ({
  ab,
  weakest,
}: {
  ab: AbilityModel;
  weakest: { topic: string; acc: number } | null;
}): JSX.Element => (
  <View style={cardStyle}>
    <Text style={styles.label}>{ab.topics.length} topics · ability + accuracy</Text>
    <Text style={styles.secLTight}>Topic mastery</Text>
    <Text style={styles.desc}>
      Where your ability started and ended on each topic, and how many questions that&apos;s based
      on — a percentage from two questions isn&apos;t the same as one from ten.
    </Text>
    {ab.topics.map((r) => (
      <View key={r.topic} style={styles.topicItem}>
        <View style={styles.topicTop}>
          <Text style={styles.topicName} numberOfLines={1}>
            {r.topic}
          </Text>
          <Text style={[styles.topicMastery, { color: r.mastery.tone }]}>{r.mastery.label}</Text>
          <Text style={[styles.topicAcc, { color: accColor(r.acc) }]}>
            {r.correct}/{r.served} · {r.acc}%
          </Text>
        </View>
        <View style={styles.topicBar}>
          <View style={{ width: `${r.acc}%`, height: '100%', backgroundColor: accColor(r.acc) }} />
        </View>
        <Text style={styles.topicTheta}>
          ability {fmtTheta(r.initialTheta)} → {fmtTheta(r.finalTheta)}{' '}
          <Text
            style={{
              color: r.delta > 0 ? ST.success : r.delta < 0 ? ST.danger : T.mutedSoft,
              fontFamily: FONTS.monoBold,
            }}
          >
            {r.delta > 0 ? '+' : ''}
            {r.delta}
          </Text>
        </Text>
      </View>
    ))}
    {weakest && weakest.acc < 60 ? (
      <View style={styles.weakBox}>
        <Text style={styles.weakText}>
          Weakest topic: <Text style={styles.descBold}>{weakest.topic}</Text>. Consider a focused
          practice quiz here.
        </Text>
      </View>
    ) : null}
  </View>
);

const styles = StyleSheet.create({
  label: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  secL: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink, marginTop: 2, marginBottom: 8 },
  secLTight: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink, marginTop: 2 },
  desc: { fontSize: 11.5, color: T.muted, lineHeight: 18, marginTop: 3, marginBottom: 12 },
  descBold: { color: T.ink, fontFamily: FONTS.sansBold },
  // hero
  hero: {
    borderRadius: 16,
    paddingTop: 14,
    paddingRight: 15,
    paddingBottom: 12,
    paddingLeft: 15,
    overflow: 'hidden',
  },
  heroHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 8,
    marginBottom: 1,
  },
  heroEyebrow: {
    fontSize: 10.5,
    fontFamily: FONTS.mono,
    color: 'rgba(255,255,255,0.9)',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  heroCount: { fontSize: 10, color: 'rgba(255,255,255,0.8)' },
  heroStats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.22)',
    paddingTop: 10,
    marginTop: 4,
  },
  heroStatCell: { flexGrow: 1, flexBasis: '30%' },
  heroStatV: {
    fontSize: 17,
    fontFamily: FONTS.serif,
    color: '#fff',
    letterSpacing: -0.3,
    lineHeight: 20,
  },
  heroStatL: {
    fontSize: 8.5,
    fontFamily: FONTS.mono,
    color: 'rgba(255,255,255,0.9)',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  heroStatSub: { fontSize: 8.5, fontFamily: FONTS.mono, color: 'rgba(255,255,255,0.7)' },
  // split
  splitRow: { flexDirection: 'row', gap: 9 },
  splitCard: { flex: 1 },
  splitBig: { flexDirection: 'row', alignItems: 'baseline', marginTop: 3 },
  splitBigNum: {
    fontFamily: FONTS.serif,
    fontSize: 26,
    letterSpacing: -0.5,
    color: T.ink,
    lineHeight: 26,
  },
  splitBigSub: { fontSize: 11.5, color: T.muted },
  splitWrong: { fontFamily: FONTS.mono, fontSize: 10.5, color: ST.danger, marginTop: 6 },
  splitMastery: {
    fontFamily: FONTS.monoBold,
    fontSize: 9,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  splitTheta: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.muted, marginTop: 6 },
  splitDesc: { fontSize: 10.5, color: T.mutedSoft, lineHeight: 16, marginTop: 6 },
  // correctness pattern
  patternRow: { flexDirection: 'row', gap: 3, flexWrap: 'wrap' },
  patternSq: { width: 15, height: 15, borderRadius: 4, borderWidth: 1 },
  // leaderboard
  leaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 9,
    borderWidth: 1,
  },
  leaderRank: { minWidth: 26, fontFamily: FONTS.monoBold, fontSize: 10.5 },
  leaderNameWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 0 },
  leaderName: { fontSize: 12.5, color: T.ink, flexShrink: 1 },
  youBadge: {
    fontFamily: FONTS.monoBold,
    fontSize: 8,
    backgroundColor: '#fff',
    borderRadius: 3,
    paddingHorizontal: 4,
    paddingVertical: 1,
    letterSpacing: 0.3,
  },
  leaderServed: { fontFamily: FONTS.mono, fontSize: 9.5, color: T.mutedSoft, textAlign: 'right' },
  leaderScore: {
    fontFamily: FONTS.serif,
    fontSize: 15,
    color: T.ink,
    textAlign: 'right',
    minWidth: 38,
  },
  // topics
  topicItem: { marginBottom: 13 },
  topicTop: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 4 },
  topicName: { flex: 1, minWidth: 0, fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
  topicMastery: {
    fontFamily: FONTS.monoBold,
    fontSize: 8.5,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  topicAcc: { fontFamily: FONTS.monoBold, fontSize: 10.5 },
  topicBar: { height: 7, borderRadius: 4, backgroundColor: T.surfaceAlt, overflow: 'hidden' },
  topicTheta: { fontFamily: FONTS.mono, fontSize: 10, color: T.mutedSoft, marginTop: 4 },
  weakBox: {
    marginTop: 6,
    backgroundColor: T.surfaceAlt,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  weakText: { fontSize: 12, color: T.muted, lineHeight: 18 },
});
