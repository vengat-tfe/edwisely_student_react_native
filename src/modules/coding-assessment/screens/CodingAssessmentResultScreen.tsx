// Post-test results: score ring, topic accuracy bars, per-problem list.
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

import { EmptyState, Loader, Screen, Touchable } from '@core/components';
import { useTranslation } from '@core/i18n';
import { useAppSelector } from '@store/hooks';

import { Icon } from '../components/icons';
import { useCodingAssessmentDetail } from '../hooks/useCodingAssessment';
import { selectCodingAssessmentState } from '../store/slice';
import { T, FONTS, diffColor } from '../theme';
import type { CodingAssessmentStackParamList, Problem } from '../types';

type Props = NativeStackScreenProps<CodingAssessmentStackParamList, 'CodingAssessmentResult'>;

// ─── SVG score ring ──────────────────────────────────────────────────────────

interface ScoreRingProps {
  pct: number;
  label: string;
  sub: string;
}

const RING_R = 72;
const RING_CX = 92;
const RING_CY = 92;
const RING_SIZE = 184;
const RING_STROKE = 14;
const CIRCUMFERENCE = 2 * Math.PI * RING_R;

const ScoreRing = ({ pct, label, sub }: ScoreRingProps) => {
  const offset = CIRCUMFERENCE * (1 - pct / 100);
  const color = pct >= 80 ? T.success : pct >= 50 ? T.warning : T.danger;
  return (
    <View style={ringStyles.wrap}>
      <Svg width={RING_SIZE} height={RING_SIZE}>
        <Defs>
          <LinearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor={T.gradStart} />
            <Stop offset="100%" stopColor={T.gradEnd} />
          </LinearGradient>
        </Defs>
        {/* Track */}
        <Circle
          cx={RING_CX}
          cy={RING_CY}
          r={RING_R}
          fill="none"
          stroke={T.lineSoft}
          strokeWidth={RING_STROKE}
        />
        {/* Progress */}
        <Circle
          cx={RING_CX}
          cy={RING_CY}
          r={RING_R}
          fill="none"
          stroke="url(#ringGrad)"
          strokeWidth={RING_STROKE}
          strokeLinecap="round"
          strokeDasharray={`${CIRCUMFERENCE}`}
          strokeDashoffset={offset}
          transform={`rotate(-90, ${RING_CX}, ${RING_CY})`}
        />
      </Svg>
      <View style={ringStyles.center}>
        <Text style={[ringStyles.pct, { color }]}>{Math.round(pct)}%</Text>
        <Text style={ringStyles.label}>{label}</Text>
        <Text style={ringStyles.sub}>{sub}</Text>
      </View>
    </View>
  );
};

const ringStyles = StyleSheet.create({
  wrap: { width: RING_SIZE, height: RING_SIZE, position: 'relative', alignSelf: 'center' },
  center: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pct: { fontSize: 30, fontFamily: FONTS.monoBold, letterSpacing: -0.5 },
  label: { fontSize: 12.5, fontFamily: FONTS.sansSemiBold, color: T.ink, marginTop: 1 },
  sub: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 1 },
});

// ─── topic accuracy bar ───────────────────────────────────────────────────────

interface TopicBarProps {
  topic: string;
  pct: number;
  passed: number;
  total: number;
}

const TopicBar = ({ topic, pct, passed, total }: TopicBarProps) => {
  const color = pct >= 80 ? T.success : pct >= 50 ? T.warning : T.danger;
  return (
    <View style={barStyles.row}>
      <Text style={barStyles.topic} numberOfLines={1}>
        {topic}
      </Text>
      <View style={barStyles.track}>
        <View style={[barStyles.fill, { width: `${pct}%`, backgroundColor: color }]} />
      </View>
      <Text style={[barStyles.pct, { color }]}>{Math.round(pct)}%</Text>
      <Text style={barStyles.frac}>
        {passed}/{total}
      </Text>
    </View>
  );
};

const barStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 10 },
  topic: { width: 100, fontSize: 11.5, fontFamily: FONTS.sansSemiBold, color: T.ink },
  track: { flex: 1, height: 6, borderRadius: 3, backgroundColor: T.lineSoft, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  pct: { width: 38, fontSize: 11, fontFamily: FONTS.monoBold, textAlign: 'right' },
  frac: {
    width: 36,
    fontSize: 10.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textAlign: 'right',
  },
});

// ─── main screen ─────────────────────────────────────────────────────────────

export const CodingAssessmentResultScreen = ({ route, navigation }: Props): JSX.Element => {
  const { id } = route.params;
  const { data: test, isLoading } = useCodingAssessmentDetail(id);
  const { session } = useAppSelector(selectCodingAssessmentState);
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <Screen scroll={false} style={{ backgroundColor: T.bg }}>
        <Loader label={t('codingAssessment.loading')} color={T.primary} />
      </Screen>
    );
  }
  if (!test || !session) {
    return (
      <Screen scroll={false} style={{ backgroundColor: T.bg }}>
        <EmptyState title={t('states.emptyTitle')} body={t('states.emptyBody')} />
      </Screen>
    );
  }

  // Derive totals from session results
  const totalMark = test.problems.reduce((sum: number, p: Problem) => sum + p.marks, 0);
  const earnedMark = test.problems.reduce((sum: number, p: Problem, i: number) => {
    const r = session.results[i];
    if (!r?.submitted) return sum;
    return sum + Math.round((r.passed / r.total) * p.marks);
  }, 0);
  const pct = totalMark > 0 ? (earnedMark / totalMark) * 100 : 0;

  // Topic aggregation
  const topicMap: Record<string, { passed: number; total: number }> = {};
  test.problems.forEach((p: Problem, i: number) => {
    const r = session.results[i];
    const entry = topicMap[p.topic] ?? { passed: 0, total: 0 };
    topicMap[p.topic] = entry;
    if (r?.submitted) {
      entry.passed += r.passed;
      entry.total += r.total;
    } else {
      entry.total += p.tests.length + p.hiddenCount;
    }
  });
  const topics = Object.entries(topicMap).map(([topic, v]) => ({
    topic,
    pct: v.total > 0 ? (v.passed / v.total) * 100 : 0,
    ...v,
  }));

  // Badge
  const badge =
    pct >= 90
      ? { label: 'Exceptional', color: T.success, icon: 'star' }
      : pct >= 75
        ? { label: 'Proficient', color: T.primary, icon: 'target' }
        : pct >= 50
          ? { label: 'Developing', color: T.warning, icon: 'flag' }
          : { label: 'Needs Work', color: T.danger, icon: 'x' };

  return (
    <Screen scroll={false} padded={false} style={{ backgroundColor: T.bg }}>
      {/* Header */}
      <View style={styles.header}>
        <Touchable onPress={() => navigation.popToTop()} style={styles.exitBtn}>
          <Icon name="x" size={16} color={T.muted} />
        </Touchable>
        <Text style={styles.headerTitle}>{t('codingAssessment.testComplete')}</Text>
        <View style={styles.headerRight} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Score card */}
        <View style={styles.scoreCard}>
          <ScoreRing
            pct={pct}
            label={`${earnedMark}/${totalMark}`}
            sub={t('codingAssessment.marks')}
          />
          <View
            style={[
              styles.badgePill,
              { backgroundColor: `${badge.color}1f`, borderColor: `${badge.color}4d` },
            ]}
          >
            <Icon name={badge.icon} size={14} color={badge.color} />
            <Text style={[styles.badgeTx, { color: badge.color }]}>{badge.label}</Text>
          </View>
          <Text style={styles.testTitle}>{test.title}</Text>
        </View>

        {/* Summary strip */}
        <View style={styles.summaryStrip}>
          {[
            {
              label: t('codingAssessment.problems'),
              value: `${session.results.filter((r) => r?.submitted).length}/${test.problems.length}`,
            },
            { label: t('codingAssessment.accuracy'), value: `${Math.round(pct)}%` },
            {
              label: t('codingAssessment.timeLeft'),
              value: `${Math.floor(session.secs / 60)}m ${session.secs % 60}s`,
            },
          ].map((s) => (
            <View key={s.label} style={styles.summaryItem}>
              <Text style={styles.summaryVal}>{s.value}</Text>
              <Text style={styles.summaryLabel}>{s.label}</Text>
            </View>
          ))}
        </View>

        {/* Topic accuracy */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('codingAssessment.topicAccuracy')}</Text>
          {topics.map(({ topic, pct: tPct, passed, total }) => (
            <TopicBar key={topic} topic={topic} pct={tPct} passed={passed} total={total} />
          ))}
        </View>

        {/* Per-problem list */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('codingAssessment.problemBreakdown')}</Text>
          {test.problems.map((p: Problem, i: number) => {
            const r = session.results[i];
            const done = r?.submitted;
            const solved = done && r.passed === r.total;
            return (
              <Touchable
                key={p.id}
                onPress={() =>
                  navigation.navigate('CodingAssessmentResultProblem', { id, problemIndex: i })
                }
                style={styles.probCard}
              >
                <View
                  style={[
                    styles.probIcon,
                    {
                      backgroundColor: solved ? T.successSoft : done ? T.warningSoft : T.surfaceAlt,
                    },
                  ]}
                >
                  {solved ? (
                    <Icon name="check" size={14} color={T.success} strokeWidth={2.4} />
                  ) : done ? (
                    <Icon name="flag" size={14} color={T.warning} />
                  ) : (
                    <Icon name="x" size={14} color={T.mutedSoft} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.probTitle} numberOfLines={1}>
                    {i + 1}. {p.title}
                  </Text>
                  <View style={styles.probMetaRow}>
                    <Text style={[styles.probDiff, { color: diffColor(p.difficulty) }]}>
                      {p.difficulty}
                    </Text>
                    <Text style={styles.probSep}>·</Text>
                    <Text style={styles.probMeta}>{p.topic}</Text>
                    {done && (
                      <>
                        <Text style={styles.probSep}>·</Text>
                        <Text style={[styles.probScore, { color: solved ? T.success : T.warning }]}>
                          {r.passed}/{r.total}
                        </Text>
                      </>
                    )}
                  </View>
                </View>
                <View style={styles.probRight}>
                  <Text style={styles.probPts}>
                    {done
                      ? `${Math.round((r.passed / r.total) * p.marks)}/${p.marks}`
                      : `0/${p.marks}`}
                  </Text>
                  <Text style={styles.probPtsLabel}>{t('codingAssessment.pts')}</Text>
                </View>
                <Icon name="chevR" size={15} color={T.mutedSoft} />
              </Touchable>
            );
          })}
        </View>
      </ScrollView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  exitBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 15, fontFamily: FONTS.sansBold, color: T.ink },
  headerRight: { width: 36 },
  scroll: { padding: 16, paddingBottom: 28 },
  scoreCard: {
    backgroundColor: T.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: T.line,
    padding: 22,
    alignItems: 'center',
    marginBottom: 11,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginTop: 14,
  },
  badgeTx: { fontSize: 12.5, fontFamily: FONTS.sansBold },
  testTitle: { fontSize: 13, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 9 },
  summaryStrip: {
    flexDirection: 'row',
    backgroundColor: T.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: T.line,
    marginBottom: 11,
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 13,
    borderRightWidth: 1,
    borderRightColor: T.lineSoft,
  },
  summaryVal: { fontSize: 15, fontFamily: FONTS.monoBold, color: T.ink },
  summaryLabel: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 2 },
  section: { marginBottom: 11 },
  sectionTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink, marginBottom: 13 },
  probCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: T.surface,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: T.line,
    padding: 12,
    marginBottom: 9,
  },
  probIcon: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  probTitle: { fontSize: 13, fontFamily: FONTS.sansSemiBold, color: T.ink },
  probMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  probDiff: { fontSize: 10, fontFamily: FONTS.monoBold },
  probSep: { fontSize: 10.5, color: T.mutedSoft },
  probMeta: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  probScore: { fontSize: 11, fontFamily: FONTS.monoBold },
  probRight: { alignItems: 'flex-end' },
  probPts: { fontSize: 12.5, fontFamily: FONTS.monoBold, color: T.ink },
  probPtsLabel: { fontSize: 9.5, fontFamily: FONTS.mono, color: T.mutedSoft },
});
