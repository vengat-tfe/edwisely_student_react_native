// Explore — browse the live category catalogue grouped by type
// (difficulty / language / interview / company / topic), with search + pills.
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';
import { useAppDispatch, useAppSelector } from '@store/hooks';

import { Bar, Chip, FilterPill, PageHeader, SearchBox, SecHead, cardStyle } from '../components';
import { GoCodeExploreSkeleton } from '../skeletons';
import { langMeta } from '../constants';
import { Icon } from '../Icons';
import { useCategories } from '../hooks/useGoCode';
import { selectGoCodeState, setExplorePill, type ExplorePill } from '../store/slice';
import { diffMeta, FONTS, gradeColor, T, TONE, TONE2 } from '../theme';
import type {
  GoCodeCategory,
  GoCodeCategoryType,
  GoCodeLevel,
  GoCodeStackParamList,
} from '../types';
import { bestLevel, sumLevels } from '../utils';

type Nav = NativeStackNavigationProp<GoCodeStackParamList>;
type Pick = (cat: GoCodeCategory, lvl: GoCodeLevel) => void;

const PILLS: { id: ExplorePill; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'difficulty', label: 'Difficulty' },
  { id: 'language', label: 'Language' },
  { id: 'interview', label: 'Interview' },
  { id: 'company', label: 'Company' },
  { id: 'topic', label: 'Topic' },
];

const groupOf = (
  data: GoCodeCategoryType[] | undefined,
  name: string,
): GoCodeCategoryType | undefined => data?.find((g) => g.category_type_name === name);

export const GoCodeExploreScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const dispatch = useAppDispatch();
  const pill = useAppSelector(selectGoCodeState).explorePill;
  const { data, isLoading } = useCategories();
  const [q, setQ] = useState('');
  const [allLangs, setAllLangs] = useState(false);

  // GC_028 — leaving the screen clears the search text and resets the category
  // pill so a revisit always opens in the default ("All") state.
  useFocusEffect(
    useCallback(
      () => () => {
        setQ('');
        setAllLangs(false);
        dispatch(setExplorePill('all'));
      },
      [dispatch],
    ),
  );

  const norm = q.trim().toLowerCase();
  const matches = (s: string): boolean => !norm || s.toLowerCase().includes(norm);
  const show = (type: string): boolean => pill === 'all' || pill === type;

  const onPick: Pick = (cat, lvl) =>
    navigation.navigate('TrackDetail', {
      categoryLevelId: lvl.category_level_id,
      categoryName: cat.category_name,
      levelName: lvl.level_name ?? undefined,
    });

  // #6 — a language track fixes the language; tell the Editor to lock its switcher.
  const onPickLang: Pick = (cat, lvl) =>
    navigation.navigate('TrackDetail', {
      categoryLevelId: lvl.category_level_id,
      categoryName: cat.category_name,
      levelName: lvl.level_name ?? undefined,
      lockLanguage: true,
    });

  const diffGroup = groupOf(data, 'difficulty');
  const langGroup = groupOf(data, 'language');
  const interviewGroup = groupOf(data, 'interview');
  const companyGroup = groupOf(data, 'company');

  const diffRows = (diffGroup?.categories ?? []).flatMap((cat) =>
    cat.levels
      .filter((lvl) => matches(lvl.level_name ?? '') || (lvl.topics ?? []).some(matches))
      .map((lvl) => ({ cat, lvl })),
  );
  const langCats = (langGroup?.categories ?? []).filter((c) => matches(c.category_name));
  // Each language has several difficulty levels — show ONE tile per (language, level), so a
  // language like "C" appears once per level with that level's own question count.
  const langRows = langCats.flatMap((cat) => cat.levels.map((lvl) => ({ cat, lvl })));
  const interviewCats = (interviewGroup?.categories ?? []).filter((c) => matches(c.category_name));
  const companyCats = (companyGroup?.categories ?? []).filter((c) => matches(c.category_name));

  // "By topic" comes ONLY from a real `topic` category type — NOT from the difficulty
  // levels' topic strings. So when getGoCodeCategories sends no `topic` group, the section
  // is absent entirely (rather than misleadingly listing difficulty topics as their own
  // tracks). Each topic category → one row keyed on its best (most-progressed) level.
  const topicGroup = groupOf(data, 'topic');
  const topicMatches = (topicGroup?.categories ?? []).flatMap((cat) => {
    const lvl = bestLevel(cat.levels) ?? cat.levels[0];
    return lvl && matches(cat.category_name) ? [{ topic: cat.category_name, cat, lvl }] : [];
  });

  const total =
    (show('difficulty') ? diffRows.length : 0) +
    (show('language') ? langRows.length : 0) +
    (show('interview') ? interviewCats.length : 0) +
    (show('company') ? companyCats.length : 0) +
    (show('topic') ? topicMatches.length : 0);

  if (isLoading) {
    // Initial fetch — keep the header chrome and show a screen-shaped skeleton.
    return (
      <View style={styles.fill}>
        <PageHeader
          topInset={insets.top}
          title="Explore"
          subtitle="Browse tracks by difficulty, language, company & topic"
          onBack={() => navigation.goBack()}
        />
        <GoCodeExploreSkeleton />
      </View>
    );
  }

  return (
    <View style={styles.fill}>
      <PageHeader
        topInset={insets.top}
        title="Explore"
        subtitle="Browse tracks by difficulty, language, company & topic"
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 28, gap: 18 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <SearchBox
          value={q}
          onChange={setQ}
          placeholder="Search tracks (Python, Arrays, Google…)"
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 7 }}
        >
          {PILLS.map((p) => (
            <FilterPill
              key={p.id}
              label={p.label}
              on={pill === p.id}
              onPress={() => dispatch(setExplorePill(p.id))}
            />
          ))}
        </ScrollView>

        {norm ? (
          <Text style={styles.matchLine}>
            {total} MATCH{total === 1 ? '' : 'ES'} FOR “{q.toUpperCase()}”
          </Text>
        ) : null}

        {/* By difficulty */}
        {!isLoading && show('difficulty') && diffRows.length ? (
          <View>
            <SecHead label="By difficulty" />
            <View style={{ gap: 10 }}>
              {diffRows.map(({ cat, lvl }) => {
                const m = diffMeta(lvl.level_name ?? '');
                const pct = lvl.total_questions
                  ? (lvl.solved_questions / lvl.total_questions) * 100
                  : 0;
                return (
                  <Touchable
                    key={lvl.category_level_id}
                    accessibilityLabel={lvl.level_name ?? cat.category_name}
                    onPress={() => onPick(cat, lvl)}
                    style={cardStyle}
                  >
                    <View style={styles.cardHeadRow}>
                      {/* BUG_001 — bar-chart glyph to match the web's "By difficulty" tiles
                          (mobile previously showed no icon here). */}
                      <View style={styles.iconNameRow}>
                        <View style={styles.iconBox}>
                          <Icon.difficultyGlyph size={20} />
                        </View>
                        <Text style={styles.serifMd}>{lvl.level_name ?? cat.category_name}</Text>
                      </View>
                      <Chip bg={m.bg} color={m.fg} mono>
                        {lvl.solved_questions}/{lvl.total_questions}
                      </Chip>
                    </View>
                    {(lvl.topics ?? []).length ? (
                      <Text style={styles.cardSub}>{(lvl.topics ?? []).join(' · ')}</Text>
                    ) : null}
                    <Bar value={pct} color={m.fg} height={6} style={{ marginTop: 10 }} />
                  </Touchable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* By language — one tile per (language, level). */}
        {!isLoading && show('language') && langRows.length ? (
          <View>
            <SecHead
              label={`By language · ${langRows.length}`}
              cta={
                pill === 'language' || norm || langRows.length <= 6 ? undefined : (
                  <Touchable
                    accessibilityLabel="Toggle languages"
                    onPress={() => setAllLangs((s) => !s)}
                  >
                    <Text style={styles.seeAll}>{allLangs ? 'See less' : 'See all'}</Text>
                  </Touchable>
                )
              }
            />
            <View style={styles.langGrid}>
              {(pill === 'language' || norm || allLangs ? langRows : langRows.slice(0, 6)).map(
                ({ cat, lvl }) => {
                  // Tapping opens THIS level, so show its own counts (not the sum across levels).
                  const solved = lvl.solved_questions;
                  const tot = lvl.total_questions;
                  const meta = langMeta(cat.category_name);
                  return (
                    <Touchable
                      key={lvl.category_level_id}
                      accessibilityLabel={`${cat.category_name} ${lvl.level_name ?? ''}`.trim()}
                      onPress={() => onPickLang(cat, lvl)}
                      style={[cardStyle, styles.langCard]}
                    >
                      {/* ISS_015 — no "● ACTIVE" badge on the By-language cards, matching the
                          web (the "n / n SOLVED" line + progress bar already show activity). */}
                      <View style={styles.cardHeadRow}>
                        <View style={styles.iconBox}>
                          <Text style={styles.langEmoji}>{meta.emoji}</Text>
                        </View>
                      </View>
                      <Text style={styles.gridName} numberOfLines={1}>
                        {cat.category_name}
                      </Text>
                      {lvl.level_name ? (
                        <Text style={styles.gridLevel} numberOfLines={1}>
                          {lvl.level_name}
                        </Text>
                      ) : null}
                      <Text style={styles.gridMeta} numberOfLines={1}>
                        {solved} / {tot} SOLVED
                      </Text>
                      <Bar
                        value={tot ? (solved / tot) * 100 : 0}
                        color={TONE.solid}
                        height={5}
                        style={{ marginTop: 8 }}
                      />
                    </Touchable>
                  );
                },
              )}
            </View>
          </View>
        ) : null}

        {/* Interview preparation */}
        {!isLoading && show('interview') && interviewCats.length ? (
          <View>
            <SecHead label="Interview preparation" />
            <View style={{ gap: 10 }}>
              {interviewCats.map((cat) => {
                const { solved, total: tot } = sumLevels(cat.levels);
                const lvl = bestLevel(cat.levels);
                if (!lvl) return null;
                return (
                  <Touchable
                    key={cat.category_id}
                    accessibilityLabel={cat.category_name}
                    onPress={() => onPick(cat, lvl)}
                    style={cardStyle}
                  >
                    <View style={styles.interviewTop}>
                      <View style={styles.interviewIcon}>
                        <Icon.briefcase size={18} color={TONE.solid} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.rowName}>{cat.category_name}</Text>
                        <Text style={styles.gridMeta}>{tot} PROBLEMS</Text>
                      </View>
                      <Icon.chevronRight size={16} color={T.mutedSoft} />
                    </View>
                    <View style={[styles.cardHeadRow, { marginTop: 11 }]}>
                      <Chip bg={TONE.soft} color={TONE.ink} mono>
                        {cat.levels.length > 1 ? `${cat.levels.length} levels` : 'Mixed'}
                      </Chip>
                      <Text style={styles.rowCount}>
                        {solved} / {tot}
                      </Text>
                    </View>
                    <Bar
                      value={tot ? (solved / tot) * 100 : 0}
                      color={TONE.solid}
                      height={5}
                      style={{ marginTop: 8 }}
                    />
                  </Touchable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* By company */}
        {!isLoading && show('company') && companyCats.length ? (
          <View>
            <SecHead label="By company" />
            <View style={styles.grid}>
              {companyCats.map((cat) => {
                const { solved, total: tot } = sumLevels(cat.levels);
                const lvl = bestLevel(cat.levels);
                if (!lvl) return null;
                return (
                  <Touchable
                    key={cat.category_id}
                    accessibilityLabel={cat.category_name}
                    onPress={() => onPick(cat, lvl)}
                    style={[cardStyle, styles.gridCard]}
                  >
                    <View style={styles.companyTop}>
                      <Icon.grid size={16} color={TONE2.solid} />
                      <Text style={styles.companyName}>{cat.category_name}</Text>
                    </View>
                    <Text style={[styles.gridMeta, { marginTop: 8 }]}>
                      {solved} / {tot}
                    </Text>
                    <Bar
                      value={tot ? (solved / tot) * 100 : 0}
                      color={TONE2.solid}
                      height={5}
                      style={{ marginTop: 6 }}
                    />
                  </Touchable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* By topic */}
        {!isLoading && show('topic') && topicMatches.length ? (
          <View>
            <SecHead label="By topic" />
            <View style={[cardStyle, { padding: 0, overflow: 'hidden' }]}>
              {topicMatches.map((r, i) => {
                // Aggregate the topic's solved/total across its levels (the "n / n" the web
                // shows), and derive the % from the same numbers so they always agree.
                const { solved, total } = sumLevels(r.cat.levels);
                const pct = total ? Math.round((solved / total) * 100) : 0;
                return (
                  <Touchable
                    key={r.topic}
                    accessibilityLabel={r.topic}
                    onPress={() => onPick(r.cat, r.lvl)}
                    style={[
                      styles.topicRow,
                      i < topicMatches.length - 1 ? styles.topicDivider : null,
                    ]}
                  >
                    {/* BUG_001 — coloured folder glyph (web colours, device-consistent) in a
                        lavender box, the web's "By topic" icon. */}
                    <View style={styles.iconBox}>
                      <Icon.topicGlyph size={20} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.topicName}>{r.topic}</Text>
                      <Text style={styles.gridMeta}>
                        {solved} / {total}
                      </Text>
                    </View>
                    <Text style={[styles.topicPct, { color: gradeColor(pct) }]}>{pct}%</Text>
                    <Icon.chevronRight size={16} color={T.mutedSoft} />
                  </Touchable>
                );
              })}
            </View>
          </View>
        ) : null}

        {!isLoading && total === 0 ? (
          <View style={styles.emptyBox}>
            {norm ? (
              <>
                <Text style={styles.emptyTitle}>No tracks for “{q}”</Text>
                <Text style={styles.emptySub}>Try a language, topic, or company.</Text>
              </>
            ) : (
              <>
                <Text style={styles.emptyTitle}>Nothing to explore yet</Text>
                <Text style={styles.emptySub}>Categories will appear here once available.</Text>
              </>
            )}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },
  matchLine: {
    fontSize: 10.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    letterSpacing: 0.4,
    marginTop: -8,
  },
  cardHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  // BUG_001 — a leading section glyph (📊 difficulty / 🗂️ topic / language) + name, matching
  // the web: each glyph sits in a lavender rounded box, not as a bare emoji.
  iconNameRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: TONE.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serifMd: { fontFamily: FONTS.serif, fontSize: 16, color: T.ink },
  cardSub: { fontSize: 12.5, color: T.muted, marginTop: 4 },
  seeAll: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: TONE.solid },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gridCard: { width: '47.5%', padding: 12 },
  // "By language" = 3 columns, so each language's 3 difficulty levels sit on one row.
  langGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  langCard: { flexBasis: '30%', flexGrow: 1, minWidth: 0, padding: 10 },
  langEmoji: { fontSize: 16 },
  gridName: { fontSize: 14.5, fontFamily: FONTS.sansBold, color: T.ink, marginTop: 8 },
  gridLevel: { fontSize: 11.5, color: T.muted, marginTop: 1 },
  gridMeta: { fontSize: 9.5, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 3 },
  rowName: { fontSize: 14.5, fontFamily: FONTS.sansBold, color: T.ink },
  rowCount: { fontSize: 11, fontFamily: FONTS.monoBold, color: T.muted },
  interviewTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  interviewIcon: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: TONE.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  companyTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  companyName: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  topicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  topicDivider: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  topicName: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  topicPct: { fontSize: 11.5, fontFamily: FONTS.monoBold },
  emptyBox: { paddingVertical: 40, alignItems: 'center' },
  emptyTitle: { fontFamily: FONTS.serif, fontSize: 18, color: T.ink },
  emptySub: { fontSize: 13, color: T.muted, marginTop: 6 },
});
