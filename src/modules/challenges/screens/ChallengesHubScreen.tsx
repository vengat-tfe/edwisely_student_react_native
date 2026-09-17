// Challenges hub — 1:1 with the prototype's ChallengesScreen, wired to the API
// (getChallengesHomeData + getPastQuestions + getChallengesLeaderboard). Today's
// two challenges (aptitude/coding), lifetime stats, 4-week heatmap, accuracy-by-
// topic, leaderboard (preview + paginated full board) and searchable past
// questions. Coding solve still uses the existing screen (coding API deferred).
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  LayoutAnimation,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  KeyboardAwareScrollView,
  type KeyboardAwareScrollViewRef,
} from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader, Touchable } from '@core/components';

import {
  Bar,
  ChallengesHubSkeleton,
  LbRow,
  LeaderboardSkeleton,
  PageHeader,
  PrimaryButton,
  SecHead,
} from '../components';
import { useHomeData, useLeaderboard, usePastQuestions } from '../hooks/useChallenges';
import { Icon, type IconProps } from '../Icons';
import { MathText, SolutionWebView, stripMath } from '../MathText';
import { FONTS, gradeColor, ORANGE, PRIMARY, ST, T, TEAL, type Tone } from '../theme';
import type { ChallengeKind, LeaderRowVM, PastQuestionVM } from '../types';
import type { ComponentType } from 'react';

// Smooth expand/collapse for the past-question cards — animates the height change BOTH ways so a
// close is as smooth as an open (the body is conditionally mounted; without this it snaps shut).
// Mirrors PlannerScreen's helper; the Android guard is a no-op on the New Arch but kept for safety.
if (Platform.OS === 'android') {
  UIManager.setLayoutAnimationEnabledExperimental?.(true);
}
const animateNext = (): void =>
  LayoutAnimation.configureNext(
    LayoutAnimation.create(
      180,
      LayoutAnimation.Types.easeInEaseOut,
      LayoutAnimation.Properties.opacity,
    ),
  );

const TOPIC_CAP = 5;
const HEAT_WEEKS = 4;

type PastFilter = 'all' | ChallengeKind;

export const ChallengesHubScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  const { data: home, isLoading, isError, refetch } = useHomeData();

  const [openReview, setOpenReview] = useState<string | null>(null);
  // Scroll-into-view for an opened past question (its content is auto-height KaTeX WebViews
  // that grow after load; without this the question ends up scrolled above the fold). The
  // open card measures itself against contentRef and scrolls its top to the viewport top.
  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null);
  const contentRef = useRef<View>(null);
  const [pastFilter, setPastFilter] = useState<PastFilter>('all');
  const [pastQuery, setPastQuery] = useState('');
  const [pastSearch, setPastSearch] = useState(''); // debounced
  const [fullBoard, setFullBoard] = useState(false);
  const [topicQuery, setTopicQuery] = useState('');
  const [topicsExpanded, setTopicsExpanded] = useState(false);

  // Debounce the past-questions search → server query.
  useEffect(() => {
    const t = setTimeout(() => setPastSearch(pastQuery.trim()), 400);
    return () => clearTimeout(t);
  }, [pastQuery]);

  const past = usePastQuestions(pastFilter, pastSearch);
  const board = useLeaderboard(fullBoard);

  const pastItems = useMemo(() => (past.data?.pages ?? []).flatMap((p) => p.items), [past.data]);
  const boardItems = useMemo(() => (board.data?.pages ?? []).flatMap((p) => p.items), [board.data]);

  const tq = topicQuery.trim().toLowerCase();
  const topicsSorted = useMemo(() => {
    const topics = home?.topics ?? [];
    return [...topics]
      .filter((t) => !tq || t.name.toLowerCase().includes(tq))
      .sort((a, b) => a.acc - b.acc);
  }, [home?.topics, tq]);
  const topicsShown = topicsExpanded ? topicsSorted : topicsSorted.slice(0, TOPIC_CAP);

  if (isLoading || !home) {
    return (
      <View style={styles.screen}>
        <View style={{ paddingTop: insets.top }}>
          <PageHeader
            title="Challenges"
            subtitle="Daily aptitude & weekly coding — streaks, stats and the leaderboard"
            onBack={() => navigation.goBack()}
          />
        </View>
        {isError ? (
          <View style={styles.center}>
            <Text style={styles.errText}>Couldn&apos;t load your challenges.</Text>
            <Touchable
              accessibilityLabel="Retry"
              onPress={() => void refetch()}
              style={styles.retry}
            >
              <Text style={styles.retryText}>Retry</Text>
            </Touchable>
          </View>
        ) : (
          <ScrollView showsVerticalScrollIndicator={false}>
            <ChallengesHubSkeleton />
          </ScrollView>
        )}
      </View>
    );
  }

  const S = home.stats;
  type Today = {
    kind: ChallengeKind;
    label: string;
    sub: string;
    xp: number;
    tone: Tone;
    streak: number;
    cad: string;
    icon: ComponentType<IconProps>;
    action: string;
  };
  // Each card only renders if its source object exists (qod/coding can be null).
  const today: Today[] = [];
  if (home.qod) {
    today.push({
      kind: 'aptitude',
      label: 'Question of the day',
      sub: home.qod.topic,
      xp: home.qod.xp,
      tone: ORANGE,
      streak: home.qod.streak,
      cad: 'Daily',
      icon: Icon.target,
      action: home.qod.isAnswered ? 'View submission' : 'Solve now',
    });
  }
  if (home.coding) {
    today.push({
      kind: 'coding',
      label: "This week's problem",
      sub: home.coding.topic,
      xp: home.coding.xp,
      tone: TEAL,
      streak: home.coding.streak,
      cad: 'Weekly',
      icon: Icon.code,
      action: 'Solve now',
    });
  }

  const stats = [
    { v: String(S.aptStreak), l: 'apt streak', i: Icon.flame, c: ORANGE.solid },
    { v: String(S.solvedTotal), l: 'total solved', i: Icon.check, c: TEAL.solid },
    { v: `${S.accuracy}%`, l: 'accuracy', i: Icon.target, c: TEAL.solid },
    { v: String(S.xpFromDaily), l: 'XP from daily', i: Icon.zap, c: ORANGE.solid },
    { v: `#${S.rank}`, l: 'class rank', i: Icon.trophy, c: TEAL.solid },
    { v: String(S.bestStreak), l: 'best streak', i: Icon.trend, c: ORANGE.solid },
  ];

  const top8 = home.leaderPreview.slice(0, 8);
  const meInTop8 = top8.some((r: LeaderRowVM) => r.self);
  // Self row: either present in the preview (rank ≤ 10) or synthesized from
  // your_rank when the student is outside the top-N (xp/streak are placeholders).
  const meRow: LeaderRowVM | null =
    home.leaderPreview.find((r: LeaderRowVM) => r.self) ?? home.leaderSelfRow;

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

      <KeyboardAwareScrollView
        ref={scrollRef}
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30 }}
        keyboardShouldPersistTaps="handled"
        bottomOffset={24}
        // Don't scroll the content back down when the keyboard hides (e.g. opening a past
        // question dismisses the search keypad) — that pushed the open content out of view.
        // Reveal-on-focus (scroll when the keyboard OPENS) still works.
        disableScrollOnKeyboardHide
      >
        {/* contentRef wraps all scroll content — an opened past card measures against it to
            scroll its top into view. gap:16 (moved off contentContainerStyle) spaces sections. */}
        <View ref={contentRef} style={{ gap: 16 }}>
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
                      label={q.action}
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
                {home.heatDayLabels.map((d: string, i: number) => (
                  // Label EVERY row — the API now sends a day_label per day (e.g. "Fr"), one per
                  // grid row (7 rows). Each slot is fixed-height so it stays aligned 1:1 with the grid.
                  // eslint-disable-next-line react/no-array-index-key -- fixed 7 rows; labels can repeat (S/S, T/T)
                  <Text key={i} style={styles.heatDayLabel}>
                    {d}
                  </Text>
                ))}
              </View>
              <View style={{ gap: 4 }}>
                {Array.from({ length: 7 }).map((_, day) => (
                  <View key={day} style={{ flexDirection: 'row', gap: 4 }}>
                    {Array.from({ length: HEAT_WEEKS }).map((__, w) => {
                      const v = home.heatmap[w * 7 + day] ?? 0;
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
                  {home.heatActiveDays}
                  <Text style={styles.heatBigSub}>/{home.heatmap.length}</Text>
                </Text>
                <Text style={styles.heatNote}>active days · best run {home.heatBestRun}</Text>
              </View>
            </View>
          </View>

          {/* ACCURACY BY TOPIC */}
          <View style={styles.card}>
            <View style={styles.heatTop}>
              <Text style={styles.cardEyebrow}>ACCURACY BY TOPIC</Text>
              <Text style={styles.legendText}>
                weakest first · {(home.topics ?? []).length} topics
              </Text>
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
                <Text style={styles.emptyText}>
                  {tq ? `No topics match "${topicQuery}".` : 'No topic data yet.'}
                </Text>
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
                <Text style={styles.lbHeadSub}>your section · {home.totalStudents} ranked</Text>
              </View>
            </View>
            {top8.map((r: LeaderRowVM, i: number) => (
              <LbRow key={i} r={r} last={i === top8.length - 1 && (meInTop8 || !meRow)} />
            ))}
            {!meInTop8 && meRow ? (
              <>
                <Text style={styles.lbEllipsis}>···</Text>
                <LbRow r={meRow} last />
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
            <SecHead label="Past questions" eyebrow="your history · search any" />
            <View style={{ gap: 9, marginBottom: 11 }}>
              <View style={styles.searchBox}>
                <Icon.search size={15} color={T.muted} />
                <TextInput
                  value={pastQuery}
                  onChangeText={setPastQuery}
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
                      onPress={() => setPastFilter(f.k)}
                      style={[styles.segBtn, on ? styles.segBtnOn : null]}
                    >
                      <Text style={[styles.segText, on ? styles.segTextOn : null]}>{f.label}</Text>
                    </Touchable>
                  );
                })}
              </View>
            </View>
            <View style={{ gap: 9 }}>
              {past.isLoading ? (
                <View style={{ paddingVertical: 24 }}>
                  <Loader />
                </View>
              ) : (
                pastItems.map((p) => (
                  <PastRow
                    key={p.id}
                    p={p}
                    open={openReview === p.id}
                    onToggle={() => {
                      // Close the keypad (the past-search input may be focused) so the picker
                      // isn't covered and the KeyboardAwareScrollView doesn't fight the scroll.
                      Keyboard.dismiss();
                      // Animate the height change so the card collapses smoothly (not an abrupt
                      // unmount) — and opens consistently.
                      animateNext();
                      setOpenReview(openReview === p.id ? null : p.id);
                    }}
                    scrollRef={scrollRef}
                    contentRef={contentRef}
                  />
                ))
              )}
              {!past.isLoading && pastItems.length === 0 ? (
                <Text style={[styles.emptyText, { padding: 24 }]}>
                  {pastSearch ? `No questions match "${pastSearch}".` : 'No past questions yet.'}
                </Text>
              ) : null}
            </View>
            {past.hasNextPage ? (
              <Touchable
                accessibilityLabel="Show more"
                onPress={() => void past.fetchNextPage()}
                style={styles.showMore}
              >
                <Text style={styles.showMoreText}>
                  {past.isFetchingNextPage ? 'Loading…' : 'Show more'}
                </Text>
              </Touchable>
            ) : null}
          </View>
        </View>
      </KeyboardAwareScrollView>

      {/* FULL LEADERBOARD SHEET — an absolute-fill overlay, NOT a native <Modal>. A root
          <Modal> renders/locks up inconsistently over react-native-screens on the New
          Architecture (the "tap → app frozen until restart" bug). */}
      {fullBoard ? (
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
                <Text style={styles.sheetTitle}>Leaderboard</Text>
                <Text style={styles.lbHeadSub}>
                  Your section · {home.totalStudents} ranked · you #{home.yourRank}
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
            {board.isLoading ? (
              <LeaderboardSkeleton />
            ) : (
              <ScrollView
                onScroll={({ nativeEvent }) => {
                  const { layoutMeasurement, contentOffset, contentSize } = nativeEvent;
                  const nearEnd =
                    layoutMeasurement.height + contentOffset.y >= contentSize.height - 240;
                  if (nearEnd && board.hasNextPage && !board.isFetchingNextPage) {
                    void board.fetchNextPage();
                  }
                }}
                scrollEventThrottle={16}
              >
                {boardItems.map((r: LeaderRowVM, i: number) => (
                  <LbRow key={i} r={r} last={i === boardItems.length - 1} />
                ))}
                {board.isFetchingNextPage ? (
                  <View style={{ paddingVertical: 16 }}>
                    <Loader />
                  </View>
                ) : null}
              </ScrollView>
            )}
          </View>
        </View>
      ) : null}
    </View>
  );
};

const PastRow = ({
  p,
  open,
  onToggle,
  scrollRef,
  contentRef,
}: {
  p: PastQuestionVM;
  open: boolean;
  onToggle: () => void;
  scrollRef: React.RefObject<KeyboardAwareScrollViewRef | null>;
  contentRef: React.RefObject<View | null>;
}): JSX.Element => {
  const got = p.solved ? true : p.isCorrect;
  const tone = p.kind === 'coding' ? TEAL : ORANGE;
  const rowRef = useRef<View>(null);

  // When this card opens, scroll its TOP (the question) to the top of the viewport so the
  // question + start of the options are visible. The top offset is stable as the card's
  // KaTeX WebViews grow downward, so a short delay for the initial layout is enough.
  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => {
      const node = rowRef.current;
      const content = contentRef.current;
      if (!node || !content) return;
      node.measureLayout(
        content,
        (_x, y) => scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: true }),
        () => undefined,
      );
    }, 120);
    return () => clearTimeout(t);
  }, [open, contentRef, scrollRef]);

  return (
    <View
      ref={rowRef}
      style={[styles.pastCard, { borderColor: open ? `${tone.solid}55` : T.line }]}
    >
      <Touchable
        accessibilityLabel={stripMath(p.question.value)}
        onPress={onToggle}
        style={styles.pastBtn}
      >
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
            {stripMath(p.question.value)}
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
        <View style={styles.pastChevron}>
          <Icon.chevronDown size={16} color={T.muted} />
        </View>
      </Touchable>
      {open ? (
        <View style={styles.pastBody}>
          <MathText value={p.question.value} image={p.question.image} fontSize={13} />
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
                    <View style={{ flex: 1 }}>
                      <MathText value={opt.value} image={opt.image} fontSize={12.5} />
                    </View>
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
            {p.solutionUrl ? (
              <SolutionWebView url={p.solutionUrl} />
            ) : p.solutionText ? (
              <Text style={styles.solText}>{p.solutionText}</Text>
            ) : (
              <Text style={styles.solText}>No solution available.</Text>
            )}
          </View>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  errText: { fontFamily: FONTS.sansMedium, fontSize: 14, color: T.muted, textAlign: 'center' },
  retry: {
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 20,
  },
  retryText: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: ORANGE.solid },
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
  todaySub: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted, marginBottom: 13 },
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
  // gap:4 matches the grid rows so each label sits on its own row (one per weekday).
  heatDayLabels: { gap: 4, paddingTop: 1 },
  heatDayLabel: {
    fontFamily: FONTS.mono,
    fontSize: 8.5,
    color: T.mutedSoft,
    height: 14,
    lineHeight: 14,
    textAlign: 'center',
  },
  heatSummary: { flex: 1, justifyContent: 'center', paddingLeft: 6 },
  heatBig: { fontFamily: FONTS.monoBold, fontSize: 22, color: T.ink },
  heatBigSub: { fontFamily: FONTS.mono, fontSize: 13, color: T.mutedSoft },
  heatNote: { fontFamily: FONTS.sans, fontSize: 11, color: T.muted, lineHeight: 15 },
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
  topicName: { fontFamily: FONTS.sans, fontSize: 12, color: T.muted },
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
  emptyText: {
    fontFamily: FONTS.sans,
    textAlign: 'center',
    fontSize: 12.5,
    color: T.mutedSoft,
    padding: 8,
  },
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
  pastMeta: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginTop: 3 },
  // fixed slot so the chevron never overlaps the title/meta (the SVG alone can
  // report 0 width to flexbox, letting the flex:1 text column draw under it)
  pastChevron: { width: 18, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  pastKind: { paddingVertical: 1, paddingHorizontal: 6, borderRadius: 4 },
  pastKindText: {
    fontFamily: FONTS.monoBold,
    fontSize: 8.5,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  pastDate: { flex: 1, fontFamily: FONTS.mono, fontSize: 10, color: T.mutedSoft },
  pastBody: { borderTopWidth: 1, borderTopColor: T.lineSoft, padding: 13, gap: 10 },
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
  optLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 9,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  solvedText: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted },
  solBox: { borderWidth: 1, borderRadius: 10, padding: 11 },
  solLabel: { fontFamily: FONTS.monoBold, fontSize: 9.5, letterSpacing: 0.4, marginBottom: 4 },
  solText: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.ink, lineHeight: 19 },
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
  sheetOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(18,16,14,0.5)',
    justifyContent: 'flex-end',
  },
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
