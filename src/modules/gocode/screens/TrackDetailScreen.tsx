// Track detail — the questions inside one level (getGoCodeCategoryQuestions),
// with search, sort + difficulty filter (bottom sheets), and status pills.
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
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
  PrimaryButton,
  SearchBox,
  SecHead,
  cardStyle,
} from '../components';
import { Icon } from '../Icons';
import { langMeta } from '../constants';
import { useCategoryQuestions } from '../hooks/useGoCode';
import {
  resetTrackFilters,
  selectGoCodeState,
  setTrackSort,
  toggleTrackDiff,
  type TrackSort,
} from '../store/slice';
import { FONTS, ST, T, TONE, TONE2 } from '../theme';
import type { Difficulty, GoCodeQuestionSummary, GoCodeStackParamList } from '../types';

type Nav = NativeStackNavigationProp<GoCodeStackParamList>;
type Rt = RouteProp<GoCodeStackParamList, 'TrackDetail'>;

const DIFF_RANK: Record<string, number> = { Easy: 0, Medium: 1, Hard: 2 };
const SORTS: { id: TrackSort; label: string; sub: string }[] = [
  { id: 'default', label: 'Default order', sub: 'Track sequence' },
  { id: 'easy', label: 'Easy → Hard', sub: 'Difficulty ascending' },
  { id: 'hard', label: 'Hard → Easy', sub: 'Difficulty descending' },
  { id: 'acc', label: 'Acceptance rate', sub: 'Highest first' },
];
// Per-problem progress state (mirrors the home track pills):
//   solved      = completed (status flag) OR full score
//   in progress = attempted with partial score, not yet completed
//   to do       = not started
const isSolved = (q: GoCodeQuestionSummary): boolean => q.status > 0 || q.score >= 100;
const isInProgress = (q: GoCodeQuestionSummary): boolean => !isSolved(q) && q.score > 0;
const isTodo = (q: GoCodeQuestionSummary): boolean => !isSolved(q) && !isInProgress(q);

export const TrackDetailScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Rt>();
  const dispatch = useAppDispatch();
  const { trackSort, trackDiffFilter } = useAppSelector(selectGoCodeState);
  const { data, isLoading } = useCategoryQuestions(params.categoryLevelId);
  const [q, setQ] = useState('');
  const [pill, setPill] = useState<'all' | 'todo' | 'current' | 'solved'>('all');
  const [sheet, setSheet] = useState<'sort' | 'filter' | null>(null);
  const [heroSize, setHeroSize] = useState({ w: 0, h: 0 });

  const norm = q.trim().toLowerCase();
  const all = data?.questions ?? [];
  // #2 — when every problem is the same difficulty (e.g. a By-difficulty track),
  // the difficulty Filter and the Easy→Hard / Hard→Easy sorts do nothing. Hide
  // them, and neutralise any value persisted from another track so it can't
  // silently empty this list or show a dead "applied" chip.
  const singleDiff = new Set(all.map((x) => x.difficulty)).size <= 1;
  const activeDiffFilter = singleDiff ? [] : trackDiffFilter;
  const activeSort: TrackSort =
    singleDiff && (trackSort === 'easy' || trackSort === 'hard') ? 'default' : trackSort;
  // "Up next" = first unsolved, unlocked problem (the prototype's `current`).
  const currentId = all.find((x) => !isSolved(x) && x.is_locked !== 1)?.question_id;
  let filtered = all.filter((item) => {
    if (pill === 'todo' && !isTodo(item)) return false;
    if (pill === 'current' && !isInProgress(item)) return false;
    if (pill === 'solved' && !isSolved(item)) return false;
    if (
      norm &&
      !item.title.toLowerCase().includes(norm) &&
      !item.topics.some((t) => t.toLowerCase().includes(norm))
    )
      return false;
    if (activeDiffFilter.length > 0 && !activeDiffFilter.includes(item.difficulty)) return false;
    return true;
  });
  if (activeSort === 'easy')
    filtered = [...filtered].sort((a, b) => DIFF_RANK[a.difficulty]! - DIFF_RANK[b.difficulty]!);
  else if (activeSort === 'hard')
    filtered = [...filtered].sort((a, b) => DIFF_RANK[b.difficulty]! - DIFF_RANK[a.difficulty]!);
  else if (activeSort === 'acc')
    filtered = [...filtered].sort((a, b) => b.acceptance_rate - a.acceptance_rate);

  const solvedCount = data?.solved_questions ?? all.filter(isSolved).length;
  const total = data?.total_questions ?? all.length;
  const pct = total ? (solvedCount / total) * 100 : 0;
  const counts = {
    all: all.length,
    todo: all.filter(isTodo).length,
    current: all.filter(isInProgress).length,
    solved: all.filter(isSolved).length,
  };
  const diffCounts = {
    Easy: all.filter((x) => x.difficulty === 'Easy').length,
    Medium: all.filter((x) => x.difficulty === 'Medium').length,
    Hard: all.filter((x) => x.difficulty === 'Hard').length,
  };
  const headerName = data?.category_name ?? params.categoryName ?? 'Track';
  const headerLevel = data?.level_name ?? params.levelName ?? '';
  const headerMeta = langMeta(headerName);

  const openQuestion = (item: GoCodeQuestionSummary): void => {
    if (item.is_locked === 1) return;
    navigation.navigate('ProblemDetail', {
      categoryLevelId: params.categoryLevelId,
      questionId: item.question_id,
      categoryName: headerName,
      levelName: headerLevel || undefined,
      lockLanguage: params.lockLanguage,
    });
  };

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
          <Text style={styles.heroEyebrow}>ADAPTIVE TRACK</Text>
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

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 28, gap: 14 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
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

        <SearchBox value={q} onChange={setQ} placeholder="Search problems…" />

        <View style={styles.toolRow}>
          <Touchable
            accessibilityLabel="Sort"
            onPress={() => setSheet('sort')}
            style={[styles.tool, activeSort !== 'default' ? styles.toolOn : null]}
          >
            <Text
              style={[styles.toolText, { color: activeSort !== 'default' ? TONE.ink : T.muted }]}
              numberOfLines={1}
            >
              {activeSort === 'default' ? 'Sort' : SORTS.find((s) => s.id === activeSort)?.label}
            </Text>
            <Icon.chevronDown
              size={13}
              color={activeSort !== 'default' ? TONE.solid : T.mutedSoft}
            />
          </Touchable>
          {!singleDiff ? (
            <Touchable
              accessibilityLabel="Filter"
              onPress={() => setSheet('filter')}
              style={[styles.tool, activeDiffFilter.length ? styles.toolOn : null]}
            >
              <Text
                style={[styles.toolText, { color: activeDiffFilter.length ? TONE.ink : T.muted }]}
              >
                Filter{activeDiffFilter.length ? ` · ${activeDiffFilter.length}` : ''}
              </Text>
              <Icon.chevronDown
                size={13}
                color={activeDiffFilter.length ? TONE.solid : T.mutedSoft}
              />
            </Touchable>
          ) : null}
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

        {/* Applied sort + difficulty filters as removable chips (#25). */}
        {activeSort !== 'default' || activeDiffFilter.length > 0 ? (
          <View style={styles.appliedRow}>
            {activeSort !== 'default' ? (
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
            ) : null}
            {activeDiffFilter.map((d) => (
              <Touchable
                key={d}
                accessibilityLabel={`Remove ${d} filter`}
                onPress={() => dispatch(toggleTrackDiff(d))}
                style={styles.appliedChip}
              >
                <Text style={styles.appliedChipText}>{d.toUpperCase()}</Text>
                <Icon.x size={10} color={TONE.ink} />
              </Touchable>
            ))}
          </View>
        ) : null}

        <View>
          <SecHead label={`Problems · ${filtered.length}`} />
          {filtered.length === 0 ? (
            <EmptyState title="No problems match." body="Try changing the filters or search." />
          ) : (
            <View style={[cardStyle, { padding: 0, overflow: 'hidden' }]}>
              {filtered.map((item, i) => {
                const locked = item.is_locked === 1;
                const solved = isSolved(item);
                const current = item.question_id === currentId;
                return (
                  <Touchable
                    key={item.question_id}
                    accessibilityLabel={item.title}
                    disabled={locked}
                    onPress={() => openQuestion(item)}
                    style={[
                      styles.qRow,
                      i < filtered.length - 1 ? styles.qDivider : null,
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
                    ) : isInProgress(item) ? (
                      <View style={styles.qProgress}>
                        <View style={styles.qProgressDot} />
                      </View>
                    ) : (
                      <View style={styles.qTodo} />
                    )}
                  </Touchable>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {sheet === 'sort' ? (
        <BottomSheet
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
            {SORTS.filter((s) => !singleDiff || (s.id !== 'easy' && s.id !== 'hard')).map((s) => {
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
      ) : null}

      {sheet === 'filter' ? (
        <BottomSheet
          title="Filter"
          onClose={() => setSheet(null)}
          maxHeightPct={50}
          bottomInset={insets.bottom}
          footer={
            <>
              <Touchable
                accessibilityLabel="Reset"
                onPress={() => dispatch(resetTrackFilters())}
                style={styles.resetBtn}
              >
                <Text style={styles.resetText}>Reset</Text>
              </Touchable>
              <PrimaryButton
                label="Apply"
                onPress={() => setSheet(null)}
                style={{ flex: 1.4 }}
                height={42}
              />
            </>
          }
        >
          <View style={{ paddingHorizontal: 18, paddingBottom: 6 }}>
            <Text style={styles.filterLabel}>DIFFICULTY</Text>
            <View style={styles.filterPills}>
              {(['Easy', 'Medium', 'Hard'] as Difficulty[]).map((d) => (
                <FilterPill
                  key={d}
                  label={d}
                  on={trackDiffFilter.includes(d)}
                  leftCheck
                  onPress={() => dispatch(toggleTrackDiff(d))}
                />
              ))}
            </View>
          </View>
        </BottomSheet>
      ) : null}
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
  toolRow: { flexDirection: 'row', gap: 9 },
  tool: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 38,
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
  filterLabel: { fontFamily: FONTS.monoBold, fontSize: 10.5, color: T.muted, letterSpacing: 0.5 },
  filterPills: { flexDirection: 'row', gap: 8, marginTop: 9, flexWrap: 'wrap' },
  resetBtn: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetText: { color: T.muted, fontSize: 14, fontFamily: FONTS.sansSemibold },
});
