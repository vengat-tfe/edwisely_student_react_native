// GoCode entry. Branches the prototype's first-time (gc-empty) vs returning
// (gc-home) layouts off the live recent-activities query.
import { StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';
import { useAppDispatch } from '@store/hooks';

import { GoCodeHomeSkeleton } from '../skeletons';
import {
  AiPill,
  Bar,
  Diff,
  Eyebrow,
  HexIcon,
  HeroHeader,
  OutlineButton,
  PrimaryButton,
  SecHead,
  StatusChip,
  cardStyle,
} from '../components';
import { Icon } from '../Icons';
import { langMeta } from '../constants';
import { useCategories, useDashboard, useRecentActivities } from '../hooks/useGoCode';
import { setExplorePill } from '../store/slice';
import { FONTS, ST, T, TONE, TONE2 } from '../theme';
import type { CategoryTypeName, GoCodeCategory, GoCodeStackParamList } from '../types';
import { bestLevel, diffFromLevel, formatNumber, groupTracks, sumLevels } from '../utils';
import { ScrollView } from 'react-native';

type Nav = NativeStackNavigationProp<GoCodeStackParamList>;

/** API `platform_highlights[].icon` key → a local GoCode Icon. */
const HIGHLIGHT_ICON: Record<string, keyof typeof Icon> = {
  languages: 'code',
  problems: 'layers',
  company: 'briefcase',
  hints: 'bulb',
};
/** Recommended-track emoji by category type (the API carries no icon). */
const RECIPE_EMOJI: Partial<Record<CategoryTypeName, string>> = {
  company: '🏢',
  interview: '🎯',
  difficulty: '📊',
  topic: '🧩',
  language: '💻',
};

export const GoCodeHomeScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const dispatch = useAppDispatch();
  const dashboard = useDashboard();
  // Resume card only — the dashboard has no per-question "last activity".
  const recent = useRecentActivities();
  // #8 — the "What you'll find" highlights carry marketing counts from the API that
  // drift from reality; recompute them from the live catalogue (shared with Explore).
  const catalog = useCategories();

  // "Browse all tracks" → Explore "All"; language "See all" → Explore "Language".
  // Always set the pill so a previously-selected tab doesn't persist and land
  // "Browse all tracks" on the wrong list (#4).
  const goExplore = (pill: 'all' | 'language' = 'all'): void => {
    dispatch(setExplorePill(pill));
    navigation.navigate('GoCodeExplore');
  };

  if (dashboard.isLoading) {
    // Initial fetch — keep the hero chrome and show a screen-shaped skeleton
    // (mirrors the returning layout) instead of a centered spinner.
    return (
      <View style={styles.fill}>
        <HeroHeader
          topPad={insets.top + 14}
          eyebrow="Daily practice"
          title={'Code a little, '}
          titleAccent="every day."
          sub="Pick up where you left off, or browse an adaptive track tuned to your goals."
          onBack={() => navigation.getParent()?.goBack()}
        />
        <GoCodeHomeSkeleton />
      </View>
    );
  }

  const stats = dashboard.data?.stats;
  const activities = recent.data?.recent_activities ?? [];
  const currentlyLearning = groupTracks(dashboard.data?.currently_learning ?? []);
  const languageStarters = groupTracks(dashboard.data?.language_tracks ?? []);
  const recommended = dashboard.data?.recommended_tracks ?? [];
  const highlights = dashboard.data?.platform_highlights ?? [];
  // #8 — real catalogue counts that replace the API's static highlight numbers.
  const catGroup = (name: CategoryTypeName): GoCodeCategory[] =>
    (catalog.data ?? []).find((g) => g.category_type_name === name)?.categories ?? [];
  const highlightCount: Record<string, number> = {
    languages: catGroup('language').length,
    company: catGroup('company').length,
    // Each problem has exactly one difficulty, so the difficulty group counts them once.
    problems: catGroup('difficulty').reduce(
      (sum, cat) => sum + cat.levels.reduce((s, l) => s + l.total_questions, 0),
      0,
    ),
  };
  const firstTime = !stats || (stats.solved === 0 && currentlyLearning.length === 0);

  const goTrack = (cat: GoCodeCategory, lockLanguage = false): void => {
    const lvl = bestLevel(cat.levels);
    if (!lvl) return;
    navigation.navigate('TrackDetail', {
      categoryLevelId: lvl.category_level_id,
      categoryName: cat.category_name,
      levelName: lvl.level_name ?? undefined,
      // #6 — "Start with a language" fixes the language; lock the Editor switcher.
      lockLanguage: lockLanguage || undefined,
    });
  };

  const languageSection = (
    title: string,
    variant: 'starter' | 'learning',
    source: GoCodeCategory[],
    limit?: number,
    onSeeAll?: () => void,
  ): JSX.Element => {
    const list = limit ? source.slice(0, limit) : source;
    return (
      <View>
        <SecHead
          label={title}
          cta={
            onSeeAll ? (
              <Touchable accessibilityLabel="See all tracks" onPress={onSeeAll}>
                <Text style={styles.seeAllText}>See all</Text>
              </Touchable>
            ) : undefined
          }
        />
        {list.length === 0 ? (
          <Text style={styles.emptyLine}>No tracks yet.</Text>
        ) : (
          <View style={{ gap: 10 }}>
            {list.map((cat) => {
              const { solved, total } = sumLevels(cat.levels);
              const meta = langMeta(cat.category_name);
              const lvl = bestLevel(cat.levels);
              if (variant === 'starter') {
                return (
                  <Touchable
                    key={cat.category_id}
                    accessibilityLabel={cat.category_name}
                    onPress={() => goTrack(cat, true)}
                    style={[cardStyle, styles.langRow]}
                  >
                    <View style={styles.langEmojiBoxLg}>
                      <Text style={styles.langEmojiLg}>{meta.emoji}</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.starterNameRow}>
                        <Text style={styles.langName}>{cat.category_name}</Text>
                        <StatusChip solved={solved} total={total} />
                      </View>
                      <Text style={styles.starterSub}>
                        {cat.levels.length > 1
                          ? `${cat.levels.length} levels · Beginner → Advanced`
                          : 'Foundational track'}
                      </Text>
                      <Text style={styles.langMeta}>{total} PROBLEMS</Text>
                    </View>
                    <Icon.chevronRight size={16} color={T.mutedSoft} />
                  </Touchable>
                );
              }
              return (
                <Touchable
                  key={cat.category_id}
                  accessibilityLabel={cat.category_name}
                  onPress={() => goTrack(cat)}
                  style={cardStyle}
                >
                  <View style={styles.langRow}>
                    <View style={styles.langEmojiBox}>
                      <Text style={styles.langEmoji}>{meta.emoji}</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.langName}>
                        {cat.category_name}
                        {lvl?.level_name ? ` · ${lvl.level_name}` : ''}
                      </Text>
                      <Text style={styles.langMeta}>
                        {solved} OF {total} SOLVED
                      </Text>
                    </View>
                    <StatusChip solved={solved} total={total} />
                    <Icon.chevronRight size={16} color={T.mutedSoft} />
                  </View>
                  <Bar
                    value={total ? (solved / total) * 100 : 0}
                    color={TONE2.solid}
                    height={6}
                    style={{ marginTop: 12 }}
                  />
                </Touchable>
              );
            })}
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.fill}>
      {firstTime ? (
        <HeroHeader
          topPad={insets.top + 14}
          eyebrow="Welcome to GoCode"
          title={'Let’s write your '}
          titleAccent="first line."
          sub="Pick a starter track to begin, or let AI generate one tuned to your goals."
          onBack={() => navigation.getParent()?.goBack()}
        />
      ) : (
        <HeroHeader
          topPad={insets.top + 14}
          eyebrow="Daily practice"
          title={'Code a little, '}
          titleAccent="every day."
          sub="Pick up where you left off, or browse an adaptive track tuned to your goals."
          onBack={() => navigation.getParent()?.goBack()}
          pills={[
            { icon: 'flame', label: `${stats?.streak ?? 0}-day streak` },
            { icon: 'zap', label: `${formatNumber(stats?.total_points ?? 0)} XP` },
          ]}
        />
      )}

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 28, gap: 16 }}
        showsVerticalScrollIndicator={false}
      >
        {firstTime ? (
          <>
            <Touchable
              accessibilityLabel="Create a personalized track"
              onPress={() => navigation.navigate('WizardGoal')}
              style={styles.aiCta}
            >
              <HexIcon size={48}>
                <Icon.sparkles size={20} color="#fff" />
              </HexIcon>
              <View style={{ flex: 1, minWidth: 0 }}>
                <AiPill small />
                <Text style={styles.aiCtaTitle}>Create a personalized track</Text>
                <Text style={styles.aiCtaSub}>
                  Tell us your goal — we’ll generate problems that ramp with you.
                </Text>
              </View>
              <Icon.chevronRight size={16} color={T.mutedSoft} />
            </Touchable>

            {recommended.length > 0 ? (
              <View>
                <SecHead label="Recommended for you" />
                <View style={styles.recipeRow}>
                  {recommended.slice(0, 3).map((r, i) => {
                    const tone = i % 2 === 0 ? TONE : TONE2;
                    return (
                      <Touchable
                        key={r.category_level_id}
                        accessibilityLabel={r.category_name}
                        onPress={() =>
                          navigation.navigate('TrackDetail', {
                            categoryLevelId: r.category_level_id,
                            categoryName: r.category_name,
                            levelName: r.level_name ?? undefined,
                          })
                        }
                        style={[cardStyle, styles.recipe]}
                      >
                        <View style={[styles.recipeIcon, { backgroundColor: tone.soft }]}>
                          <Text style={styles.recipeEmoji}>
                            {RECIPE_EMOJI[r.category_type_name] ?? '🧩'}
                          </Text>
                        </View>
                        <Text style={styles.recipeName}>{r.category_name}</Text>
                        <Text style={styles.recipeMeta}>{r.total_questions} PROBLEMS</Text>
                      </Touchable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {languageSection('Start with a language', 'starter', languageStarters, undefined, () =>
              goExplore('language'),
            )}

            <OutlineButton
              label="Browse all tracks"
              leftIcon="search"
              onPress={() => goExplore()}
              height={46}
            />

            {highlights.length > 0 ? (
              <View>
                <SecHead label="What you’ll find" />
                {highlights.map((f) => {
                  const FI = Icon[HIGHLIGHT_ICON[f.icon] ?? 'info'];
                  const n = highlightCount[f.icon] ?? 0;
                  const subtitle =
                    n > 0
                      ? f.icon === 'languages'
                        ? `${n} languages to choose from`
                        : f.icon === 'problems'
                          ? `${formatNumber(n)} problems and counting`
                          : f.icon === 'company'
                            ? `${n} company tracks`
                            : f.subtitle
                      : f.subtitle;
                  return (
                    <View key={f.title} style={styles.findRow}>
                      <View style={styles.findIcon}>
                        <FI size={15} color={T.muted} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.findTitle}>{f.title}</Text>
                        <Text style={styles.findSub}>{subtitle}</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </>
        ) : (
          <>
            <View style={[cardStyle, { padding: 0, overflow: 'hidden' }]}>
              <View style={styles.statRow}>
                <StatCol
                  icon="check"
                  value={String(stats?.solved ?? 0)}
                  label="Solved"
                  color={TONE2.solid}
                  border
                />
                <StatCol
                  icon="flame"
                  value={`${stats?.streak ?? 0}d`}
                  label="Streak"
                  color={TONE.solid}
                  border
                />
                <StatCol
                  icon="trophy"
                  value={formatNumber(stats?.total_points ?? 0)}
                  label="Points"
                  color={ST.warning}
                  border
                />
                <StatCol
                  icon="trend"
                  value={stats?.global_rank != null ? `#${stats.global_rank}` : '—'}
                  label="Rank"
                  color={TONE.solid}
                />
              </View>
              <Touchable
                accessibilityLabel="Full leaderboard"
                onPress={() => navigation.navigate('Leaderboard')}
                style={styles.leaderLink}
              >
                <Text style={styles.leaderLinkText}>Full leaderboard</Text>
                <Icon.arrowRight size={13} color={TONE.solid} />
              </Touchable>
            </View>

            {activities[0] ? (
              <View>
                <SecHead label="Continue" eyebrow="resume coding" />
                <View style={[cardStyle, styles.continueCard]}>
                  <View style={styles.continueIcon}>
                    <Icon.code size={18} color={ST.success} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.continueTitle} numberOfLines={1}>
                      {activities[0].title}
                    </Text>
                    <View style={styles.continueMetaRow}>
                      <Diff d={diffFromLevel(activities[0].difficulty_level)} />
                      <Text style={styles.continueMeta}>
                        {activities[0].category_name.toUpperCase()} ·{' '}
                        {activities[0].time_ago.toUpperCase()}
                      </Text>
                    </View>
                  </View>
                  <PrimaryButton
                    label="Resume"
                    onPress={() =>
                      navigation.navigate('ProblemDetail', {
                        categoryLevelId: activities[0]!.category_level_id,
                        questionId: activities[0]!.question_id,
                        categoryName: activities[0]!.category_name,
                        levelName: activities[0]!.level_name ?? undefined,
                      })
                    }
                    height={32}
                    fontSize={12.5}
                  />
                </View>
              </View>
            ) : null}

            <View>
              <SecHead
                label="Your adaptive track"
                cta={
                  <Touchable
                    accessibilityLabel="Create track"
                    onPress={() => navigation.navigate('WizardGoal')}
                  >
                    <View style={styles.createCta}>
                      <Icon.plus size={13} color={TONE.solid} />
                      <Text style={styles.createCtaText}>Create</Text>
                    </View>
                  </Touchable>
                }
              />
              <Touchable
                accessibilityLabel="Open adaptive track"
                onPress={() => navigation.navigate('WizardGoal')}
                style={[cardStyle, styles.adaptiveCard]}
              >
                <View style={styles.spaceBetween}>
                  <Eyebrow color={TONE.ink}>Adaptive · Python</Eyebrow>
                  <AiPill />
                </View>
                <Text style={styles.adaptiveTitle}>Learn a New Language</Text>
                <Text style={styles.adaptiveSub}>
                  Sorting &amp; searching · Intermediate · 8 problems
                </Text>
                <View style={[styles.spaceBetween, { marginTop: 13, marginBottom: 7 }]}>
                  <Text style={styles.adaptiveStat}>3 / 8 SOLVED</Text>
                  <Text style={[styles.adaptiveStat, { color: TONE.ink }]}>+150 PTS</Text>
                </View>
                <Bar value={37} color={TONE.solid} />
              </Touchable>
            </View>

            {languageSection('Currently learning', 'learning', currentlyLearning, 3)}

            <OutlineButton
              label="Browse all tracks"
              leftIcon="search"
              rightIcon="chevronRight"
              onPress={() => goExplore()}
              height={46}
            />
          </>
        )}
      </ScrollView>
    </View>
  );
};

const StatCol = ({
  icon,
  value,
  label,
  color,
  border,
}: {
  icon: keyof typeof Icon;
  value: string;
  label: string;
  color: string;
  border?: boolean;
}): JSX.Element => {
  const SI = Icon[icon];
  return (
    <View style={[styles.statCol, border ? styles.statColBorder : null]}>
      <SI size={14} color={color} />
      <Text style={styles.statColValue}>{value}</Text>
      <Text style={styles.statColLabel}>{label}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },
  emptyLine: { fontSize: 13, color: T.muted, paddingVertical: 8 },
  seeAllText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: TONE.solid },
  aiCta: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    backgroundColor: TONE.soft,
    borderWidth: 1,
    borderColor: `${TONE.solid}33`,
    borderRadius: 16,
    padding: 15,
  },
  aiCtaTitle: {
    fontFamily: FONTS.serif,
    fontSize: 18,
    color: T.ink,
    marginTop: 7,
    letterSpacing: -0.3,
  },
  aiCtaSub: { fontSize: 12.5, color: T.muted, marginTop: 4, lineHeight: 18 },
  recipeRow: { flexDirection: 'row', gap: 9 },
  recipe: { flex: 1, padding: 12, gap: 10 },
  recipeIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recipeEmoji: { fontSize: 18 },
  recipeName: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink, lineHeight: 17 },
  recipeMeta: { fontSize: 9.5, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 3 },
  findRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  findIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  findTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  findSub: { fontSize: 12, color: T.muted, marginTop: 1 },
  langRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  langEmojiBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: TONE2.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langEmoji: { fontSize: 20 },
  langEmojiBoxLg: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langEmojiLg: { fontSize: 22 },
  starterNameRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  starterSub: { fontSize: 12, color: T.muted, marginTop: 3 },
  langName: { fontSize: 14.5, fontFamily: FONTS.sansBold, color: T.ink },
  langMeta: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 3 },
  statRow: { flexDirection: 'row' },
  statCol: { flex: 1, paddingVertical: 14, paddingHorizontal: 8, alignItems: 'center' },
  statColBorder: { borderRightWidth: 1, borderRightColor: T.lineSoft },
  statColValue: { fontSize: 16, fontFamily: FONTS.monoBold, color: T.ink, marginTop: 5 },
  statColLabel: {
    fontSize: 8,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    marginTop: 2,
  },
  leaderLink: {
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
  },
  leaderLinkText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: TONE.solid },
  continueCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  continueIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: ST.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueTitle: { fontSize: 15, fontFamily: FONTS.sansBold, color: T.ink },
  continueMetaRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    marginTop: 5,
    flexWrap: 'wrap',
  },
  continueMeta: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  createCta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  createCtaText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: TONE.solid },
  adaptiveCard: { backgroundColor: TONE.soft, borderColor: `${TONE.solid}33` },
  spaceBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  adaptiveTitle: {
    fontFamily: FONTS.serif,
    fontSize: 19,
    color: T.ink,
    marginTop: 8,
    letterSpacing: -0.3,
  },
  adaptiveSub: { fontSize: 12.5, color: T.muted, marginTop: 3 },
  adaptiveStat: { fontSize: 11, fontFamily: FONTS.monoBold, color: T.muted },
});
