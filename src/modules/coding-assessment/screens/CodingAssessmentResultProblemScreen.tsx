// Per-problem result: rubric scores, strengths/improvements, code viewer, submissions.
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { EmptyState, Loader, Screen, Touchable } from '@core/components';
import { useTranslation } from '@core/i18n';
import { useAppSelector } from '@store/hooks';

import { Icon } from '../components/icons';
import { useCodingAssessmentDetail } from '../hooks/useCodingAssessment';
import { selectCodingAssessmentState } from '../store/slice';
import { T, FONTS, diffColor } from '../theme';
import type {
  CodingAssessmentStackParamList,
  Example,
  ResultProblemTab,
  RubricCriterion,
} from '../types';

type Props = NativeStackScreenProps<
  CodingAssessmentStackParamList,
  'CodingAssessmentResultProblem'
>;

const LEVEL_COLORS = [T.danger, T.warning, T.success] as const;

export const CodingAssessmentResultProblemScreen = ({ route, navigation }: Props): JSX.Element => {
  const { id, problemIndex: pi } = route.params;
  const { data: test, isLoading } = useCodingAssessmentDetail(id);
  const { session } = useAppSelector(selectCodingAssessmentState);
  const { t } = useTranslation();

  const [tab, setTab] = useState<ResultProblemTab>('result');
  const [openSubId, setOpenSubId] = useState<string | null>(null);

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

  const prob = test.problems[pi];
  if (!prob) {
    return (
      <Screen scroll={false} style={{ backgroundColor: T.bg }}>
        <EmptyState title="Not found" body="" />
      </Screen>
    );
  }

  const r = session.results[pi];
  const subs = session.submissions[pi] ?? [];
  const code = session.codes[pi] ?? '';
  const lang = session.langs[pi] ?? 'Python';
  const graded = prob.graded;

  // Rubric score: 0-2 index based on whether submitted + pass rate
  const rubricLevel = !r?.submitted
    ? 0
    : r.passed === r.total
      ? 2
      : r.passed / r.total >= 0.6
        ? 1
        : 0;
  const earnedMark = r?.submitted ? Math.round((r.passed / r.total) * prob.marks) : 0;

  return (
    <Screen scroll={false} padded={false} style={{ backgroundColor: T.bg }}>
      {/* Header */}
      <View style={styles.header}>
        <Touchable onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Icon name="back" size={18} color={T.ink} />
        </Touchable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {prob.title}
          </Text>
          <View style={styles.headerMeta}>
            <Text style={[styles.diffTx, { color: diffColor(prob.difficulty) }]}>
              {prob.difficulty}
            </Text>
            <Text style={styles.headerSep}>·</Text>
            <Text style={styles.headerSubTx}>{prob.topic}</Text>
          </View>
        </View>
        <View style={styles.ptsBox}>
          <Text style={styles.ptsVal}>
            {earnedMark}/{prob.marks}
          </Text>
          <Text style={styles.ptsLabel}>{t('codingAssessment.pts')}</Text>
        </View>
      </View>

      {/* Tabs */}
      <View style={styles.tabs}>
        {(['result', 'code', 'problem'] as ResultProblemTab[]).map((tb) => {
          const label = tb === 'result' ? 'Result' : tb === 'code' ? 'My Code' : 'Problem';
          return (
            <Touchable
              key={tb}
              onPress={() => setTab(tb)}
              style={[styles.tabBtn, tab === tb && styles.tabBtnOn]}
            >
              <Text style={[styles.tabTx, tab === tb && styles.tabTxOn]}>{label}</Text>
            </Touchable>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* ── RESULT TAB ── */}
        {tab === 'result' && (
          <>
            {/* Test pass grid */}
            {r?.submitted ? (
              <View style={styles.card}>
                <View style={styles.cardRow}>
                  <Text style={styles.cardTitle}>Test Cases</Text>
                  <Text
                    style={[
                      styles.passStatus,
                      { color: r.passed === r.total ? T.success : T.warning },
                    ]}
                  >
                    {r.passed}/{r.total} passed
                  </Text>
                </View>
                <View style={styles.tGrid}>
                  {Array.from({ length: r.total }).map((_, k) => (
                    <View
                      key={k}
                      style={[
                        styles.tCell,
                        { backgroundColor: k < r.passed ? T.successSoft : T.dangerSoft },
                      ]}
                    >
                      <Icon
                        name={k < r.passed ? 'check' : 'x'}
                        size={10}
                        color={k < r.passed ? T.success : T.danger}
                        strokeWidth={2.6}
                      />
                    </View>
                  ))}
                </View>
                {r.runtimeMs != null && (
                  <View style={styles.metaRow}>
                    <View>
                      <Text style={styles.metaLabel}>RUNTIME</Text>
                      <Text style={styles.metaValue}>{r.runtimeMs} ms</Text>
                    </View>
                    <View>
                      <Text style={styles.metaLabel}>MEMORY</Text>
                      <Text style={styles.metaValue}>{r.memMb} MB</Text>
                    </View>
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.card}>
                <View style={styles.noSubmitRow}>
                  <Icon name="x" size={16} color={T.danger} />
                  <Text style={styles.noSubmitTx}>Not submitted</Text>
                </View>
                <Text style={styles.noSubmitBody}>
                  This problem was not submitted during the test.
                </Text>
              </View>
            )}

            {/* Rubric */}
            <Text style={styles.sectionTitle}>{t('codingAssessment.rubric')}</Text>
            {graded.rubric.map((crit: RubricCriterion, ci: number) => (
              <View key={ci} style={styles.rubricCard}>
                <View style={styles.rubricTop}>
                  <Text style={styles.rubricCrit}>{crit.c}</Text>
                  <Text style={styles.rubricPts}>
                    {rubricLevel === 2 ? crit.m : rubricLevel === 1 ? Math.round(crit.m * 0.6) : 0}/
                    {crit.m} pts
                  </Text>
                </View>
                <View style={styles.levelsRow}>
                  {crit.lv.map((lv: string, li: number) => (
                    <View
                      key={li}
                      style={[
                        styles.levelPill,
                        li === rubricLevel && {
                          backgroundColor: `${LEVEL_COLORS[li]}1f`,
                          borderColor: `${LEVEL_COLORS[li]}66`,
                        },
                      ]}
                    >
                      <View style={[styles.levelDot, { backgroundColor: LEVEL_COLORS[li] }]} />
                      <Text
                        style={[
                          styles.levelTx,
                          li === rubricLevel && {
                            color: LEVEL_COLORS[li],
                            fontFamily: FONTS.sansBold,
                          },
                        ]}
                      >
                        {lv}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ))}

            {/* Strengths */}
            <Text style={styles.sectionTitle}>{t('codingAssessment.strengths')}</Text>
            <View style={styles.feedCard}>
              {graded.strengths.map((s: string, i: number) => (
                <View key={i} style={styles.feedRow}>
                  <View style={[styles.feedIcon, { backgroundColor: T.successSoft }]}>
                    <Icon name="check" size={12} color={T.success} strokeWidth={2.4} />
                  </View>
                  <Text style={styles.feedTx}>{s}</Text>
                </View>
              ))}
            </View>

            {/* Improvements */}
            <Text style={styles.sectionTitle}>{t('codingAssessment.improvements')}</Text>
            <View style={styles.feedCard}>
              {graded.improve.map((s: string, i: number) => (
                <View key={i} style={styles.feedRow}>
                  <View style={[styles.feedIcon, { backgroundColor: T.warningSoft }]}>
                    <Icon name="flag" size={12} color={T.warning} />
                  </View>
                  <Text style={styles.feedTx}>{s}</Text>
                </View>
              ))}
            </View>
          </>
        )}

        {/* ── CODE TAB ── */}
        {tab === 'code' && (
          <>
            <View style={styles.codeMeta}>
              <View style={styles.langChip}>
                <Text style={styles.langChipTx}>{lang}</Text>
              </View>
              <Text style={styles.codeMetaLabel}>{code.split('\n').length} lines</Text>
            </View>
            <View style={styles.edWrap}>
              <View style={styles.gutter}>
                {code.split('\n').map((_, i) => (
                  <Text key={i} style={styles.lineNum}>
                    {i + 1}
                  </Text>
                ))}
              </View>
              <Text style={styles.codeText} selectable>
                {code}
              </Text>
            </View>

            {/* Submission history */}
            <Text style={[styles.sectionTitle, { marginTop: 18 }]}>
              {t('codingAssessment.submissions')} ({subs.length})
            </Text>
            {subs.length === 0 ? (
              <Text style={styles.noSubsTx}>No submissions recorded.</Text>
            ) : (
              subs.map((sub, i) => {
                const ok = sub.passed === sub.total;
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
                          {ok ? 'Accepted' : 'Partially correct'}
                        </Text>
                        <Text style={styles.subMeta}>
                          Attempt {subs.length - i} · {sub.lang} · {sub.runtimeMs} ms · {sub.memMb}{' '}
                          MB
                        </Text>
                      </View>
                      <Text style={styles.subScore}>
                        {sub.passed}/{sub.total}
                      </Text>
                      <Icon name={open ? 'chevD' : 'chevR'} size={15} color={T.muted} />
                    </Touchable>
                    {open && (
                      <View style={styles.subExpanded}>
                        <View style={styles.tGrid}>
                          {Array.from({ length: sub.total }).map((_, k) => (
                            <View
                              key={k}
                              style={[
                                styles.tCell,
                                { backgroundColor: k < sub.passed ? T.successSoft : T.dangerSoft },
                              ]}
                            >
                              <Icon
                                name={k < sub.passed ? 'check' : 'x'}
                                size={9}
                                color={k < sub.passed ? T.success : T.danger}
                                strokeWidth={2.6}
                              />
                            </View>
                          ))}
                        </View>
                        <Text style={[styles.subMeta, { marginTop: 7 }]}>
                          {sub.passed} passed · {sub.total - sub.passed} failed
                        </Text>
                        <ScrollView
                          horizontal
                          style={styles.codeBlock}
                          contentContainerStyle={{ paddingHorizontal: 12 }}
                        >
                          <Text style={styles.codeBlockTx}>{sub.code}</Text>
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
                style={[styles.diffPill, { backgroundColor: diffColor(prob.difficulty) + '1f' }]}
              >
                <Text style={[styles.diffPillTx, { color: diffColor(prob.difficulty) }]}>
                  {prob.difficulty}
                </Text>
              </View>
              <Text style={styles.topicTx}>{prob.topic}</Text>
              <Text style={styles.topicTx}>· Acc. {prob.acceptance}</Text>
            </View>
            <Text style={styles.stmtTx}>{prob.statement}</Text>
            <Text style={styles.sectionLabel}>EXAMPLES</Text>
            {prob.examples.map((ex: Example, i: number) => (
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
                {ex.note ? <Text style={styles.exNote}>{ex.note}</Text> : null}
              </View>
            ))}
            <Text style={[styles.sectionLabel, { marginTop: 14 }]}>CONSTRAINTS</Text>
            {prob.constraints.map((c: string, i: number) => (
              <View key={i} style={styles.constraintRow}>
                <View style={styles.bullet} />
                <Text style={styles.constraintTx}>{c}</Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>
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
  headerTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  headerMeta: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 1 },
  diffTx: { fontSize: 10, fontFamily: FONTS.monoBold },
  headerSep: { fontSize: 10, color: T.mutedSoft },
  headerSubTx: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  ptsBox: { alignItems: 'flex-end' },
  ptsVal: { fontSize: 13.5, fontFamily: FONTS.monoBold, color: T.ink },
  ptsLabel: { fontSize: 9, fontFamily: FONTS.mono, color: T.mutedSoft },
  tabs: {
    flexDirection: 'row',
    backgroundColor: T.surfaceAlt,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabBtnOn: { backgroundColor: T.surface, borderBottomColor: T.primary },
  tabTx: { fontSize: 12.5, fontFamily: FONTS.sansSemiBold, color: T.muted },
  tabTxOn: { color: T.ink },
  scroll: { padding: 16, paddingBottom: 28 },
  card: {
    backgroundColor: T.surface,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: T.line,
    padding: 14,
    marginBottom: 11,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  cardTitle: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink },
  passStatus: { fontSize: 13, fontFamily: FONTS.monoBold },
  tGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginBottom: 10 },
  tCell: { width: 18, height: 18, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  metaRow: { flexDirection: 'row', gap: 26, marginTop: 4 },
  metaLabel: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  metaValue: { fontSize: 15, fontFamily: FONTS.monoBold, color: T.ink, marginTop: 3 },
  noSubmitRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 5 },
  noSubmitTx: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.danger },
  noSubmitBody: { fontSize: 12, color: T.muted, lineHeight: 18 },
  sectionTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink, marginBottom: 10 },
  rubricCard: {
    backgroundColor: T.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    padding: 13,
    marginBottom: 9,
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
  rubricPts: { fontSize: 12, fontFamily: FONTS.monoBold, color: T.ink },
  levelsRow: { flexDirection: 'row', gap: 7, flexWrap: 'wrap' },
  levelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: T.lineSoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  levelDot: { width: 6, height: 6, borderRadius: 3 },
  levelTx: { fontSize: 11, fontFamily: FONTS.sansSemiBold, color: T.muted },
  feedCard: {
    backgroundColor: T.surface,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: T.line,
    padding: 13,
    marginBottom: 11,
  },
  feedRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 9 },
  feedIcon: {
    width: 22,
    height: 22,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 1,
  },
  feedTx: { flex: 1, fontSize: 12.5, color: T.ink, lineHeight: 19 },
  codeMeta: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 9 },
  langChip: {
    backgroundColor: T.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 7,
  },
  langChipTx: { fontSize: 11.5, fontFamily: FONTS.mono, color: T.primaryInk },
  codeMetaLabel: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft },
  edWrap: {
    flexDirection: 'row',
    backgroundColor: T.editorBg,
    borderRadius: 12,
    overflow: 'hidden',
  },
  gutter: { paddingVertical: 12, paddingHorizontal: 8 },
  lineNum: {
    fontSize: 11.5,
    fontFamily: FONTS.mono,
    color: '#5d5870',
    lineHeight: 18.5,
    textAlign: 'right',
  },
  codeText: {
    flex: 1,
    fontSize: 12,
    fontFamily: FONTS.mono,
    color: T.editorInk,
    lineHeight: 18.5,
    paddingTop: 12,
    paddingBottom: 12,
    paddingRight: 12,
  },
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
  exNote: { fontSize: 12, color: T.muted, marginTop: 5 },
  constraintRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginBottom: 6 },
  bullet: { width: 5, height: 5, borderRadius: 3, backgroundColor: T.mutedSoft, marginTop: 8 },
  constraintTx: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 19 },
});
