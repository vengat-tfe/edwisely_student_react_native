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
  Bar,
  HeroHeader,
  OutlineButton,
  PrimaryButton,
  SecHead,
  StatusChip,
  cardStyle,
} from '../components';
import { Icon } from '../Icons';
import { langMeta } from '../constants';
import { useDashboard, useRecentActivities } from '../hooks/useGoCode';
import { setExplorePill } from '../store/slice';
import { FONTS, ST, T, TONE, TONE2 } from '../theme';
import type { CategoryTypeName, GoCodeCategory, GoCodeStackParamList } from '../types';
import { bestLevel, formatNumber, groupTracks, sumLevels, timeAgoShort } from '../utils';
import { ScrollView } from 'react-native';

type Nav = NativeStackNavigationProp<GoCodeStackParamList>;

/** Static "What you'll find" highlights on the first-time GoCode home (prototype spec). */
const WHAT_YOULL_FIND: { icon: keyof typeof Icon; title: string; sub: string }[] = [
  { icon: 'code', title: '45 languages', sub: 'Python, JS, Java, C++, Go, Rust + 39 more' },
  { icon: 'layers', title: '500+ curated problems', sub: 'Easy → Hard, adaptive difficulty' },
  { icon: 'briefcase', title: 'Interview & company tracks', sub: 'FAANG, Startup, System Design' },
  { icon: 'bulb', title: 'Hints + solutions', sub: 'Tiered hints, walkthroughs, complexity' },
];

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
  // Resume card + Recent activity list (GC_006/GC_026).
  const recent = useRecentActivities();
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
  // "Continue coding" should resume UNFINISHED work — never a problem the student already
  // completed. Pick the most recent not-yet-completed activity (null → hide the card).
  const resumeActivity = activities.find((a) => !a.marked_completed) ?? null;
  const currentlyLearning = groupTracks(dashboard.data?.currently_learning ?? []);
  const languageStarters = groupTracks(dashboard.data?.language_tracks ?? []);
  const recommended = dashboard.data?.recommended_tracks ?? [];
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
                    {/* ISS_015 — no "In progress" status pill on the Currently-learning cards,
                        matching the web (the progress bar + "n OF n SOLVED" already convey state). */}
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

  // Prototype: By-difficulty / By-language live only on the Explore screen (reached via
  // "Browse all tracks"), NOT on the Home — so no difficulty/language sections are built here.

  // GC_006/GC_026 — "Recent activity" (last few sessions). Tapping a row opens that
  // question's detail (Description) page.
  const recentSection =
    activities.length > 0 ? (
      <View>
        <SecHead label="Recent activity" eyebrow="your last few sessions" />
        <View style={[cardStyle, { padding: 0, overflow: 'hidden' }]}>
          {activities.slice(0, 5).map((a, i, arr) => (
            <Touchable
              key={`${a.question_id}-${a.last_submitted_at}-${i}`}
              accessibilityLabel={a.title}
              onPress={() =>
                navigation.navigate('ProblemDetail', {
                  categoryLevelId: a.category_level_id,
                  questionId: a.question_id,
                  categoryName: a.category_name,
                  levelName: a.level_name ?? undefined,
                })
              }
              style={[styles.recentRow, i < arr.length - 1 ? styles.recentDivider : null]}
            >
              <View
                style={[
                  styles.recentIcon,
                  { backgroundColor: a.marked_completed ? ST.successSoft : TONE.soft },
                ]}
              >
                {a.marked_completed ? (
                  <Icon.check size={15} color={ST.success} />
                ) : (
                  <Icon.play size={14} color={TONE.solid} />
                )}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.recentTitle} numberOfLines={1}>
                  {a.title}
                </Text>
                <Text style={styles.recentSub} numberOfLines={1}>
                  {[a.category_name, a.level_name].filter(Boolean).join(' · ')}
                </Text>
              </View>
              {/* ISS_004 — the score (+N) shows only for COMPLETED activities, matching the
                  web: an in-progress row (▶, not yet solved) has earned no points, so a score
                  there is misleading. Gated on marked_completed, same signal the row icon uses. */}
              {a.marked_completed && a.score > 0 ? (
                <Text style={styles.recentScore}>+{a.score}</Text>
              ) : null}
              {/* BUG_011 — compute the relative time on the client from the absolute timestamp
                  so iOS and Android always agree (the server's pre-formatted time_ago could
                  differ between two loads a moment apart). */}
              <Text style={styles.recentWhen}>{timeAgoShort(a.last_submitted_at)}</Text>
              <Icon.chevronRight size={14} color={T.mutedSoft} />
            </Touchable>
          ))}
        </View>
      </View>
    ) : null;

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
                        <View>
                          {/* Level name (bold) over the category (regular) — e.g.
                              "Beginner" / "Difficulty". Falls back to the category name
                              alone when a track has no level. */}
                          <Text style={styles.recipeName}>{r.level_name ?? r.category_name}</Text>
                          {r.level_name ? (
                            <Text style={styles.recipeSub}>{r.category_name}</Text>
                          ) : null}
                        </View>
                        <Text style={styles.recipeMeta}>{r.total_questions} PROBLEMS</Text>
                      </Touchable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {/* Only when language_tracks has entries — otherwise the whole "Start with a
                language" section (incl. "See all") is hidden rather than showing "No tracks yet". */}
            {languageStarters.length > 0
              ? languageSection(
                  'Start with a language',
                  'starter',
                  languageStarters,
                  undefined,
                  () => goExplore('language'),
                )
              : null}

            {/* Always-visible entry into the full Explore browse screen (restored). */}
            <OutlineButton
              label="Browse all tracks"
              leftIcon="search"
              onPress={() => goExplore()}
              height={46}
            />

            {/* Prototype first-time "What you'll find" — static platform highlights. */}
            <View>
              <SecHead label="What you'll find" />
              <View style={{ gap: 4 }}>
                {WHAT_YOULL_FIND.map((f) => {
                  const FI = Icon[f.icon];
                  return (
                    <View key={f.title} style={styles.findRow}>
                      <View style={styles.findIcon}>
                        <FI size={15} color={T.muted} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.findTitle}>{f.title}</Text>
                        <Text style={styles.findSub}>{f.sub}</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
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

            {resumeActivity ? (
              <View>
                <SecHead label="Continue" eyebrow="resume coding" />
                <View style={[cardStyle, styles.continueCard]}>
                  <View style={styles.continueIcon}>
                    <Icon.code size={18} color={ST.success} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.continueTitle} numberOfLines={1}>
                      {resumeActivity.title}
                    </Text>
                    <Text style={styles.continueMeta} numberOfLines={1}>
                      {[
                        resumeActivity.category_name,
                        resumeActivity.level_name,
                        // BUG_011 — client-computed relative time (see recent list below).
                        timeAgoShort(resumeActivity.last_submitted_at),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                  <PrimaryButton
                    label="Resume"
                    onPress={() =>
                      // ISS_006 — Resume jumps STRAIGHT into the editor (the coding part),
                      // skipping ProblemDetail and its "Start coding" / "best on a larger
                      // screen" popup. Deliberately NOT `fresh`: the editor restores the draft
                      // (or last submission) so the student picks up exactly where they left off.
                      navigation.navigate('Editor', {
                        categoryLevelId: resumeActivity.category_level_id,
                        questionId: resumeActivity.question_id,
                      })
                    }
                    height={32}
                    fontSize={12.5}
                  />
                </View>
              </View>
            ) : null}

            {currentlyLearning.length > 0
              ? languageSection('Currently learning', 'learning', currentlyLearning, 3)
              : null}

            {/* Prototype entry into the full Explore browse screen (By difficulty / By
                language / By topic all live there, not on the Home). */}
            <OutlineButton
              label="Browse all tracks"
              leftIcon="search"
              rightIcon="chevronRight"
              onPress={() => goExplore()}
              height={46}
            />

            {/* GC_006/GC_026 — recent sessions at the bottom. */}
            {recentSection}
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
  findRow: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 10 },
  findIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  findTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  findSub: { fontSize: 12, color: T.muted, marginTop: 1 },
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
  recipeSub: { fontSize: 11, color: T.muted, marginTop: 1 },
  recipeMeta: { fontSize: 9.5, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 3 },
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
  continueMeta: {
    fontSize: 10.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    marginTop: 5,
  },
  // By-difficulty cards (GC_010).
  diffHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  diffTitle: { fontFamily: FONTS.serif, fontSize: 16, color: T.ink },
  diffSub: { fontSize: 12.5, color: T.muted, marginTop: 4 },
  // Recent-activity rows (GC_006/GC_026).
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  recentDivider: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  recentIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recentTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  recentSub: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 3 },
  recentScore: { fontSize: 11.5, fontFamily: FONTS.monoBold, color: ST.success },
  recentWhen: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
});
