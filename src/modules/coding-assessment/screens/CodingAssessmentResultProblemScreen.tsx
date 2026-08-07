// Per-problem result: rubric scores, strengths/improvements, code viewer, submissions.
//
// EVERYTHING here comes from ONE call:
//   GET /codingAssessment/getCodingAssessmentProblemDetail?test_id=&problem_id=
// which returns the problem meta, statement, examples, best + all submissions, the scored
// result and the rubric. It deliberately does NOT read getTestDetails: that endpoint stops
// returning a usable payload once the attempt is over — which is what made this screen render
// "Nothing here yet" — and every call counts against the student's attempt limit server-side.
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Svg, { Circle } from 'react-native-svg';

import { EmptyState, Loader, Screen, Touchable } from '@core/components';
import { useTranslation } from '@core/i18n';

import { Icon } from '../components/icons';
import { useCodingAssessmentProblemResult } from '../hooks/useCodingAssessment';
import type {
  AssessmentRubricCategory,
  AssessmentSubmission,
} from '../services/codingAssessmentApi';
import { T, FONTS, diffColor } from '../theme';
import type { CodingAssessmentStackParamList, ResultProblemTab } from '../types';

type Props = NativeStackScreenProps<
  CodingAssessmentStackParamList,
  'CodingAssessmentResultProblem'
>;

/** Marks come back as decimals (2.0 / 1.5) — show "2", not "2.0". */
const fmtMarks = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(1));

// ─── Small score circle ───────────────────────────────────────────────────────

const CIRC_R = 28;
const CIRC_CX = 34;
const CIRC_CY = 34;
const CIRC_SIZE = 68;
const CIRC_STROKE = 5;
const CIRC_PERIM = 2 * Math.PI * CIRC_R;

const ScoreCircle = ({ earned, total }: { earned: number; total: number }) => {
  const pct = total > 0 ? Math.min(1, earned / total) : 0;
  const offset = CIRC_PERIM * (1 - pct);
  return (
    <View style={{ width: CIRC_SIZE, height: CIRC_SIZE }}>
      <Svg width={CIRC_SIZE} height={CIRC_SIZE}>
        <Circle
          cx={CIRC_CX}
          cy={CIRC_CY}
          r={CIRC_R}
          fill="none"
          stroke={T.lineSoft}
          strokeWidth={CIRC_STROKE}
        />
        <Circle
          cx={CIRC_CX}
          cy={CIRC_CY}
          r={CIRC_R}
          fill="none"
          stroke={T.primary}
          strokeWidth={CIRC_STROKE}
          strokeLinecap="round"
          strokeDasharray={`${CIRC_PERIM}`}
          strokeDashoffset={offset}
          transform={`rotate(-90, ${CIRC_CX}, ${CIRC_CY})`}
        />
      </Svg>
      <View style={circStyles.center}>
        <Text style={circStyles.num}>
          {fmtMarks(earned)}
          <Text style={circStyles.den}>/{total}</Text>
        </Text>
      </View>
    </View>
  );
};

const circStyles = StyleSheet.create({
  center: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  num: { fontSize: 14, fontFamily: FONTS.monoBold, color: T.primaryInk },
  den: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
});

// ─── Main screen ─────────────────────────────────────────────────────────────

export const CodingAssessmentResultProblemScreen = ({ route, navigation }: Props): JSX.Element => {
  const { id, problemId, sortedIndex, problemIds } = route.params;
  const displayNum = sortedIndex + 1;
  const totalProblems = problemIds.length;
  const { t } = useTranslation();

  const { data, isLoading } = useCodingAssessmentProblemResult(id, problemId);
  const [tab, setTab] = useState<ResultProblemTab>('result');
  const [openSubId, setOpenSubId] = useState<number | null>(null);

  if (isLoading) {
    return (
      <Screen scroll={false} style={{ backgroundColor: T.bg }}>
        <Loader label={t('codingAssessment.loading')} color={T.primary} />
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen scroll={false} style={{ backgroundColor: T.bg }}>
        <EmptyState title={t('states.emptyTitle')} body={t('states.emptyBody')} />
      </Screen>
    );
  }

  const { problem, result, body, examples, bestSubmission, allSubmissions, rubrics } = data;

  const testsPassed = result.testsPassed;
  const testsTotal = result.testsTotal;
  // result.totalTimeTakenMs is already in ms (the API's own total_timetaken) — no conversion.
  const runtimeMs = result.totalTimeTakenMs;
  // Only best_submission carries memory (all_submissions doesn't).
  const memMb = bestSubmission?.memory
    ? parseFloat((bestSubmission.memory / 1024).toFixed(1))
    : null;
  // No submission at all ⇒ the problem was never attempted; the API still returns a result row.
  const submitted = allSubmissions.length > 0 || bestSubmission != null;
  const resultStatus = submitted ? result.status : null;
  const isAccepted = resultStatus === 'Accepted';
  const lang = bestSubmission?.language ?? '—';
  const code = bestSubmission?.sourceCode ?? '';
  const codeLines = code ? code.split('\n') : [];

  const strengths = rubrics?.strengths ?? [];
  const improve = rubrics?.areasToImprove ?? [];

  // Feedback (only ever shown when `submitted`) is derived from the TEST COUNTS, not
  // result.status: the API can return "Accepted" while testsPassed < testsTotal, and trusting
  // status there would wrongly claim the full suite was cleared.
  const allPassed = testsTotal > 0 && testsPassed === testsTotal;
  const passedPct = testsTotal > 0 ? Math.round((testsPassed / testsTotal) * 100) : 0;
  const feedbackText = allPassed
    ? `Your solution cleared the full suite — all ${testsTotal} test${testsTotal === 1 ? '' : 's'} passed.`
    : `Your solution passed ${testsPassed} of ${testsTotal} test${testsTotal === 1 ? '' : 's'} (${passedPct}%). Review the failing cases and edge handling.`;

  const isLast = sortedIndex >= totalProblems - 1;
  const goTo = (nextSorted: number): void => {
    const nextId = problemIds[nextSorted];
    if (nextId == null) return;
    navigation.replace('CodingAssessmentResultProblem', {
      id,
      problemId: nextId,
      sortedIndex: nextSorted,
      problemIds,
    });
  };

  const TABS: { id: ResultProblemTab; label: string; icon: string }[] = [
    { id: 'problem', label: 'Problem', icon: 'doc' },
    { id: 'code', label: 'Code', icon: 'code' },
    { id: 'result', label: 'Result', icon: 'target' },
  ];

  return (
    // Safe-area fill is the header colour so the status bar reads as part of the header bar.
    <Screen scroll={false} padded={false} style={{ backgroundColor: T.surface }}>
      {/* Header */}
      <View style={styles.header}>
        <Touchable onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Icon name="chevL" size={16} color={T.muted} />
        </Touchable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {displayNum}. {problem.title}
          </Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            Problem {displayNum} of {totalProblems} · {lang}
          </Text>
        </View>
        <View style={styles.scoreWrap}>
          <Text style={styles.scoreNum}>{fmtMarks(problem.marksScored)}</Text>
          <Text style={styles.scoreDen}>/ {problem.totalMarks}</Text>
        </View>
      </View>

      {/* Tabs */}
      <View style={styles.tabs}>
        {TABS.map((tb) => (
          <Touchable
            key={tb.id}
            onPress={() => setTab(tb.id)}
            style={[styles.tabBtn, tab === tb.id && styles.tabBtnOn]}
          >
            <Icon name={tb.icon} size={13} color={tab === tb.id ? T.primary : T.mutedSoft} />
            <Text style={[styles.tabTx, tab === tb.id && styles.tabTxOn]}>{tb.label}</Text>
          </Touchable>
        ))}
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* ── RESULT TAB ── */}
        {tab === 'result' && (
          <>
            {/* Score summary */}
            <View style={styles.card}>
              <View style={styles.scoreCard}>
                <ScoreCircle earned={result.marksScored} total={result.totalMarks} />
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.acceptedTx,
                      { color: isAccepted ? T.success : resultStatus ? T.warning : T.muted },
                    ]}
                  >
                    {resultStatus ?? 'Not submitted'}
                  </Text>
                  {submitted ? (
                    <>
                      <Text style={styles.testPassTx}>
                        {testsPassed}/{testsTotal} test{testsTotal === 1 ? '' : 's'} passed
                        {result.label ? ` · ${result.label}` : ''}
                      </Text>
                      <View style={styles.metricsRow}>
                        <Icon name="clock" size={12} color={T.mutedSoft} />
                        <Text style={styles.metricTx}>
                          {runtimeMs > 0 ? `${runtimeMs} ms` : '< 1 ms'}
                        </Text>
                        {memMb != null && (
                          <>
                            <Icon name="layers" size={12} color={T.mutedSoft} />
                            <Text style={styles.metricTx}>{memMb} MB</Text>
                          </>
                        )}
                      </View>
                    </>
                  ) : (
                    <Text style={styles.testPassTx}>—</Text>
                  )}
                </View>
              </View>
            </View>

            {/* Rubric — nothing to mark on an unsubmitted problem, so the whole feedback
                section below (rubric, feedback note, strengths, improvements) is skipped. */}
            {submitted && rubrics && (
              <>
                <View style={styles.rubricHeader}>
                  <Icon name="target" size={14} color={T.mutedSoft} />
                  <Text style={styles.rubricHeaderTx}>MARKING RUBRIC</Text>
                </View>
                {rubrics.categories.map((cat: AssessmentRubricCategory, ci: number) => {
                  const pct = cat.total > 0 ? cat.scored / cat.total : 0;
                  const barColor = pct >= 1 ? T.success : pct > 0 ? T.warning : T.danger;
                  return (
                    <View key={ci} style={styles.rubricCard}>
                      <View style={styles.rubricTop}>
                        <Text style={styles.rubricCrit}>{cat.name}</Text>
                        <Text style={styles.rubricScore}>
                          {cat.scored}
                          <Text style={styles.rubricScoreDen}>/{cat.total}</Text>
                        </Text>
                      </View>
                      <View style={styles.rubricBar}>
                        <View
                          style={[
                            styles.rubricBarFill,
                            {
                              // A zero-score row still shows a full-width red track so the miss
                              // reads as "scored nothing", not "no data".
                              width: `${Math.round(Math.max(pct, pct === 0 ? 1 : 0) * 100)}%`,
                              backgroundColor: barColor,
                            },
                          ]}
                        />
                      </View>
                      <Text style={styles.levelTx}>
                        <Text style={styles.levelLabel}>LEVEL: </Text>
                        {cat.level}
                      </Text>
                    </View>
                  );
                })}
                <Text style={styles.rubricTotal}>
                  Rubric total:{' '}
                  <Text style={{ fontFamily: FONTS.sansBold }}>
                    {rubrics.marking.scored} / {rubrics.marking.total}
                  </Text>
                  {' — auto-marked from the test outcome.'}
                </Text>
              </>
            )}

            {submitted && (
              <>
                {/* Feedback */}
                <View style={styles.feedbackHeader}>
                  <Icon name="bulb" size={15} color={T.warning} />
                  <Text style={styles.feedbackTitle}>Feedback</Text>
                </View>
                <View style={styles.feedbackCard}>
                  <Text style={styles.feedbackTx}>{feedbackText}</Text>
                </View>

                {/* Strengths */}
                {strengths.length > 0 && (
                  <View style={styles.strengthsCard}>
                    <View style={styles.colorCardHeader}>
                      <Icon name="check" size={12} color={T.success} strokeWidth={2.5} />
                      <Text style={[styles.colorCardTitle, { color: T.success }]}>STRENGTHS</Text>
                    </View>
                    {strengths.map((s: string, i: number) => (
                      <View key={i} style={styles.bulletRow}>
                        <Text style={[styles.bullet, { color: T.success }]}>•</Text>
                        <Text style={[styles.bulletTx, { color: T.success }]}>{s}</Text>
                      </View>
                    ))}
                  </View>
                )}

                {/* Improvements */}
                {improve.length > 0 && (
                  <View style={styles.improveCard}>
                    <View style={styles.colorCardHeader}>
                      <Icon name="target" size={12} color={T.warning} />
                      <Text style={[styles.colorCardTitle, { color: T.warning }]}>
                        AREAS FOR IMPROVEMENT
                      </Text>
                    </View>
                    {improve.map((s: string, i: number) => (
                      <View key={i} style={styles.bulletRow}>
                        <Text style={[styles.bullet, { color: T.warning }]}>•</Text>
                        <Text style={[styles.bulletTx, { color: T.warning }]}>{s}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </>
            )}
          </>
        )}

        {/* ── CODE TAB ── */}
        {tab === 'code' && (
          <>
            {bestSubmission ? (
              <>
                <View style={styles.codeMeta}>
                  <View style={styles.langChip}>
                    <Text style={styles.langChipTx}>{lang}</Text>
                  </View>
                  <Text style={styles.codeMetaLabel}>
                    {codeLines.length} line{codeLines.length === 1 ? '' : 's'} ·{' '}
                    {bestSubmission.testsPassed}/{bestSubmission.testsTotal} tests
                  </Text>
                </View>
                {/* Long lines scroll sideways instead of wrapping mid-token. */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.edOuter}
                >
                  <View style={styles.edWrap}>
                    <View style={styles.gutter}>
                      {codeLines.map((_, i) => (
                        <Text key={i} style={styles.lineNum}>
                          {i + 1}
                        </Text>
                      ))}
                    </View>
                    <Text style={styles.codeText} selectable>
                      {code}
                    </Text>
                  </View>
                </ScrollView>
              </>
            ) : (
              <Text style={styles.noSubsTx}>This problem was not submitted during the test.</Text>
            )}

            <Text style={[styles.sectionTitle, { marginTop: 18 }]}>
              {t('codingAssessment.submissions')} ({allSubmissions.length})
            </Text>
            {allSubmissions.length === 0 ? (
              <Text style={styles.noSubsTx}>No submissions recorded.</Text>
            ) : (
              allSubmissions.map((sub: AssessmentSubmission, i: number) => {
                const ok = sub.status === 'Accepted';
                const open = openSubId === sub.id;
                return (
                  <View key={sub.id} style={[styles.subCard, open && styles.subCardOpen]}>
                    <Touchable
                      onPress={() => setOpenSubId((prev) => (prev === sub.id ? null : sub.id))}
                      style={styles.subRow}
                    >
                      <View
                        style={[
                          styles.subIcon,
                          { backgroundColor: ok ? T.successSoft : T.warningSoft },
                        ]}
                      >
                        <Icon
                          name={ok ? 'check' : 'flag'}
                          size={ok ? 14 : 12}
                          color={ok ? T.success : T.warning}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.subStatus, { color: ok ? T.success : T.warning }]}>
                          {sub.status}
                        </Text>
                        <Text style={styles.subMeta}>
                          {/* memory isn't in all_submissions — only best_submission has it */}
                          Attempt {allSubmissions.length - i} · {sub.language} · {sub.submittedAt}
                        </Text>
                      </View>
                      <Text style={styles.subScore}>
                        {sub.testsPassed}/{sub.testsTotal}
                      </Text>
                      <Icon name={open ? 'chevD' : 'chevR'} size={15} color={T.muted} />
                    </Touchable>
                    {open && (
                      <View style={styles.subExpanded}>
                        <View style={styles.tGrid}>
                          {Array.from({ length: sub.testsTotal }).map((_, k) => (
                            <View
                              key={k}
                              style={[
                                styles.tCell,
                                {
                                  backgroundColor:
                                    k < sub.testsPassed ? T.successSoft : T.dangerSoft,
                                },
                              ]}
                            >
                              <Icon
                                name={k < sub.testsPassed ? 'check' : 'x'}
                                size={9}
                                color={k < sub.testsPassed ? T.success : T.danger}
                                strokeWidth={2.6}
                              />
                            </View>
                          ))}
                        </View>
                        <Text style={[styles.subMeta, { marginTop: 7 }]}>
                          {sub.testsPassed} passed · {sub.testsTotal - sub.testsPassed} failed
                        </Text>
                        <ScrollView
                          horizontal
                          style={styles.codeBlock}
                          contentContainerStyle={{ paddingHorizontal: 12 }}
                        >
                          <Text style={styles.codeBlockTx}>{sub.sourceCode}</Text>
                        </ScrollView>
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </>
        )}

        {/* ── PROBLEM TAB ── */}
        {tab === 'problem' && (
          <>
            <View style={styles.tagRow}>
              <View
                style={[styles.diffPill, { backgroundColor: diffColor(problem.difficulty) + '1f' }]}
              >
                <Text style={[styles.diffPillTx, { color: diffColor(problem.difficulty) }]}>
                  {problem.difficulty}
                </Text>
              </View>
              {problem.topics ? <Text style={styles.topicTx}>{problem.topics}</Text> : null}
            </View>
            <Text style={styles.stmtTx}>{body || 'No statement was provided.'}</Text>
            {examples.length > 0 && <Text style={styles.sectionLabel}>EXAMPLES</Text>}
            {examples.map((ex, i) => (
              <View key={i} style={styles.exRow}>
                <Text style={styles.exKey}>Example {i + 1}</Text>
                <Text style={styles.exLine}>
                  <Text style={styles.exK}>Input: </Text>
                  {ex.in}
                </Text>
                <Text style={styles.exLine}>
                  <Text style={styles.exK}>Output: </Text>
                  {ex.out}
                </Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>

      {/* Bottom nav — Previous · Next, where the LAST problem's forward action is "All
          problems" (back to the results list). */}
      <View style={styles.bottomNav}>
        <Touchable
          onPress={() => goTo(sortedIndex - 1)}
          disabled={sortedIndex === 0}
          style={[styles.prevBtn, sortedIndex === 0 && styles.navBtnDim]}
        >
          <Icon name="chevL" size={14} color={sortedIndex === 0 ? T.mutedSoft : T.ink} />
          <Text style={[styles.prevBtnTx, sortedIndex === 0 && { color: T.mutedSoft }]}>
            Previous
          </Text>
        </Touchable>
        <Touchable
          onPress={() => (isLast ? navigation.goBack() : goTo(sortedIndex + 1))}
          style={styles.nextBtn}
        >
          {isLast ? <Icon name="list" size={14} color="#fff" /> : null}
          <Text style={styles.nextBtnTx}>{isLast ? 'All problems' : 'Next'}</Text>
          {isLast ? null : <Icon name="chevR" size={14} color="#fff" />}
        </Touchable>
      </View>
    </Screen>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 14,
    paddingVertical: 12,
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
  headerTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  headerSub: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 1 },
  scoreWrap: { flexDirection: 'row', alignItems: 'baseline', gap: 1 },
  scoreNum: { fontSize: 20, fontFamily: FONTS.monoBold, color: T.primaryInk },
  scoreDen: { fontSize: 12, fontFamily: FONTS.mono, color: T.mutedSoft },

  tabs: {
    flexDirection: 'row',
    backgroundColor: T.surfaceAlt,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 11,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabBtnOn: { backgroundColor: T.surface, borderBottomColor: T.primary },
  tabTx: { fontSize: 12, fontFamily: FONTS.sansSemiBold, color: T.muted },
  tabTxOn: { color: T.ink },

  // The page background lives on the scroller — <Screen> paints the header colour so the
  // status bar matches the header bar.
  scrollView: { flex: 1, backgroundColor: T.bg },
  scroll: { padding: 14, paddingBottom: 16 },

  card: {
    backgroundColor: T.surface,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: T.line,
    padding: 14,
    marginBottom: 14,
  },
  scoreCard: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  acceptedTx: { fontSize: 15, fontFamily: FONTS.sansBold },
  testPassTx: { fontSize: 12, fontFamily: FONTS.mono, color: T.muted, marginTop: 3 },
  metricsRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  metricTx: { fontSize: 11.5, fontFamily: FONTS.mono, color: T.mutedSoft },

  rubricHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  rubricHeaderTx: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    letterSpacing: 0.5,
  },
  rubricCard: {
    backgroundColor: T.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    padding: 13,
    marginBottom: 8,
  },
  rubricTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  rubricCrit: {
    flex: 1,
    fontSize: 13,
    fontFamily: FONTS.sansSemiBold,
    color: T.ink,
    marginRight: 10,
  },
  rubricScore: { fontSize: 13, fontFamily: FONTS.monoBold, color: T.ink },
  rubricScoreDen: { fontSize: 13, fontFamily: FONTS.mono, color: T.mutedSoft },
  rubricBar: {
    height: 7,
    borderRadius: 4,
    backgroundColor: T.lineSoft,
    overflow: 'hidden',
    marginBottom: 8,
  },
  rubricBarFill: { height: 7, borderRadius: 4 },
  levelTx: { fontSize: 11, fontFamily: FONTS.mono, color: T.muted },
  levelLabel: { fontFamily: FONTS.monoBold, color: T.mutedSoft },
  rubricTotal: {
    fontSize: 11.5,
    fontFamily: FONTS.sans,
    color: T.mutedSoft,
    marginBottom: 16,
    lineHeight: 17,
  },

  feedbackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 8,
  },
  feedbackTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  feedbackCard: {
    backgroundColor: T.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    padding: 14,
    marginBottom: 12,
  },
  feedbackTx: { fontSize: 13, fontFamily: FONTS.sans, color: T.ink, lineHeight: 20 },

  strengthsCard: {
    backgroundColor: T.successSoft,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  improveCard: {
    backgroundColor: T.warningSoft,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  colorCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  colorCardTitle: { fontSize: 10.5, fontFamily: FONTS.monoBold, letterSpacing: 0.5 },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 6 },
  bullet: { fontSize: 14, lineHeight: 20, fontFamily: FONTS.sansBold },
  bulletTx: { flex: 1, fontSize: 12.5, lineHeight: 19 },

  codeMeta: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 9 },
  langChip: {
    backgroundColor: T.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 7,
  },
  langChipTx: { fontSize: 11.5, fontFamily: FONTS.mono, color: T.primaryInk },
  codeMetaLabel: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft },
  edOuter: { backgroundColor: T.editorBg, borderRadius: 12 },
  edWrap: { flexDirection: 'row', backgroundColor: T.editorBg, minWidth: '100%' },
  gutter: { paddingVertical: 12, paddingHorizontal: 8 },
  lineNum: {
    fontSize: 11.5,
    fontFamily: FONTS.mono,
    color: '#5d5870',
    lineHeight: 18.5,
    textAlign: 'right',
  },
  codeText: {
    fontSize: 12,
    fontFamily: FONTS.mono,
    color: T.editorInk,
    lineHeight: 18.5,
    paddingTop: 12,
    paddingBottom: 12,
    paddingRight: 16,
  },
  sectionTitle: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink, marginBottom: 9 },
  noSubsTx: { fontSize: 12, fontFamily: FONTS.mono, color: T.mutedSoft },
  subCard: {
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 9,
    backgroundColor: T.surface,
  },
  subCardOpen: { borderColor: T.primary },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 11 },
  subIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subStatus: { fontSize: 13, fontFamily: FONTS.sansBold },
  subMeta: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  subScore: { fontFamily: FONTS.monoBold, fontSize: 12.5, color: T.ink },
  subExpanded: {
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
    backgroundColor: T.surfaceAlt,
    padding: 12,
  },
  tGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginBottom: 10 },
  tCell: { width: 18, height: 18, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  codeBlock: { backgroundColor: T.editorBg, borderRadius: 9, marginTop: 9, maxHeight: 200 },
  codeBlockTx: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    color: T.editorInk,
    lineHeight: 17,
    paddingVertical: 10,
  },

  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    marginBottom: 13,
  },
  diffPill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 6 },
  diffPillTx: { fontSize: 10.5, fontFamily: FONTS.monoBold },
  topicTx: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft },
  stmtTx: { fontSize: 13.5, color: T.ink, lineHeight: 21, marginBottom: 14 },
  sectionLabel: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 9,
  },
  exRow: {
    backgroundColor: T.surfaceAlt,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.lineSoft,
    padding: 11,
    marginBottom: 9,
  },
  exKey: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: T.mutedSoft, marginBottom: 5 },
  exLine: { fontSize: 12.5, fontFamily: FONTS.mono, color: T.ink, lineHeight: 19 },
  exK: { color: T.mutedSoft },

  bottomNav: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: T.surface,
    borderTopWidth: 1,
    borderTopColor: T.line,
  },
  prevBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  prevBtnTx: { fontSize: 14, fontFamily: FONTS.sansSemiBold, color: T.ink },
  nextBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 46,
    borderRadius: 12,
    backgroundColor: T.primary,
  },
  nextBtnTx: { fontSize: 14, fontFamily: FONTS.sansSemiBold, color: '#fff' },
  navBtnDim: { opacity: 0.45 },
});
