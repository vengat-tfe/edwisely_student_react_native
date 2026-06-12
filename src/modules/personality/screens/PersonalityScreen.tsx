// Personality (Big Five) flow — 1:1 with the prototype's PersonalityScreen.
// Modes: overview → 44-question quiz → report (current or an archived semester).
// No API (fake data + on-device scoring).
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Avatar, Bar, GradientHero, PageHeader, Ring, SecHead, TraitBar } from '../components';
import {
  bandLabel,
  BFI_ITEMS,
  BIG_FIVE,
  deriveType,
  PERSONALITY_HISTORY,
  PERSONALITY_TYPES,
  SCALE,
  scoreBigFive,
  seedAnswers,
  SIMILAR_PEERS,
} from '../data/personality';
import { Icon } from '../Icons';
import { FONTS, inkOn, ST, T, TEAL, type Tone } from '../theme';
import type { HistoryEntry, PersonalityType, Scores, TraitKey } from '../types';

const TKEYS: TraitKey[] = ['O', 'C', 'E', 'A', 'N'];
const typeByName = (name: string): PersonalityType =>
  Object.values(PERSONALITY_TYPES).find((t) => t.name === name) ?? PERSONALITY_TYPES.Explorer!;

export const PersonalityScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  const [answers, setAnswers] = useState<(number | null)[]>(seedAnswers);
  const [mode, setMode] = useState<'overview' | 'quiz' | 'report'>('overview');
  const [qi, setQi] = useState(0);
  const [reportSem, setReportSem] = useState<string>('current');

  const answered = answers.filter((a) => a != null).length;
  const allDone = answered === BFI_ITEMS.length;
  const scores = scoreBigFive(answers);
  const type = deriveType(scores);

  const Header = ({
    subtitle,
    onBack,
    right,
  }: {
    subtitle: string;
    onBack: () => void;
    right?: JSX.Element;
  }): JSX.Element => (
    <View style={{ paddingTop: insets.top }}>
      <PageHeader title="Personality" subtitle={subtitle} onBack={onBack} right={right} />
    </View>
  );

  // ───────── OVERVIEW ─────────
  if (mode === 'overview') {
    const ctaLabel = answered === 0 ? 'Start assessment' : allDone ? 'View report' : 'Continue';
    const startQuiz = (): void => {
      if (allDone) {
        setMode('report');
        return;
      }
      const f = answers.findIndex((a) => a == null);
      setQi(f === -1 ? 0 : f);
      setMode('quiz');
    };
    return (
      <View style={styles.screen}>
        <Header
          subtitle="A 44-question Big Five check-in you can take and refine each semester"
          onBack={() => navigation.goBack()}
        />
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 16 }}
        >
          <GradientHero from={TEAL.solid} to={TEAL.ink}>
            <View style={styles.heroIcon}>
              <Icon.sparkles size={24} color="#fff" />
            </View>
            <Text style={styles.heroTitle}>Know how you tick</Text>
            <Text style={styles.heroBlurb}>
              The Big Five measures five core traits. Answer 44 quick statements — no right answers.
              Edit anytime this semester.
            </Text>
            <Touchable accessibilityLabel={ctaLabel} onPress={startQuiz} style={styles.heroCta}>
              <Text style={[styles.heroCtaText, { color: TEAL.ink }]}>{ctaLabel}</Text>
              <Icon.arrowRight size={15} color={TEAL.ink} />
            </Touchable>
          </GradientHero>

          <View style={styles.progressCard}>
            <Ring
              value={Math.round((answered / BFI_ITEMS.length) * 100)}
              size={56}
              stroke={6}
              color={TEAL.solid}
            >
              <Text style={styles.ringText}>
                {answered}/{BFI_ITEMS.length}
              </Text>
            </Ring>
            <View style={{ flex: 1 }}>
              <Text style={styles.progTitle}>
                {allDone ? 'Complete' : `${BFI_ITEMS.length - answered} questions left`}
              </Text>
              <Text style={styles.progSub}>
                {allDone ? 'You can still revise any answer' : 'Take it in one go or across days'}
              </Text>
            </View>
          </View>

          {allDone ? (
            <Touchable
              accessibilityLabel="View your result"
              onPress={() => setMode('report')}
              style={[styles.resultCard, { borderColor: `${type.tone.solid}44` }]}
            >
              <View style={[styles.resultIcon, { backgroundColor: type.tone.soft }]}>
                <Icon.trophy size={21} color={type.tone.solid} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.resultEyebrow}>YOUR RESULT</Text>
                <Text style={styles.resultName}>{type.name}</Text>
                <Text style={[styles.resultLink, { color: type.tone.ink }]}>
                  View full report →
                </Text>
              </View>
            </Touchable>
          ) : null}

          <View>
            <SecHead label="What it measures" eyebrow="5 traits" />
            <View style={{ gap: 9 }}>
              {BIG_FIVE.map((t) => (
                <View key={t.key} style={styles.measureCard}>
                  <View style={styles.measureTop}>
                    <View style={[styles.keyBox, { backgroundColor: t.tone.soft }]}>
                      <Text style={[styles.keyBoxText, { color: t.tone.ink }]}>{t.key}</Text>
                    </View>
                    <Text style={styles.measureName}>{t.name}</Text>
                  </View>
                  <Text style={styles.measureBlurb}>{t.blurb}</Text>
                </View>
              ))}
            </View>
          </View>

          <View>
            <SecHead label="Previous reports" eyebrow={`${PERSONALITY_HISTORY.length} archived`} />
            <View style={styles.historyCard}>
              {PERSONALITY_HISTORY.slice()
                .reverse()
                .map((h, i, arr) => {
                  const ht = typeByName(h.type);
                  return (
                    <Touchable
                      key={h.sem}
                      accessibilityLabel={`${h.sem} report`}
                      onPress={() => {
                        setReportSem(h.sem);
                        setMode('report');
                      }}
                      style={[styles.historyRow, i < arr.length - 1 ? styles.historyDivider : null]}
                    >
                      <View style={[styles.historyIcon, { backgroundColor: ht.tone.soft }]}>
                        <Icon.sparkles size={16} color={ht.tone.solid} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={styles.row1}>
                          <Text style={styles.historySem}>{h.sem}</Text>
                          <Text style={styles.historyWhen}>{h.when}</Text>
                        </View>
                        <Text style={[styles.historyType, { color: ht.tone.ink }]}>{h.type}</Text>
                      </View>
                      <View style={styles.scoreChips}>
                        {TKEYS.map((k) => (
                          <Text key={k} style={styles.scoreChip}>
                            {k}
                            {h.scores[k]}
                          </Text>
                        ))}
                      </View>
                      <Icon.chevronRight size={16} color={T.muted} />
                    </Touchable>
                  );
                })}
            </View>
          </View>
        </ScrollView>
      </View>
    );
  }

  // ───────── QUIZ ─────────
  if (mode === 'quiz') {
    const it = BFI_ITEMS[qi];
    if (!it) {
      setMode('overview');
      return <View style={styles.screen} />;
    }
    const cur = answers[qi];
    const pct = Math.round(((qi + 1) / BFI_ITEMS.length) * 100);
    const goNext = (): void => {
      if (qi < BFI_ITEMS.length - 1) setQi(qi + 1);
      else setMode(allDone ? 'report' : 'overview');
    };
    return (
      <View style={styles.screen}>
        <Header
          subtitle={`Question ${qi + 1} of ${BFI_ITEMS.length}`}
          onBack={() => setMode('overview')}
        />
        <View style={{ paddingTop: 12, paddingHorizontal: 16 }}>
          <Bar value={pct} color={TEAL.solid} height={6} />
        </View>
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingTop: 18, paddingBottom: insets.bottom + 24 }}
        >
          <View style={styles.qHead}>
            <Text style={styles.qEyebrow}>I SEE MYSELF AS SOMEONE WHO…</Text>
            <Text style={styles.qText}>{it.q}</Text>
          </View>
          <View style={{ gap: 9 }}>
            {SCALE.map((sc) => {
              const on = cur === sc.v;
              return (
                <Touchable
                  key={sc.v}
                  accessibilityLabel={sc.l}
                  onPress={() => {
                    const next = [...answers];
                    next[qi] = sc.v;
                    setAnswers(next);
                    const doneNow = next.every((a) => a != null);
                    setTimeout(() => {
                      if (qi < BFI_ITEMS.length - 1) setQi(qi + 1);
                      else setMode(doneNow ? 'report' : 'overview');
                    }, 180);
                  }}
                  style={[
                    styles.scaleBtn,
                    {
                      borderColor: on ? TEAL.solid : T.line,
                      backgroundColor: on ? TEAL.soft : T.surface,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.scaleDot,
                      { borderWidth: on ? 0 : 2, backgroundColor: on ? TEAL.solid : 'transparent' },
                    ]}
                  >
                    {on ? <Icon.check size={13} color={inkOn(TEAL.solid)} /> : null}
                  </View>
                  <Text
                    style={[
                      styles.scaleLabel,
                      { fontFamily: on ? FONTS.sansSemibold : FONTS.sansMedium },
                    ]}
                  >
                    {sc.l}
                  </Text>
                </Touchable>
              );
            })}
          </View>
          <View style={styles.quizNav}>
            <Touchable
              accessibilityLabel="Back"
              disabled={qi === 0}
              onPress={() => qi > 0 && setQi(qi - 1)}
              style={[styles.navBtn, { opacity: qi === 0 ? 0.4 : 1 }]}
            >
              <Icon.chevronLeft size={15} color={T.muted} />
              <Text style={[styles.navBtnText, { color: T.muted }]}>Back</Text>
            </Touchable>
            <Text style={styles.savedText}>
              {answered}/{BFI_ITEMS.length} · saved
            </Text>
            <Touchable
              accessibilityLabel={qi === BFI_ITEMS.length - 1 ? 'Finish' : 'Skip'}
              onPress={goNext}
              style={styles.navBtn}
            >
              <Text style={[styles.navBtnText, { color: T.ink }]}>
                {qi === BFI_ITEMS.length - 1 ? 'Finish' : 'Skip'}
              </Text>
              <Icon.chevronRight size={15} color={T.ink} />
            </Touchable>
          </View>
        </ScrollView>
      </View>
    );
  }

  // ───────── REPORT ─────────
  const isHist = reportSem !== 'current';
  const histEntry: HistoryEntry | undefined = isHist
    ? PERSONALITY_HISTORY.find((h) => h.sem === reportSem)
    : undefined;
  const rScores: Scores = histEntry ? histEntry.scores : scores;
  const rType: PersonalityType = histEntry ? typeByName(histEntry.type) : type;
  const rTraitData = BIG_FIVE.map((t) => ({
    ...t,
    score: rScores[t.key],
    band: bandLabel(rScores[t.key]),
  }));
  const rDominant = rTraitData.slice().sort((a, b) => b.score - a.score)[0]!;
  const prev = PERSONALITY_HISTORY[PERSONALITY_HISTORY.length - 1];
  const timeline = [
    ...PERSONALITY_HISTORY.map((h) => ({ ...h, current: false })),
    { sem: 'Sem 5', when: 'Now', scores, type: type.name, current: true },
  ];

  return (
    <View style={styles.screen}>
      <Header
        subtitle={isHist ? `Big Five · ${histEntry?.when ?? ''}` : 'Big Five · this semester'}
        onBack={() => {
          setReportSem('current');
          setMode('overview');
        }}
        right={
          <View style={styles.finalPill}>
            <Icon.check size={11} color={ST.success} />
            <Text style={styles.finalPillText}>{isHist ? 'ARCHIVED' : 'FINAL'}</Text>
          </View>
        }
      />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 16 }}
      >
        <GradientHero from={rType.tone.solid} to={rType.tone.ink} padding={22}>
          <Text style={styles.archEyebrow}>YOUR ARCHETYPE</Text>
          <Text style={styles.archName}>{rType.name}</Text>
          <Text style={styles.archDesc}>
            {rType.desc} Your strongest trait is{' '}
            <Text style={{ fontFamily: FONTS.sansBold }}>{rDominant.name}</Text> ({rDominant.score}
            ).
          </Text>
        </GradientHero>

        <View style={styles.card}>
          <Text style={styles.cardEyebrow}>YOUR FIVE TRAITS</Text>
          <View style={{ gap: 14 }}>
            {rTraitData.map((t) => (
              <TraitBar key={t.key} trait={t} score={t.score} band={t.band} />
            ))}
          </View>
        </View>

        <View>
          <SecHead label="What this means" />
          <View style={{ gap: 10 }}>
            {rTraitData.map((t) => {
              const isHigh = t.score >= 50;
              const tone: Tone = t.tone;
              return (
                <View key={t.key} style={styles.detailCard}>
                  <View style={styles.detailTop}>
                    <View style={[styles.keyBox, { backgroundColor: tone.soft }]}>
                      <Text style={[styles.keyBoxText, { color: tone.ink }]}>{t.key}</Text>
                    </View>
                    <Text style={styles.detailName}>{t.name}</Text>
                    <Text style={[styles.detailBand, { color: tone.ink }]}>{t.band}</Text>
                  </View>
                  <Text style={styles.detailText}>{isHigh ? t.high : t.low}</Text>
                  <View style={styles.facetRow}>
                    {t.facets.map((f, i) => (
                      <Text
                        key={i}
                        style={[styles.facet, { color: tone.ink, backgroundColor: tone.soft }]}
                      >
                        {f}
                      </Text>
                    ))}
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardEyebrow}>CHANGE OVER TIME</Text>
          <View style={{ gap: 11 }}>
            {timeline.map((h, i) => {
              const ht = typeByName(h.type);
              return (
                <View key={i} style={styles.timelineRow}>
                  <Text style={[styles.timelineSem, { color: h.current ? ht.tone.ink : T.muted }]}>
                    {h.sem}
                  </Text>
                  <View style={styles.timelineBars}>
                    {TKEYS.map((k) => (
                      <View key={k} style={styles.timelineCell}>
                        <View
                          style={{
                            position: 'absolute',
                            bottom: 0,
                            left: 0,
                            right: 0,
                            height: `${h.scores[k]}%`,
                            backgroundColor: h.current ? ht.tone.solid : `${ht.tone.solid}66`,
                          }}
                        />
                      </View>
                    ))}
                  </View>
                  {h.current ? (
                    <View style={[styles.nowPill, { backgroundColor: ht.tone.solid }]}>
                      <Text style={[styles.nowPillText, { color: inkOn(ht.tone.solid) }]}>NOW</Text>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
          <View style={styles.timelineAxis}>
            {TKEYS.map((k) => (
              <Text key={k} style={styles.axisLabel}>
                {k}
              </Text>
            ))}
          </View>
        </View>

        <View>
          <SecHead label="Similar personalities" eyebrow="in your section" />
          <View style={{ gap: 9 }}>
            {SIMILAR_PEERS.map((p, i) => (
              <View key={i} style={styles.peerRow}>
                <Avatar initials={p.av} size={38} color={p.tone.solid} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.peerName}>{p.name}</Text>
                  <Text style={[styles.peerType, { color: p.tone.ink }]}>{p.type}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.peerMatch, { color: p.tone.ink }]}>{p.match}%</Text>
                  <Text style={styles.peerMatchLabel}>MATCH</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {prev ? (
          <Text style={styles.lastTaken}>
            Last taken {prev.when} · {prev.type}
          </Text>
        ) : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  row1: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  // hero
  heroIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    fontFamily: FONTS.serif,
    fontSize: 20,
    color: '#fff',
    letterSpacing: -0.3,
    marginTop: 12,
  },
  heroBlurb: { fontSize: 12.5, color: 'rgba(255,255,255,0.95)', marginTop: 5, lineHeight: 19 },
  heroCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#fff',
    height: 42,
    paddingHorizontal: 20,
    borderRadius: 9,
    marginTop: 15,
  },
  heroCtaText: { fontFamily: FONTS.sansSemibold, fontSize: 14 },
  // progress
  progressCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 16,
  },
  ringText: { fontFamily: FONTS.monoBold, fontSize: 11.5, color: T.ink },
  progTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  progSub: { fontSize: 11.5, color: T.muted, marginTop: 2 },
  // result
  resultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 16,
  },
  resultIcon: {
    width: 46,
    height: 46,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultEyebrow: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft, letterSpacing: 0.4 },
  resultName: { fontSize: 16, fontFamily: FONTS.sansBold, color: T.ink },
  resultLink: { fontSize: 12, fontFamily: FONTS.sansSemibold, marginTop: 1 },
  // measure
  measureCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    padding: 12,
  },
  measureTop: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 5 },
  keyBox: {
    width: 26,
    height: 26,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyBoxText: { fontFamily: FONTS.monoBold, fontSize: 12 },
  measureName: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  measureBlurb: { fontSize: 12, color: T.muted, lineHeight: 18 },
  // history
  historyCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    overflow: 'hidden',
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingVertical: 13,
    paddingHorizontal: 15,
  },
  historyDivider: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  historyIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historySem: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  historyWhen: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  historyType: { fontSize: 12, fontFamily: FONTS.sansSemibold, marginTop: 1 },
  scoreChips: {
    flexDirection: 'row',
    gap: 4,
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    maxWidth: 96,
  },
  scoreChip: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 4,
    overflow: 'hidden',
  },
  // quiz
  qHead: { alignItems: 'center', marginBottom: 22 },
  qEyebrow: {
    fontSize: 11,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    letterSpacing: 0.6,
    marginBottom: 12,
  },
  qText: {
    fontSize: 24,
    fontFamily: FONTS.serif,
    color: T.ink,
    lineHeight: 31,
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  scaleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  scaleDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scaleLabel: { fontSize: 14.5, color: T.ink },
  quizNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 24,
  },
  navBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 9,
  },
  navBtnText: { fontSize: 13, fontFamily: FONTS.sansSemibold },
  savedText: { fontSize: 11, color: T.mutedSoft, fontFamily: FONTS.mono },
  // report
  finalPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  finalPillText: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    letterSpacing: 0.4,
  },
  archEyebrow: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: 'rgba(255,255,255,0.85)',
    letterSpacing: 0.6,
  },
  archName: {
    fontSize: 27,
    fontFamily: FONTS.serif,
    color: '#fff',
    letterSpacing: -0.4,
    marginTop: 4,
  },
  archDesc: { fontSize: 13, color: 'rgba(255,255,255,0.95)', marginTop: 6, lineHeight: 20 },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 15,
  },
  cardEyebrow: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    letterSpacing: 0.5,
    marginBottom: 14,
  },
  detailCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    padding: 13,
  },
  detailTop: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 6 },
  detailName: { flex: 1, fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  detailBand: { fontSize: 10, fontFamily: FONTS.monoBold },
  detailText: { fontSize: 12.5, color: T.muted, lineHeight: 19 },
  facetRow: { flexDirection: 'row', gap: 6, marginTop: 9, flexWrap: 'wrap' },
  facet: {
    fontSize: 10.5,
    paddingVertical: 2,
    paddingHorizontal: 9,
    borderRadius: 999,
    overflow: 'hidden',
  },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  timelineSem: { width: 54, fontSize: 11.5, fontFamily: FONTS.monoBold },
  timelineBars: { flex: 1, flexDirection: 'row', gap: 4 },
  timelineCell: {
    flex: 1,
    height: 30,
    borderRadius: 5,
    backgroundColor: T.surfaceAlt,
    overflow: 'hidden',
  },
  nowPill: { paddingVertical: 2, paddingHorizontal: 7, borderRadius: 999 },
  nowPillText: { fontSize: 9, fontFamily: FONTS.monoBold },
  timelineAxis: { flexDirection: 'row', gap: 4, marginTop: 8, paddingLeft: 65 },
  axisLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 9,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
  },
  peerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  peerName: { fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  peerType: { fontSize: 11.5, fontFamily: FONTS.sansSemibold },
  peerMatch: { fontSize: 15, fontFamily: FONTS.monoBold },
  peerMatchLabel: { fontSize: 9, fontFamily: FONTS.mono, color: T.mutedSoft },
  lastTaken: { fontSize: 11.5, color: T.mutedSoft, textAlign: 'center', fontFamily: FONTS.mono },
});
