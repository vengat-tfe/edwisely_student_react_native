// Post-test results: score ring, topic accuracy bars, per-problem list.
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Svg, { Circle } from 'react-native-svg';

import { EmptyState, Loader, Screen, Touchable } from '@core/components';
import { useTranslation } from '@core/i18n';
import { useAppSelector } from '@store/hooks';

import { Icon } from '../components/icons';
import { useCodingAssessmentDetail, useCodingAssessmentResult } from '../hooks/useCodingAssessment';
import type { AssessmentTopicAnalysis } from '../services/codingAssessmentApi';
import { selectCodingAssessmentState } from '../store/slice';
import { T, FONTS } from '../theme';
import type { CodingAssessmentStackParamList } from '../types';

type Props = NativeStackScreenProps<CodingAssessmentStackParamList, 'CodingAssessmentResult'>;

// ─── Card score ring (white on purple) ───────────────────────────────────────

const RING_R = 42;
const RING_CX = 52;
const RING_CY = 52;
const RING_SIZE = 104;
const RING_STROKE = 9;
const CIRCUMFERENCE = 2 * Math.PI * RING_R;

const CardRing = ({ pct }: { pct: number }) => {
  const offset = CIRCUMFERENCE * (1 - pct / 100);
  return (
    <View style={ringStyles.wrap}>
      <Svg width={RING_SIZE} height={RING_SIZE}>
        <Circle
          cx={RING_CX}
          cy={RING_CY}
          r={RING_R}
          fill="none"
          stroke="rgba(255,255,255,0.25)"
          strokeWidth={RING_STROKE}
        />
        <Circle
          cx={RING_CX}
          cy={RING_CY}
          r={RING_R}
          fill="none"
          stroke="rgba(255,255,255,0.9)"
          strokeWidth={RING_STROKE}
          strokeLinecap="round"
          strokeDasharray={`${CIRCUMFERENCE}`}
          strokeDashoffset={offset}
          transform={`rotate(-90, ${RING_CX}, ${RING_CY})`}
        />
      </Svg>
      <View style={ringStyles.center}>
        <Text style={ringStyles.pct}>{Math.round(pct)}%</Text>
      </View>
    </View>
  );
};

const ringStyles = StyleSheet.create({
  wrap: { width: RING_SIZE, height: RING_SIZE },
  center: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pct: { fontSize: 20, fontFamily: FONTS.monoBold, color: '#fff', letterSpacing: -0.5 },
});

// ─── Topic accuracy bar ───────────────────────────────────────────────────────

interface TopicBarProps {
  topic: string;
  pct: number;
}

const TopicBar = ({ topic, pct }: TopicBarProps) => {
  const color = pct >= 80 ? T.success : pct >= 50 ? T.warning : T.danger;
  return (
    <View style={barStyles.item}>
      <View style={barStyles.labelRow}>
        <Text style={barStyles.topic} numberOfLines={1}>
          {topic}
        </Text>
        <Text style={[barStyles.pct, { color }]}>{Math.round(pct)}%</Text>
      </View>
      <View style={barStyles.track}>
        <View style={[barStyles.fill, { width: `${pct}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
};

const barStyles = StyleSheet.create({
  item: { marginBottom: 13 },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 5,
  },
  topic: { fontSize: 12, fontFamily: FONTS.sansSemiBold, color: T.ink },
  track: { height: 7, borderRadius: 4, backgroundColor: T.lineSoft, overflow: 'hidden' },
  fill: { height: 7, borderRadius: 4 },
  pct: { fontSize: 12, fontFamily: FONTS.monoBold },
});

// ─── Main screen ─────────────────────────────────────────────────────────────

export const CodingAssessmentResultScreen = ({ route, navigation }: Props): JSX.Element => {
  const { id } = route.params;
  const { data: result, isLoading } = useCodingAssessmentResult(id);
  const { data: test } = useCodingAssessmentDetail(id);
  const { session } = useAppSelector(selectCodingAssessmentState);
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <Screen scroll={false} style={{ backgroundColor: T.bg }}>
        <Loader label={t('codingAssessment.loading')} color={T.primary} />
      </Screen>
    );
  }
  if (!result) {
    return (
      <Screen scroll={false} style={{ backgroundColor: T.bg }}>
        <EmptyState title={t('states.emptyTitle')} body={t('states.emptyBody')} />
      </Screen>
    );
  }

  // Sort problems by their 1-indexed number field to ensure correct order
  const problems = [...result.problems].sort((a, b) => a.number - b.number);

  // Real problem ids in display order — the detail screen fetches by id and walks prev/next
  // through this list, so it never needs getTestDetails (which is gone once the test is over,
  // and counts against the attempt limit anyway).
  const problemIds = problems.map((p) => p.id);

  const weakest = result.topicAnalysis.length
    ? result.topicAnalysis.reduce(
        (min: AssessmentTopicAnalysis, tp: AssessmentTopicAnalysis) =>
          tp.percentage < min.percentage ? tp : min,
        result.topicAnalysis[0]!,
      )
    : null;

  return (
    // The safe-area fill is the HEADER's colour, not the page's, so the status bar reads as part
    // of the header bar instead of a mismatched strip above it. The body paints T.bg itself
    // (styles.scrollView), and the bottom inset is covered by the sticky footer below.
    <Screen scroll={false} padded={false} style={{ backgroundColor: T.surface }}>
      {/* Header */}
      <View style={styles.header}>
        <Touchable onPress={() => navigation.getParent()?.goBack()} style={styles.backBtn}>
          <Icon name="chevL" size={16} color={T.muted} />
        </Touchable>
        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>Coding test results</Text>
          <Text style={styles.headerSub} numberOfLines={2}>
            {result.testName} · {result.subjectName}
          </Text>
        </View>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Score card — purple */}
        <View style={styles.scoreCard}>
          <CardRing pct={result.percentage} />
          <View style={styles.scoreRight}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 3 }}>
              <Text style={styles.scoreLabel}>SCORE</Text>
              {result.grade ? (
                <View style={styles.gradeBadge}>
                  <Text style={styles.gradeBadgeTx}>{result.grade}</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.scoreNum}>
              {result.marksScored.toFixed(1)}
              <Text style={styles.scoreTotal}>/{result.totalMarks}</Text>
            </Text>
            <Text style={styles.scoreSub}>
              {result.acceptedCount} of {result.totalProblems} problem
              {result.totalProblems === 1 ? '' : 's'} accepted
            </Text>
          </View>
        </View>

        {/* Topic accuracy */}
        {result.topicAnalysis.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.cardLabel}>
              {result.topicAnalysis.length} TOPIC{result.topicAnalysis.length === 1 ? '' : 'S'}{' '}
              COVERED · ACCURACY BY TOPIC
            </Text>
            {result.topicAnalysis.map(({ topic, percentage: tPct }: AssessmentTopicAnalysis) => (
              <TopicBar key={topic} topic={topic} pct={tPct} />
            ))}
            {weakest && weakest.percentage < 100 && (
              <Text style={styles.weakestTx}>
                {'Weakest area: '}
                <Text style={{ fontFamily: FONTS.sansBold }}>
                  {weakest.topic} ({Math.round(weakest.percentage)}%)
                </Text>
                {'. Targeted practice here lifts your score fastest.'}
              </Text>
            )}
          </View>
        )}

        {/* Per-problem list */}
        <Text style={styles.listLabel}>PER-PROBLEM SCORES · TAP FOR FULL BREAKDOWN</Text>
        {problems.map((p, i) => {
          const solved = p.marksScored >= p.totalMarks;
          const partial = !solved && p.marksScored > 0;
          // Language isn't in the getResult payload — it's only known while the session is
          // still alive. Drop it from the meta line entirely when it isn't, rather than
          // printing a dangling "— · " placeholder.
          const meta = [session?.langs[i], p.difficulty, p.status].filter(
            (part): part is string => !!part,
          );
          return (
            <Touchable
              key={p.id}
              onPress={() =>
                navigation.navigate('CodingAssessmentResultProblem', {
                  id,
                  problemId: p.id,
                  sortedIndex: i,
                  problemIds,
                })
              }
              style={styles.probCard}
            >
              <View
                style={[
                  styles.probIcon,
                  {
                    backgroundColor: solved
                      ? T.successSoft
                      : partial
                        ? T.warningSoft
                        : T.surfaceAlt,
                  },
                ]}
              >
                {solved ? (
                  <Icon name="check" size={14} color={T.success} strokeWidth={2.4} />
                ) : partial ? (
                  <Text style={styles.probIconTx}>P</Text>
                ) : (
                  <Text style={[styles.probIconTx, { color: T.mutedSoft }]}>–</Text>
                )}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.probTitle} numberOfLines={1}>
                  {i + 1}. {p.title}
                </Text>
                <Text style={styles.probMeta} numberOfLines={1}>
                  {meta.join(' · ')}
                </Text>
              </View>
              <View style={styles.probScoreWrap}>
                <Text style={styles.probScoreNum}>{p.marksScored.toFixed(1)}</Text>
                <Text style={styles.probScoreDen}>/{p.totalMarks}</Text>
              </View>
              <Icon name="chevR" size={15} color={T.mutedSoft} />
            </Touchable>
          );
        })}

        {/* Proctoring note — an open-book attempt isn't proctored, so this doesn't apply.
            The results API carries no proctoring data, so this must not claim the attempt was
            clean: it used to say "no malpractice flags were raised" for EVERY attempt, even when
            faculty's report showed several. It only says the session was monitored until the
            backend sends the student's flags (as the Objective results do). */}
        {test?.proctoringConfig?.mode !== 'open_book' && (
          <View style={styles.monitorNote}>
            <Icon name="shield" size={16} color={T.mutedSoft} />
            <Text style={styles.monitorTx}>
              {'This session was '}
              <Text style={{ fontFamily: FONTS.sansBold }}>monitored</Text>
              {'. Your faculty can review any proctoring flags raised during this attempt.'}
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Sticky footer — the exit stays reachable without scrolling the whole result page.
          Exits the whole coding-assessment stack back to the caller (the Tasks page), NOT
          popToTop() which lands on this stack's own first screen (SGC-19). */}
      <View style={styles.footer}>
        <Touchable onPress={() => navigation.getParent()?.goBack()} style={styles.dashBtn}>
          <Text style={styles.dashBtnTx}>Back to tasks</Text>
        </Touchable>
      </View>
    </Screen>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1, marginLeft: 10 },
  headerTitle: { fontSize: 15, fontFamily: FONTS.sansBold, color: T.ink },
  headerSub: { fontSize: 11, fontFamily: FONTS.sans, color: T.mutedSoft, marginTop: 1 },
  // The page background lives on the scroller, not on <Screen> — <Screen> paints the header
  // colour so the status bar matches the header bar.
  scrollView: { flex: 1, backgroundColor: T.bg },
  scroll: { padding: 14, paddingBottom: 20 },

  // Score card
  scoreCard: {
    backgroundColor: T.primaryInk,
    borderRadius: 18,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    marginBottom: 12,
  },
  scoreRight: { flex: 1 },
  scoreLabel: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: 'rgba(255,255,255,0.65)',
    letterSpacing: 1,
    marginBottom: 3,
  },
  scoreNum: {
    fontSize: 36,
    fontFamily: FONTS.monoBold,
    color: '#fff',
    lineHeight: 42,
  },
  scoreTotal: { fontSize: 18, fontFamily: FONTS.mono, color: 'rgba(255,255,255,0.65)' },
  gradeBadge: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  gradeBadgeTx: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: 'rgba(255,255,255,0.9)',
    letterSpacing: 0.5,
  },
  scoreSub: {
    fontSize: 11.5,
    fontFamily: FONTS.sans,
    color: 'rgba(255,255,255,0.7)',
    marginTop: 4,
  },

  // Topic card
  card: {
    backgroundColor: T.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: T.line,
    padding: 16,
    marginBottom: 16,
  },
  cardLabel: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    letterSpacing: 0.5,
    marginBottom: 14,
  },
  weakestTx: {
    fontSize: 11.5,
    fontFamily: FONTS.sans,
    color: T.mutedSoft,
    lineHeight: 17,
    marginTop: 2,
  },

  // Per-problem
  listLabel: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  probCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: T.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: T.line,
    padding: 13,
    marginBottom: 9,
  },
  probIcon: {
    width: 36,
    height: 36,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  probIconTx: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.warning },
  probTitle: { fontSize: 13, fontFamily: FONTS.sansSemiBold, color: T.ink },
  probMeta: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 2 },
  probScoreWrap: { flexDirection: 'row', alignItems: 'baseline', marginRight: 4 },
  probScoreNum: { fontSize: 17, fontFamily: FONTS.monoBold, color: T.primaryInk },
  probScoreDen: { fontSize: 12, fontFamily: FONTS.mono, color: T.mutedSoft },

  // Proctoring note
  monitorNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: T.surface,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: T.line,
    padding: 14,
    marginTop: 6,
    marginBottom: 12,
  },
  monitorTx: { flex: 1, fontSize: 12, fontFamily: FONTS.sans, color: T.mutedSoft, lineHeight: 18 },
  // Sticky action bar. Same shape as the Submitted screen's footer; <Screen>'s bottom safe-area
  // edge supplies the inset below it, so no explicit paddingBottom here.
  footer: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  dashBtn: {
    backgroundColor: T.primary,
    borderRadius: 14,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dashBtnTx: { fontSize: 15, fontFamily: FONTS.sansBold, color: '#fff' },
});
