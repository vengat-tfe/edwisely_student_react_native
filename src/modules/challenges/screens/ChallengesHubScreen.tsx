// Challenges hub — 1:1 with the prototype's ChallengesScreen. Today's two
// challenges (aptitude/coding), lifetime stats, 4-week heatmap, accuracy-by-topic,
// leaderboard (preview + full board sheet) and searchable past questions.
import { useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Bar, LbRow, PageHeader, PrimaryButton, SecHead } from '../components';
import {
  APTITUDE,
  CODING,
  DAILY_HEATMAP,
  DAILY_HEATMAP_WEEKS,
  DAILY_LEADERBOARD,
  DAILY_PAST,
  DAILY_STATS,
  DAILY_TOPICS,
} from '../data/challenges';
import { Icon, type IconProps } from '../Icons';
import { FONTS, gradeColor, ORANGE, PRIMARY, ST, T, TEAL, type Tone } from '../theme';
import type { ChallengeKind, PastQuestion } from '../types';
import type { ComponentType } from 'react';

const TOPIC_CAP = 5;

type Today = {
  kind: ChallengeKind;
  label: string;
  sub: string;
  xp: number;
  tone: Tone;
  streak: number;
  cad: string;
  icon: ComponentType<IconProps>;
};

export const ChallengesHubScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const S = DAILY_STATS;

  const [openReview, setOpenReview] = useState<string | null>(null);
  const [pastFilter, setPastFilter] = useState<'all' | ChallengeKind>('all');
  const [pastQuery, setPastQuery] = useState('');
  const [pastLimit, setPastLimit] = useState(8);
  const [fullBoard, setFullBoard] = useState(false);
  const [topicQuery, setTopicQuery] = useState('');
  const [topicsExpanded, setTopicsExpanded] = useState(false);

  const today: Today[] = [
    {
      kind: 'aptitude',
      label: 'Question of the day',
      sub: APTITUDE.topic,
      xp: APTITUDE.xp,
      tone: ORANGE,
      streak: S.aptStreak,
      cad: 'Daily',
      icon: Icon.target,
    },
    {
      kind: 'coding',
      label: "This week's problem",
      sub: CODING.topic,
      xp: CODING.xp,
      tone: TEAL,
      streak: S.codeStreak,
      cad: 'Weekly',
      icon: Icon.code,
    },
  ];

  const stats = [
    { v: String(S.aptStreak), l: 'apt streak', i: Icon.flame, c: ORANGE.solid },
    { v: String(S.solvedTotal), l: 'total solved', i: Icon.check, c: TEAL.solid },
    { v: `${S.accuracy}%`, l: 'accuracy', i: Icon.target, c: TEAL.solid },
    { v: String(S.xpFromDaily), l: 'XP from daily', i: Icon.zap, c: ORANGE.solid },
    { v: `#${S.rank}`, l: 'class rank', i: Icon.trophy, c: TEAL.solid },
    { v: String(S.bestStreak), l: 'best streak', i: Icon.trend, c: ORANGE.solid },
  ];

  const ql = pastQuery.trim().toLowerCase();
  const pastAll = useMemo(
    () =>
      DAILY_PAST.filter(
        (p) =>
          (pastFilter === 'all' || p.kind === pastFilter) &&
          (!ql || p.q.toLowerCase().includes(ql) || (p.topic || '').toLowerCase().includes(ql)),
      ),
    [pastFilter, ql],
  );
  const pastShown = pastAll.slice(0, pastLimit);

  const tq = topicQuery.trim().toLowerCase();
  const topicsSorted = useMemo(
    () =>
      [...DAILY_TOPICS]
        .filter((t) => !tq || t.name.toLowerCase().includes(tq))
        .sort((a, b) => a.acc - b.acc),
    [tq],
  );
  const topicsShown = topicsExpanded ? topicsSorted : topicsSorted.slice(0, TOPIC_CAP);

  const activeDays = DAILY_HEATMAP.filter((x) => x > 0).length;
  const me = DAILY_LEADERBOARD.find((r) => r.self);
  const top8 = DAILY_LEADERBOARD.slice(0, 8);
  const meInTop8 = top8.some((r) => r.self);

  const solve = (kind: ChallengeKind): void =>
    navigation.navigate(kind === 'coding' ? ('CodingSolve' as never) : ('AptitudeSolve' as never));

  return (
    <View style={styles.screen}>
      <View style={{ paddingTop: insets.top }}>
        <PageHeader
          title="Challenges"
          subtitle="Daily aptitude & weekly coding — streaks, stats and the leaderboard"
          onBack={() => navigation.goBack()}
        />
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 16 }}
        keyboardShouldPersistTaps="handled"
      >
        {/* TODAY'S CHALLENGES */}
        <View style={{ gap: 11 }}>
          {today.map((q) => {
            const QI = q.icon;
            return (
              <View key={q.kind} style={[styles.todayCard, { borderColor: `${q.tone.solid}33` }]}>
                <View style={[styles.todayStripe, { backgroundColor: q.tone.solid }]} />
                <View style={{ padding: 15 }}>
                  <View style={styles.todayHead}>
                    <View style={[styles.todayIcon, { backgroundColor: q.tone.soft }]}>
                      <QI size={19} color={q.tone.solid} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.todayCad, { color: q.tone.ink }]}>
                        {q.cad} · +{q.xp} XP
                      </Text>
                      <Text style={styles.todayLabel}>{q.label}</Text>
                    </View>
                    <View style={styles.row1}>
                      <Icon.flame size={13} color={ORANGE.solid} />
                      <Text style={styles.streakNum}>{q.streak}</Text>
                    </View>
                  </View>
                  <Text style={styles.todaySub}>{q.sub}</Text>
                  <PrimaryButton
                    label="Solve now"
                    icon="play"
                    tone={q.tone}
                    height={40}
                    fontSize={13.5}
                    onPress={() => solve(q.kind)}
                  />
                </View>
              </View>
            );
          })}
        </View>

        {/* STATS GRID */}
        <View style={styles.statGrid}>
          {stats.map((s, i) => {
            const SI = s.i;
            return (
              <View key={i} style={styles.statCard}>
                <SI size={14} color={s.c} />
                <Text style={styles.statValue}>{s.v}</Text>
                <Text style={styles.statLabel}>{s.l}</Text>
              </View>
            );
          })}
        </View>

        {/* HEATMAP */}
        <View style={styles.card}>
          <View style={styles.heatTop}>
            <Text style={styles.cardEyebrow}>LAST 4 WEEKS</Text>
            <View style={styles.row1}>
              <Text style={styles.legendText}>Less</Text>
              <View style={[styles.legendSq, { backgroundColor: T.surfaceAlt }]} />
              <View style={[styles.legendSq, { backgroundColor: `${TEAL.solid}55` }]} />
              <View style={[styles.legendSq, { backgroundColor: TEAL.solid }]} />
              <Text style={styles.legendText}>More</Text>
            </View>
          </View>
          <View style={styles.heatBody}>
            <View style={styles.heatDayLabels}>
              {['M', 'W', 'F'].map((d) => (
                <Text key={d} style={styles.heatDayLabel}>
                  {d}
                </Text>
              ))}
            </View>
            <View style={{ gap: 4 }}>
              {Array.from({ length: 7 }).map((_, day) => (
                <View key={day} style={{ flexDirection: 'row', gap: 4 }}>
                  {Array.from({ length: DAILY_HEATMAP_WEEKS }).map((__, w) => {
                    const v = DAILY_HEATMAP[w * 7 + day] ?? 0;
                    const bg = v === 0 ? T.surfaceAlt : v === 1 ? `${TEAL.solid}55` : TEAL.solid;
                    return (
                      <View
                        key={w}
                        style={{
                          width: 14,
                          height: 14,
                          borderRadius: 3,
                          backgroundColor: bg,
                          borderWidth: 1,
                          borderColor: v === 0 ? T.line : 'transparent',
                        }}
                      />
                    );
                  })}
                </View>
              ))}
            </View>
            <View style={styles.heatSummary}>
              <Text style={styles.heatBig}>
                {activeDays}
                <Text style={styles.heatBigSub}>/{DAILY_HEATMAP.length}</Text>
              </Text>
              <Text style={styles.heatNote}>active days · best run {S.bestStreak}</Text>
            </View>
          </View>
        </View>

        {/* ACCURACY BY TOPIC */}
        <View style={styles.card}>
          <View style={styles.heatTop}>
            <Text style={styles.cardEyebrow}>ACCURACY BY TOPIC</Text>
            <Text style={styles.legendText}>weakest first · {DAILY_TOPICS.length} topics</Text>
          </View>
          <View style={styles.searchBoxSm}>
            <Icon.search size={14} color={T.muted} />
            <TextInput
              value={topicQuery}
              onChangeText={(v) => {
                setTopicQuery(v);
                setTopicsExpanded(true);
              }}
              placeholder="Filter topics…"
              placeholderTextColor={T.mutedSoft}
              style={styles.searchInput}
            />
            {topicQuery ? (
              <Touchable accessibilityLabel="Clear" onPress={() => setTopicQuery('')}>
                <Icon.x size={13} color={T.mutedSoft} />
              </Touchable>
            ) : null}
          </View>
          <View style={{ gap: 11 }}>
            {topicsShown.map((t, i) => (
              <View key={i}>
                <View style={styles.rowBetween}>
                  <Text style={styles.topicName}>{t.name}</Text>
                  <Text style={[styles.topicAcc, { color: gradeColor(t.acc) }]}>{t.acc}%</Text>
                </View>
                <Bar value={t.acc} color={gradeColor(t.acc)} height={6} />
              </View>
            ))}
            {topicsShown.length === 0 ? (
              <Text style={styles.emptyText}>No topics match &quot;{topicQuery}&quot;.</Text>
            ) : null}
          </View>
          {!tq && topicsSorted.length > TOPIC_CAP ? (
            <Touchable
              accessibilityLabel="Toggle topics"
              onPress={() => setTopicsExpanded((v) => !v)}
              style={styles.expandBtn}
            >
              <Text style={styles.expandText}>
                {topicsExpanded ? 'Show fewer topics' : `Show all ${topicsSorted.length} topics`}
              </Text>
              <Icon.chevronDown size={12} color={T.muted} />
            </Touchable>
          ) : null}
        </View>

        {/* LEADERBOARD PREVIEW */}
        <View style={styles.cardFlush}>
          <View style={styles.lbHead}>
            <View style={[styles.lbHeadIcon, { backgroundColor: ORANGE.soft }]}>
              <Icon.trophy size={15} color={ORANGE.solid} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.lbHeadTitle}>Leaderboard</Text>
              <Text style={styles.lbHeadSub}>your section · this month</Text>
            </View>
          </View>
          {top8.map((r, i) => (
            <LbRow key={i} r={r} last={i === 7} />
          ))}
          {!meInTop8 && me ? (
            <>
              <Text style={styles.lbEllipsis}>···</Text>
              <LbRow r={me} last />
            </>
          ) : null}
          <Touchable
            accessibilityLabel="View full leaderboard"
            onPress={() => setFullBoard(true)}
            style={styles.lbFooter}
          >
            <Text style={styles.lbFooterText}>View full leaderboard</Text>
            <Icon.arrowRight size={13} color={PRIMARY} />
          </Touchable>
        </View>

        {/* PAST QUESTIONS */}
        <View>
          <SecHead label="Past questions" eyebrow={`${DAILY_PAST.length} answered · search any`} />
          <View style={{ gap: 9, marginBottom: 11 }}>
            <View style={styles.searchBox}>
              <Icon.search size={15} color={T.muted} />
              <TextInput
                value={pastQuery}
                onChangeText={(v) => {
                  setPastQuery(v);
                  setPastLimit(8);
                }}
                placeholder="Search by question or topic…"
                placeholderTextColor={T.mutedSoft}
                style={styles.searchInput}
              />
              {pastQuery ? (
                <Touchable accessibilityLabel="Clear" onPress={() => setPastQuery('')}>
                  <Icon.x size={14} color={T.mutedSoft} />
                </Touchable>
              ) : null}
            </View>
            <View style={styles.segment}>
              {(
                [
                  { k: 'all', label: 'All' },
                  { k: 'aptitude', label: 'Aptitude' },
                  { k: 'coding', label: 'Coding' },
                ] as const
              ).map((f) => {
                const on = pastFilter === f.k;
                return (
                  <Touchable
                    key={f.k}
                    accessibilityLabel={f.label}
                    onPress={() => {
                      setPastFilter(f.k);
                      setPastLimit(8);
                    }}
                    style={[styles.segBtn, on ? styles.segBtnOn : null]}
                  >
                    <Text style={[styles.segText, on ? styles.segTextOn : null]}>{f.label}</Text>
                  </Touchable>
                );
              })}
            </View>
          </View>
          <View style={{ gap: 9 }}>
            {pastShown.map((p) => (
              <PastRow
                key={p.id}
                p={p}
                open={openReview === p.id}
                onToggle={() => setOpenReview(openReview === p.id ? null : p.id)}
              />
            ))}
            {pastShown.length === 0 ? (
              <Text style={[styles.emptyText, { padding: 24 }]}>
                No questions match &quot;{pastQuery}&quot;.
              </Text>
            ) : null}
          </View>
          {pastShown.length < pastAll.length ? (
            <Touchable
              accessibilityLabel="Show more"
              onPress={() => setPastLimit((n) => n + 8)}
              style={styles.showMore}
            >
              <Text style={styles.showMoreText}>
                Show more ({pastAll.length - pastShown.length} older)
              </Text>
            </Touchable>
          ) : null}
        </View>
      </ScrollView>

      {/* FULL LEADERBOARD SHEET */}
      <Modal
        visible={fullBoard}
        transparent
        animationType="fade"
        onRequestClose={() => setFullBoard(false)}
      >
        <View style={styles.sheetOverlay}>
          <Touchable
            accessibilityLabel="Close"
            onPress={() => setFullBoard(false)}
            style={StyleSheet.absoluteFill}
          >
            <View />
          </Touchable>
          <View style={[styles.sheet, { paddingBottom: insets.bottom }]}>
            <View style={styles.sheetHead}>
              <View
                style={[styles.lbHeadIcon, { width: 36, height: 36, backgroundColor: ORANGE.soft }]}
              >
                <Icon.trophy size={17} color={ORANGE.solid} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Daily leaderboard</Text>
                <Text style={styles.lbHeadSub}>
                  Your section · {DAILY_LEADERBOARD.length} ranked this month
                </Text>
              </View>
              <Touchable
                accessibilityLabel="Close"
                onPress={() => setFullBoard(false)}
                style={styles.sheetClose}
              >
                <Icon.x size={15} color={T.muted} />
              </Touchable>
            </View>
            <ScrollView>
              {DAILY_LEADERBOARD.map((r, i) => (
                <LbRow key={i} r={r} last={i === DAILY_LEADERBOARD.length - 1} />
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const PastRow = ({
  p,
  open,
  onToggle,
}: {
  p: PastQuestion;
  open: boolean;
  onToggle: () => void;
}): JSX.Element => {
  const got = p.solved ? true : p.yourAns === p.correct;
  const tone = p.kind === 'coding' ? TEAL : ORANGE;
  return (
    <View style={[styles.pastCard, { borderColor: open ? `${tone.solid}55` : T.line }]}>
      <Touchable accessibilityLabel={p.q} onPress={onToggle} style={styles.pastBtn}>
        <View
          style={[styles.pastStatus, { backgroundColor: got ? ST.successSoft : `${ST.danger}1A` }]}
        >
          {got ? (
            <Icon.check size={14} color={ST.success} />
          ) : (
            <Icon.x size={13} color={ST.danger} />
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.pastQ} numberOfLines={1}>
            {p.q}
          </Text>
          <View style={styles.pastMeta}>
            <View style={[styles.pastKind, { backgroundColor: tone.soft }]}>
              <Text style={[styles.pastKindText, { color: tone.ink }]}>
                {p.kind === 'coding' ? 'Coding' : 'Aptitude'}
              </Text>
            </View>
            <Text style={styles.pastDate}>
              {p.date} · {p.topic}
            </Text>
          </View>
        </View>
        <Icon.chevronDown size={16} color={T.muted} />
      </Touchable>
      {open ? (
        <View style={styles.pastBody}>
          <Text style={styles.pastBodyQ}>{p.q}</Text>
          {p.options ? (
            <View style={{ gap: 6 }}>
              {p.options.map((opt, k) => {
                const isCorrect = k === p.correct;
                const isYours = k === p.yourAns;
                let bg: string = T.surface;
                let bd: string = T.line;
                let label: string | null = null;
                if (isCorrect) {
                  bg = ST.successSoft;
                  bd = ST.success;
                  label = 'Correct';
                } else if (isYours) {
                  bg = `${ST.danger}14`;
                  bd = ST.danger;
                  label = 'Your answer';
                }
                return (
                  <View key={k} style={[styles.optRow, { backgroundColor: bg, borderColor: bd }]}>
                    <View
                      style={[
                        styles.optLetter,
                        {
                          backgroundColor: isCorrect
                            ? ST.success
                            : isYours
                              ? ST.danger
                              : T.surfaceAlt,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: isCorrect || isYours ? '#fff' : T.muted,
                          fontFamily: FONTS.monoBold,
                          fontSize: 11,
                        }}
                      >
                        {String.fromCharCode(65 + k)}
                      </Text>
                    </View>
                    <Text style={styles.optText}>{opt}</Text>
                    {label ? (
                      <Text
                        style={[styles.optLabel, { color: isCorrect ? ST.success : ST.danger }]}
                      >
                        {label}
                      </Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ) : (
            <View style={styles.row1}>
              <Icon.check size={13} color={ST.success} />
              <Text style={styles.solvedText}>You solved this — all tests passed.</Text>
            </View>
          )}
          <View
            style={[styles.solBox, { backgroundColor: tone.soft, borderColor: `${tone.solid}33` }]}
          >
            <Text style={[styles.solLabel, { color: tone.ink }]}>SOLUTION</Text>
            <Text style={styles.solText}>{p.solution}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  row1: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  // today
  todayCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderRadius: 16,
    overflow: 'hidden',
  },
  todayStripe: { height: 5 },
  todayHead: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 11 },
  todayIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayCad: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  todayLabel: { fontFamily: FONTS.sansBold, fontSize: 15, color: T.ink },
  todaySub: { fontSize: 12.5, color: T.muted, marginBottom: 13 },
  streakNum: { fontFamily: FONTS.monoBold, fontSize: 11.5, color: ORANGE.ink },
  // stats
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  statCard: {
    width: '31.5%',
    flexGrow: 1,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    padding: 11,
  },
  statValue: { fontFamily: FONTS.monoBold, fontSize: 16, color: T.ink, marginTop: 4 },
  statLabel: {
    fontFamily: FONTS.mono,
    fontSize: 8.5,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.2,
  },
  // card
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 15,
  },
  cardFlush: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    overflow: 'hidden',
  },
  cardEyebrow: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    color: T.muted,
    letterSpacing: 0.5,
  },
  // heatmap
  heatTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  legendText: { fontFamily: FONTS.mono, fontSize: 9.5, color: T.mutedSoft },
  legendSq: { width: 9, height: 9, borderRadius: 2 },
  heatBody: { flexDirection: 'row', gap: 10 },
  heatDayLabels: { justifyContent: 'space-between', paddingTop: 1 },
  heatDayLabel: { fontFamily: FONTS.mono, fontSize: 8.5, color: T.mutedSoft, height: 13 },
  heatSummary: { flex: 1, justifyContent: 'center', paddingLeft: 6 },
  heatBig: { fontFamily: FONTS.monoBold, fontSize: 22, color: T.ink },
  heatBigSub: { fontSize: 13, color: T.mutedSoft },
  heatNote: { fontSize: 11, color: T.muted, lineHeight: 15 },
  // topics
  searchBoxSm: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 34,
    paddingHorizontal: 11,
    borderRadius: 9,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
    marginBottom: 12,
  },
  searchInput: { flex: 1, fontFamily: FONTS.sans, fontSize: 12.5, color: T.ink, padding: 0 },
  topicName: { fontSize: 12, color: T.muted },
  topicAcc: { fontFamily: FONTS.monoBold, fontSize: 11.5 },
  expandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 11,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 9,
    paddingVertical: 9,
  },
  expandText: { fontFamily: FONTS.sansSemibold, fontSize: 12, color: T.muted },
  emptyText: { textAlign: 'center', fontSize: 12.5, color: T.mutedSoft, padding: 8 },
  // leaderboard
  lbHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 13,
    paddingHorizontal: 15,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  lbHeadIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lbHeadTitle: { fontFamily: FONTS.sansBold, fontSize: 13.5, color: T.ink },
  lbHeadSub: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft },
  lbEllipsis: {
    textAlign: 'center',
    fontFamily: FONTS.mono,
    fontSize: 11,
    color: T.mutedSoft,
    paddingVertical: 4,
  },
  lbFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
    paddingVertical: 11,
  },
  lbFooterText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: PRIMARY },
  // past questions
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 38,
    paddingHorizontal: 13,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  segment: {
    flexDirection: 'row',
    gap: 3,
    backgroundColor: T.surfaceAlt,
    padding: 3,
    borderRadius: 9,
    alignSelf: 'flex-start',
  },
  segBtn: { paddingVertical: 6, paddingHorizontal: 14, borderRadius: 7 },
  segBtnOn: { backgroundColor: T.surface },
  segText: { fontFamily: FONTS.sansMedium, fontSize: 12.5, color: T.muted },
  segTextOn: { fontFamily: FONTS.sansSemibold, color: T.ink },
  pastCard: { backgroundColor: T.surface, borderWidth: 1, borderRadius: 13, overflow: 'hidden' },
  pastBtn: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 13 },
  pastStatus: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pastQ: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: T.ink },
  pastMeta: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 3 },
  pastKind: { paddingVertical: 1, paddingHorizontal: 6, borderRadius: 4 },
  pastKindText: {
    fontFamily: FONTS.monoBold,
    fontSize: 8.5,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  pastDate: { fontFamily: FONTS.mono, fontSize: 10, color: T.mutedSoft },
  pastBody: { borderTopWidth: 1, borderTopColor: T.lineSoft, padding: 13, gap: 10 },
  pastBodyQ: { fontSize: 13, color: T.ink, lineHeight: 20, fontFamily: FONTS.sansMedium },
  optRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderRadius: 9,
    borderWidth: 1,
  },
  optLetter: {
    width: 20,
    height: 20,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optText: { flex: 1, fontSize: 12.5, color: T.ink },
  optLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 9,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  solvedText: { fontSize: 12.5, color: T.muted },
  solBox: { borderWidth: 1, borderRadius: 10, padding: 11 },
  solLabel: { fontFamily: FONTS.monoBold, fontSize: 9.5, letterSpacing: 0.4, marginBottom: 4 },
  solText: { fontSize: 12.5, color: T.ink, lineHeight: 19 },
  showMore: {
    marginTop: 9,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  showMoreText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: T.muted },
  // sheet
  sheetOverlay: { flex: 1, backgroundColor: 'rgba(18,16,14,0.5)', justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '82%',
    backgroundColor: T.surface,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    overflow: 'hidden',
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 15,
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  sheetTitle: { fontFamily: FONTS.serif, fontSize: 16, color: T.ink },
  sheetClose: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
