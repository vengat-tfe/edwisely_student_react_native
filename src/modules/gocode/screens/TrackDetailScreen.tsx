// Track detail — the questions inside one level (getGoCodeCategoryQuestions),
// with search, sort (bottom sheet), and status pills.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  FlatList,
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ListRenderItemInfo,
} from 'react-native';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState, Touchable } from '@core/components';
import { useAppDispatch, useAppSelector } from '@store/hooks';

import { BottomSheet } from '../BottomSheet';
import { TrackDetailSkeleton } from '../skeletons';
import {
  Bar,
  Chip,
  Diff,
  FilterPill,
  GradientBg,
  SearchBox,
  SecHead,
  cardStyle,
} from '../components';
import { Icon } from '../Icons';
import { langMeta } from '../constants';
import { useCategoryQuestions } from '../hooks/useGoCode';
import { resetTrackFilters, selectGoCodeState, setTrackSort, type TrackSort } from '../store/slice';
import { FONTS, ST, T, TONE, TONE2 } from '../theme';
import type { GoCodeQuestionSummary, GoCodeStackParamList } from '../types';

type Nav = NativeStackNavigationProp<GoCodeStackParamList>;
type Rt = RouteProp<GoCodeStackParamList, 'TrackDetail'>;

const SORTS: { id: TrackSort; label: string; sub: string }[] = [
  { id: 'default', label: 'Default order', sub: 'Track sequence' },
  { id: 'accHigh', label: 'Acceptance: High → Low', sub: 'Highest first' },
  { id: 'accLow', label: 'Acceptance: Low → High', sub: 'Lowest first' },
];
// Per-problem progress state driven by the API `status` flag:
//   status  >  0  → solved
//   status === 0  → in progress
//   status  <  0  → to do
const isSolved = (q: GoCodeQuestionSummary): boolean => q.status > 0;
const isInProgress = (q: GoCodeQuestionSummary): boolean => q.status === 0;
const isTodo = (q: GoCodeQuestionSummary): boolean => q.status < 0;

// GC_040 — how many rows to lay out on the first pass. A track can hold 584 problems; the list
// used to render EVERY one of them into a plain ScrollView, so a filter tap re-rendered ~600
// rows synchronously and the chip took about a second to respond. Virtualized now, so only what
// is on screen (plus a small buffer) is built.
const FIRST_BATCH = 12;

// In-progress indicator — a solid amber dot with a slow pulsing ring behind it
// so the "In progress" state reads as live.
const ProgressDot = (): JSX.Element => {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 1400,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 2.2] });
  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] });
  return (
    <View style={styles.qProgress}>
      <Animated.View style={[styles.qProgressPulse, { opacity, transform: [{ scale }] }]} />
      <View style={styles.qProgressDot} />
    </View>
  );
};

/**
 * One problem row. GC_040 — `memo`ized and lifted out of the screen so a re-render of the
 * screen (a keystroke in Search, a sort change, the focus refetch) doesn't rebuild every row.
 * `onPress` takes the item so the callback can stay identity-stable across renders — an inline
 * `() => open(item)` would defeat the memo.
 *
 * The rows used to sit inside one bordered `cardStyle` View. A virtualized list can't wrap its
 * items, so the card is drawn BY the rows: side borders on every row, and the top/bottom border
 * plus corner radius on the first/last. Same 14px radius and `T.line` border as `cardStyle`.
 */
const QuestionRow = memo(function QuestionRow({
  item,
  first,
  last,
  onPress,
}: {
  item: GoCodeQuestionSummary;
  first: boolean;
  last: boolean;
  onPress: (item: GoCodeQuestionSummary) => void;
}) {
  const locked = item.is_locked === 1;
  const solved = isSolved(item);
  const current = isInProgress(item);
  return (
    <Touchable
      accessibilityLabel={item.title}
      disabled={locked}
      onPress={() => onPress(item)}
      style={[
        styles.qRow,
        styles.qCardSides,
        first ? styles.qCardTop : null,
        last ? styles.qCardBottom : null,
        !last ? styles.qDivider : null,
        current ? styles.qCurrent : null,
        { opacity: locked ? 0.55 : 1 },
      ]}
    >
      <Text style={styles.qIndex}>{String(item.order_index).padStart(2, '0')}</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.qTitleRow}>
          <Text style={styles.qTitle}>{item.title}</Text>
          {current ? (
            <Chip bg={TONE.soft} color={TONE.ink} mono>
              Up next
            </Chip>
          ) : null}
        </View>
        <View style={styles.qMetaRow}>
          <Diff d={item.difficulty} />
          <Text style={styles.qAcc}>{Math.round(item.acceptance_rate)}% ACC</Text>
          {locked ? (
            <Chip bg={T.surfaceAlt} color={T.muted} mono>
              Locked
            </Chip>
          ) : null}
        </View>
        {item.topics.length ? (
          <View style={styles.qTags}>
            {item.topics.slice(0, 3).map((t) => (
              <Text key={t} style={styles.qTag}>
                {t}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
      {solved ? (
        <View style={styles.qSolved}>
          <Icon.check size={13} color={ST.success} strokeWidth={2.4} />
        </View>
      ) : current ? (
        <ProgressDot />
      ) : (
        <View style={styles.qTodo} />
      )}
    </Touchable>
  );
});

export const TrackDetailScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Rt>();
  const dispatch = useAppDispatch();
  const { trackSort } = useAppSelector(selectGoCodeState);
  const { data, isLoading, refetch } = useCategoryQuestions(params.categoryLevelId);
  const [q, setQ] = useState('');
  const [pill, setPill] = useState<'all' | 'todo' | 'current' | 'solved'>('all');
  const [sheet, setSheet] = useState<'sort' | null>(null);
  const [heroSize, setHeroSize] = useState({ w: 0, h: 0 });
  // BUG_005 — track the on-screen keyboard height so the problems list can pad its bottom by it.
  // While searching, the keyboard covered the lower results and (nothing being scrollable past
  // them) they couldn't be brought into view. Android (edge-to-edge, SDK 53) doesn't resize for
  // the keyboard, so this is manual on BOTH platforms — same approach as the editor.
  const [kb, setKb] = useState(0);
  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvt, (e) => setKb(e.endCoordinates?.height ?? 0));
    const hide = Keyboard.addListener(hideEvt, () => setKb(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // GC_012 — re-fetch getGoCodeCategoryQuestions on every focus so a question the student
  // just started shows under "In progress" (and solved/progress counts update) without a
  // manual refresh. GC_028 — leaving clears the search text and resets the status pill +
  // sort so a revisit always opens in the default state.
  useFocusEffect(
    useCallback(() => {
      void refetch();
      return () => {
        setQ('');
        setPill('all');
        dispatch(resetTrackFilters());
      };
    }, [dispatch, refetch]),
  );

  const norm = q.trim().toLowerCase();
  // GC_040 — `data?.questions ?? []` built a NEW empty array on every render, which would
  // invalidate every memo below and undo the point of them. The query's own array is already
  // stable, so only the fallback needs holding.
  const questions = data?.questions;
  const all = useMemo(() => questions ?? [], [questions]);
  const activeSort = trackSort;
  // GC_011 — "Up next" marks EVERY in-progress problem (status === 0), not just the first
  // one, so multiple in-progress questions all show the badge + highlight.
  // GC_040 — memoized: this ran on EVERY render (including each keystroke in Search and the
  // per-second-ish focus refetch), filtering and re-sorting all 584 problems each time.
  const filtered = useMemo(() => {
    const list = all.filter((item) => {
      if (pill === 'todo' && !isTodo(item)) return false;
      if (pill === 'current' && !isInProgress(item)) return false;
      if (pill === 'solved' && !isSolved(item)) return false;
      if (
        norm &&
        !item.title.toLowerCase().includes(norm) &&
        !item.topics.some((t) => t.toLowerCase().includes(norm))
      )
        return false;
      return true;
    });
    if (activeSort === 'accHigh')
      return [...list].sort((a, b) => b.acceptance_rate - a.acceptance_rate);
    if (activeSort === 'accLow')
      return [...list].sort((a, b) => a.acceptance_rate - b.acceptance_rate);
    return list;
  }, [all, pill, norm, activeSort]);

  const total = data?.total_questions ?? all.length;
  // GC_040 — one pass for all four pill counts instead of four full scans per render.
  const counts = useMemo(() => {
    const c = { all: all.length, todo: 0, current: 0, solved: 0 };
    for (const x of all) {
      if (isSolved(x)) c.solved += 1;
      else if (isInProgress(x)) c.current += 1;
      else c.todo += 1;
    }
    return c;
  }, [all]);
  const diffCounts = useMemo(() => {
    const c = { Easy: 0, Medium: 0, Hard: 0 };
    for (const x of all) if (x.difficulty in c) c[x.difficulty] += 1;
    return c;
  }, [all]);
  const solvedCount = data?.solved_questions ?? counts.solved;
  const pct = total ? (solvedCount / total) * 100 : 0;
  const headerName = data?.category_name ?? params.categoryName ?? 'Track';
  const headerLevel = data?.level_name ?? params.levelName ?? '';
  const headerMeta = langMeta(headerName);

  // GC_040 — identity-stable so the memoized rows don't re-render when the screen does.
  const openQuestion = useCallback(
    (item: GoCodeQuestionSummary): void => {
      if (item.is_locked === 1) return;
      navigation.navigate('ProblemDetail', {
        categoryLevelId: params.categoryLevelId,
        questionId: item.question_id,
        categoryName: headerName,
        levelName: headerLevel || undefined,
        lockLanguage: params.lockLanguage,
      });
    },
    [navigation, params.categoryLevelId, params.lockLanguage, headerName, headerLevel],
  );

  const keyExtractor = useCallback((item: GoCodeQuestionSummary) => String(item.question_id), []);
  const lastIndex = filtered.length - 1;
  const renderRow = useCallback(
    ({ item, index }: ListRenderItemInfo<GoCodeQuestionSummary>) => (
      <QuestionRow
        item={item}
        first={index === 0}
        last={index === lastIndex}
        onPress={openQuestion}
      />
    ),
    [lastIndex, openQuestion],
  );

  const hero = (
    <View
      style={[styles.hero, { paddingTop: insets.top + 12 }]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setHeroSize((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
      }}
    >
      <GradientBg width={heroSize.w} height={heroSize.h} stops={[TONE2.solid, TONE2.ink]} />
      <View style={styles.heroRow}>
        <Touchable
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
          style={styles.heroBack}
        >
          <Icon.chevronLeft size={17} color="#fff" />
        </Touchable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.heroEyebrow}>GOCODE · TRACKS</Text>
          <Text style={styles.heroTitle} numberOfLines={1}>
            {headerName}
            {headerLevel ? ` · ${headerLevel}` : ''}
          </Text>
        </View>
      </View>
    </View>
  );

  if (isLoading) {
    // Initial fetch — keep the hero and show a screen-shaped skeleton.
    return (
      <View style={styles.fill}>
        {hero}
        <TrackDetailSkeleton />
      </View>
    );
  }

  return (
    <View style={styles.fill}>
      {hero}

      {/* GC_040 — a VIRTUALIZED list. Everything above the problems is the list HEADER, so the
          screen still scrolls as one piece. Previously all 584 rows were mapped into a plain
          ScrollView, so the first paint and every filter tap built the lot — which is what made
          a pill take about a second to respond. `gap` moves off the content container onto the
          header's own wrapper: on a FlatList it would also space the ROWS apart and break the
          flush card. */}
      <FlatList
        data={filtered}
        keyExtractor={keyExtractor}
        renderItem={renderRow}
        initialNumToRender={FIRST_BATCH}
        maxToRenderPerBatch={FIRST_BATCH}
        windowSize={11}
        // BUG_005 — add the keyboard height so results below it scroll into view while searching.
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 28 + kb }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <EmptyState title="No problems match." body="Try changing the filters or search." />
        }
        ListHeaderComponent={
          <View style={{ gap: 14 }}>
            <View style={cardStyle}>
              {/* Language/track identity row (#4) — the prototype's card header. */}
              <View style={styles.trackHeadRow}>
                <View style={styles.trackEmojiBox}>
                  <Text style={styles.trackEmoji}>{headerMeta.emoji}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.trackName} numberOfLines={1}>
                    {headerName}
                    {headerLevel ? ` · ${headerLevel}` : ''}
                  </Text>
                  <Text style={styles.trackMeta}>{total} PROBLEMS</Text>
                </View>
              </View>
              <View style={[styles.progressRow, { marginTop: 14 }]}>
                <Text style={styles.progressLeft}>
                  {solvedCount} / {total} · {Math.round(pct)}%
                </Text>
              </View>
              <Bar
                value={pct}
                color={pct >= 80 ? ST.success : TONE2.solid}
                height={6}
                style={{ marginTop: 8 }}
              />
              {diffCounts.Easy + diffCounts.Medium + diffCounts.Hard > 0 ? (
                <View style={styles.diffChips}>
                  {diffCounts.Easy > 0 ? (
                    <Chip bg={ST.successSoft} color={ST.success} mono>
                      {diffCounts.Easy} Easy
                    </Chip>
                  ) : null}
                  {diffCounts.Medium > 0 ? (
                    <Chip bg={ST.warningSoft} color={ST.warning} mono>
                      {diffCounts.Medium} Medium
                    </Chip>
                  ) : null}
                  {diffCounts.Hard > 0 ? (
                    <Chip bg={ST.dangerSoft} color={ST.danger} mono>
                      {diffCounts.Hard} Hard
                    </Chip>
                  ) : null}
                </View>
              ) : null}
            </View>

            {/* BUG_002-follow-up — Search + Sort share one row: Search flexes to fill, the
                Sort button keeps its compact size on the right. */}
            <View style={styles.searchSortRow}>
              <View style={{ flex: 1 }}>
                <SearchBox value={q} onChange={setQ} placeholder="Search problems…" />
              </View>
              <Touchable
                accessibilityLabel="Sort"
                onPress={() => setSheet('sort')}
                style={[styles.tool, activeSort !== 'default' ? styles.toolOn : null]}
              >
                <Text
                  style={[
                    styles.toolText,
                    { color: activeSort !== 'default' ? TONE.ink : T.muted },
                  ]}
                  numberOfLines={1}
                >
                  {activeSort === 'default'
                    ? 'Sort'
                    : SORTS.find((s) => s.id === activeSort)?.label}
                </Text>
                <Icon.chevronDown
                  size={13}
                  color={activeSort !== 'default' ? TONE.solid : T.mutedSoft}
                />
              </Touchable>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 7 }}
            >
              {(
                [
                  ['all', `All · ${counts.all}`],
                  ['todo', `To do · ${counts.todo}`],
                  ['current', `In progress · ${counts.current}`],
                  ['solved', `Solved · ${counts.solved}`],
                ] as const
              ).map(([id, label]) => (
                <FilterPill key={id} label={label} on={pill === id} onPress={() => setPill(id)} />
              ))}
            </ScrollView>

            {/* Applied sort as a removable chip (#25). */}
            {activeSort !== 'default' ? (
              <View style={styles.appliedRow}>
                <Touchable
                  accessibilityLabel="Clear sort"
                  onPress={() => dispatch(setTrackSort('default'))}
                  style={styles.appliedChip}
                >
                  <Icon.list size={11} color={TONE.ink} />
                  <Text style={styles.appliedChipText}>
                    {SORTS.find((sortItem) => sortItem.id === activeSort)?.label.toUpperCase()}
                  </Text>
                  <Icon.x size={10} color={TONE.ink} />
                </Touchable>
              </View>
            ) : null}

            {/* Last header child: no trailing gap, so the first row sits flush under it —
                exactly as when SecHead and the card shared one View. */}
            <SecHead label={`Problems · ${filtered.length}`} />
          </View>
        }
      />

      <BottomSheet
        visible={sheet === 'sort'}
        title="Sort by"
        onClose={() => setSheet(null)}
        maxHeightPct={70}
        bottomInset={insets.bottom}
      >
        <ScrollView
          style={{ flexShrink: 1 }}
          contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 22, gap: 8 }}
          showsVerticalScrollIndicator={false}
        >
          {SORTS.map((s) => {
            const on = activeSort === s.id;
            return (
              <Touchable
                key={s.id}
                accessibilityLabel={s.label}
                onPress={() => {
                  dispatch(setTrackSort(s.id));
                  setSheet(null);
                }}
                style={[
                  styles.optRow,
                  {
                    borderColor: on ? TONE.solid : T.line,
                    backgroundColor: on ? TONE.soft : T.surface,
                  },
                ]}
              >
                <View
                  style={[
                    styles.radio,
                    {
                      borderColor: on ? TONE.solid : T.mutedSoft,
                      backgroundColor: on ? TONE.solid : 'transparent',
                    },
                  ]}
                >
                  {on ? <View style={styles.radioDot} /> : null}
                </View>
                <View>
                  <Text style={styles.optLabel}>{s.label}</Text>
                  <Text style={styles.optSub}>{s.sub.toUpperCase()}</Text>
                </View>
              </Touchable>
            );
          })}
        </ScrollView>
      </BottomSheet>
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },
  hero: { paddingHorizontal: 16, paddingBottom: 16, overflow: 'hidden' },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heroBack: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroEyebrow: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: 'rgba(255,255,255,0.9)',
    letterSpacing: 0.5,
  },
  heroTitle: { fontFamily: FONTS.serif, fontSize: 18, color: '#fff' },
  diffChips: { flexDirection: 'row', gap: 6, marginTop: 12, flexWrap: 'wrap' },
  trackHeadRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  trackEmojiBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: TONE2.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackEmoji: { fontSize: 22 },
  trackName: { fontFamily: FONTS.serif, fontSize: 18, color: T.ink },
  trackMeta: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 3 },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between' },
  progressLeft: { fontSize: 11, fontFamily: FONTS.monoBold, color: T.muted },
  appliedRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: -6 },
  appliedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: TONE.soft,
  },
  appliedChipText: {
    fontFamily: FONTS.mono,
    fontSize: 10.5,
    color: TONE.ink,
    letterSpacing: 0.4,
  },
  // BUG_004 — Sort is a compact button (hugs its content), now sharing a row with Search.
  searchSortRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  tool: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 42,
    paddingHorizontal: 13,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  toolOn: { borderColor: TONE.solid, backgroundColor: TONE.soft },
  toolText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, flexShrink: 1 },
  qRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  qDivider: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  // GC_040 — the bordered card that used to WRAP the rows, drawn by the rows themselves (a
  // virtualized list can't wrap its items). Values transcribed from `cardStyle`: 1px T.line
  // border, 14px radius, T.surface fill.
  qCardSides: {
    backgroundColor: T.surface,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: T.line,
  },
  qCardTop: { borderTopWidth: 1, borderTopLeftRadius: 14, borderTopRightRadius: 14 },
  qCardBottom: { borderBottomWidth: 1, borderBottomLeftRadius: 14, borderBottomRightRadius: 14 },
  qCurrent: { backgroundColor: `${TONE.solid}0A` },
  qIndex: {
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    color: T.mutedSoft,
    minWidth: 20,
    paddingTop: 2,
  },
  qTitleRow: { flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  qTitle: { fontFamily: FONTS.serif, fontSize: 15, color: T.ink },
  qMetaRow: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 6, flexWrap: 'wrap' },
  qAcc: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  qTags: { flexDirection: 'row', gap: 6, marginTop: 7, flexWrap: 'wrap' },
  qTag: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: T.muted,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
  },
  qSolved: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: ST.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qProgress: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: ST.warningSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qProgressDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: ST.warning },
  qProgressPulse: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: ST.warning,
  },
  qTodo: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: T.line,
    marginTop: 1,
  },
  optRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 13,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#fff' },
  optLabel: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  optSub: { fontSize: 9.5, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 2 },
});
