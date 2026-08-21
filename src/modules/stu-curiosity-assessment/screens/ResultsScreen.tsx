// Results — scored breakdown + coaching (prototype "Results"). Overview/
// Questions tabs, skill breakdown, and best-question coaching, all from the
// real GET /getCuriosityResults (FRONTEND_HANDOFF_FINAL.md §2.4) — the only
// place `nudge`/`stronger_rewrite`/`coach_takeaway` are revealed.
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';
import { showToast } from '@core/utils';

import {
  BloomDots,
  Chip,
  DeltaArrow,
  Eyebrow,
  HeroBackground,
  MetricBar,
  PdfReading,
  QCard,
  ReadingDrawer,
  ResultsSkeleton,
  Ring,
  cardStyle,
} from '../components';
import { useCuriosityResults } from '../hooks/useStuCuriosityAssessment';
import { Icon } from '../Icons';
import { FONTS, PRIMARY, ST, T } from '../theme';
import type {
  CuriosityQuestionResult,
  CuriosityResultQuestion,
  CuriosityTopicAnalytics,
  CuriosityTopicDelta,
  CuriosityTopicStat,
  CuriosityUnexploredTopic,
  StuCuriosityAssessmentStackParamList,
} from '../types';

type Nav = NativeStackNavigationProp<StuCuriosityAssessmentStackParamList, 'Results'>;
type Route = RouteProp<StuCuriosityAssessmentStackParamList, 'Results'>;
type Tab = 'overview' | 'questions' | 'topics';

const fmtDuration = (totalSec: number): string =>
  `${Math.floor(totalSec / 60)}m ${String(totalSec % 60).padStart(2, '0')}s`;

// `best_submission_id` (not the unreliable `top_question` flag) marks the
// highest-scoring question — see FRONTEND_HANDOFF_FINAL.md §2.4.
const toQuestionResult = (
  q: CuriosityResultQuestion,
  bestSubmissionId: number | null,
  bestQuestionRank?: number,
): CuriosityQuestionResult => ({
  id: q.id,
  text: q.question_text,
  score: q.score,
  top: q.id === bestSubmissionId,
  verdict: q.verdict,
  relevance: q.relevance_score,
  depth: q.depth_score,
  bloom: q.blooms_score,
  nudge: q.nudge,
  stronger: q.stronger_rewrite,
  topicName: q.topic_name,
  // Per-question class rank, shown on EVERY card. `topic_analytics.highlights.best_question`
  // only ever covers the top one, so it's just the fallback for a payload that predates
  // per-question `class_rank`.
  classRank: q.class_rank ?? (q.id === bestSubmissionId ? bestQuestionRank : undefined),
});

// ── topic self-view helpers (results-only "topic_analytics" block) ─────────
const TopicDeltaCard = ({
  label,
  tone,
  d,
}: {
  label: string;
  tone: 'good' | 'bad';
  d: CuriosityTopicDelta;
}): JSX.Element => (
  <View
    style={[
      cardStyle({ padding: 12 }),
      styles.topicDeltaCard,
      { backgroundColor: tone === 'good' ? ST.successSoft : ST.warningSoft },
    ]}
  >
    <Eyebrow color={tone === 'good' ? ST.success : ST.warning}>{label}</Eyebrow>
    <Text style={styles.topicDeltaName} numberOfLines={2}>
      {d.topic_name}
    </Text>
    <View style={styles.topicDeltaRow}>
      <Text style={styles.topicDeltaValue}>
        {d.my_avg.toFixed(1)} <Text style={styles.topicDeltaVs}>vs {d.class_avg.toFixed(1)}</Text>
      </Text>
      <View style={styles.topicDeltaBadgeRow}>
        <DeltaArrow value={d.delta} size={10} />
        <Text
          style={[styles.topicDeltaBadgeText, { color: d.delta >= 0 ? ST.success : ST.danger }]}
        >
          {Math.abs(d.delta).toFixed(1)}
        </Text>
      </View>
    </View>
  </View>
);

const TopicHighlightsRow = ({ ta }: { ta: CuriosityTopicAnalytics }): JSX.Element | null => {
  const { strongest_topic, needs_work_topic } = ta.highlights;
  if (!strongest_topic && !needs_work_topic) return null;
  return (
    <View style={styles.topicDeltaGrid}>
      {strongest_topic ? (
        <TopicDeltaCard label="STRONGEST" tone="good" d={strongest_topic} />
      ) : null}
      {needs_work_topic ? (
        <TopicDeltaCard label="NEEDS WORK" tone="bad" d={needs_work_topic} />
      ) : null}
    </View>
  );
};

const TopicCompareRow = ({ t }: { t: CuriosityTopicStat }): JSX.Element => {
  const hasDelta = typeof t.delta_vs_class === 'number';
  const hasClassAvg = typeof t.class_avg_composite === 'number';
  const tone = !hasDelta || (t.delta_vs_class as number) >= 0 ? ST.success : ST.danger;
  const youPct = Math.max(0, Math.min(100, (t.my_avg_composite / 10) * 100));
  const classPct = hasClassAvg
    ? Math.max(0, Math.min(100, ((t.class_avg_composite as number) / 10) * 100))
    : null;
  return (
    <View style={cardStyle()}>
      <View style={styles.topicRowHead}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.topicRowTitle}>{t.topic_name}</Text>
          <View style={styles.topicChipsRow}>
            <Chip bg={T.surfaceAlt} color={T.muted} mono>
              {t.my_questions_count} ASKED
            </Chip>
            <Chip bg={T.surfaceAlt} color={T.muted} mono>
              BLOOM L{t.my_highest_bloom}
            </Chip>
          </View>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.topicRowScore}>
            {t.my_avg_composite.toFixed(1)}
            <Text style={styles.topicRowScoreMax}>/10</Text>
          </Text>
          {hasDelta ? (
            <View style={styles.topicRowDeltaRow}>
              <DeltaArrow value={t.delta_vs_class as number} size={10} />
              <Text style={[styles.topicRowDeltaText, { color: tone }]}>
                {Math.abs(t.delta_vs_class as number).toFixed(1)}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      <View style={styles.compareTrack}>
        <View style={[styles.compareFill, { width: `${youPct}%`, backgroundColor: tone }]} />
        {classPct !== null ? <View style={[styles.compareTick, { left: `${classPct}%` }]} /> : null}
      </View>
      <View style={styles.compareLabels}>
        <Text style={styles.compareLabel}>YOU {t.my_avg_composite.toFixed(1)}</Text>
        <Text style={styles.compareLabel}>
          CLASS {hasClassAvg ? (t.class_avg_composite as number).toFixed(1) : '—'}
        </Text>
      </View>
    </View>
  );
};

const UnexploredRow = ({ t }: { t: CuriosityUnexploredTopic }): JSX.Element => (
  <View style={[cardStyle({ padding: 12 }), styles.unexploredRow]}>
    <View style={styles.unexploredIcon}>
      <Icon.helpCircle size={14} color={T.mutedSoft} />
    </View>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.unexploredName}>{t.topic_name}</Text>
      {t.class_asked_count !== undefined ? (
        <Text style={styles.unexploredSub}>
          {t.class_asked_count === 0
            ? 'Nobody in class asked either'
            : `Class asked ${t.class_asked_count}${
                typeof t.class_avg === 'number' ? ` · Avg ${t.class_avg.toFixed(1)}` : ''
              }`}
        </Text>
      ) : null}
    </View>
    <View style={styles.notExploredBadge}>
      <Text style={styles.notExploredBadgeText}>NOT EXPLORED</Text>
    </View>
  </View>
);

export const ResultsScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const { data: results, isError, error, refetch } = useCuriosityResults(params.assessmentId);

  const [tab, setTab] = useState<Tab>('overview');
  // `undefined` = untouched (see showcaseOpenId/listOpenId below); `null` = explicitly all-closed.
  const [openId, setOpenId] = useState<number | null | undefined>(undefined);
  const [reading, setReading] = useState(false);
  const redirectedRef = useRef(false);
  // All three tabs render inside this one ScrollView, so a tab switch has to reset its offset.
  const scrollRef = useRef<ScrollView | null>(null);

  // 409 "Results are available after you submit." — block the screen and leave
  // the whole assessment flow instead of the global error popup (same pattern
  // as the live call). `getParent()?.goBack()` (not `popToTop()`) returns to
  // wherever the student entered from, not just this module's own first screen.
  useEffect(() => {
    if (isError && !redirectedRef.current) {
      redirectedRef.current = true;
      showToast(typeof error.details === 'string' ? error.details : 'Something went wrong.');
      navigation.getParent()?.goBack();
    }
  }, [isError, error, navigation]);

  if (isError || !results) {
    return <ResultsSkeleton />;
  }

  const ta = results.topic_analytics;
  const asked = results.questions_submitted;
  // Both `null` when `asked` is 0 (e.g. the timer ran out unanswered) —
  // nothing was ever scored, so there's nothing to average.
  const avgScore = results.total_score ?? 0;
  const avgBloom = results.blooms_avg != null ? Math.round(results.blooms_avg) : 0;
  const timeUsed = results.time_elapsed_seconds;
  const questions = results.questions.map((q) =>
    toQuestionResult(q, results.best_submission_id, ta?.highlights.best_question?.class_rank),
  );
  const bestQ = questions.find((q) => q.top) ?? questions[questions.length - 1];
  const best = bestQ?.score ?? 0;
  // The hero average comes from topic_analytics (`overall_composite` — the same number the
  // "vs class" delta is computed against), NOT results.total_score. It's `null` until there's
  // enough data to average (a 0-question attempt), and `topic_analytics` itself is absent until
  // the worker's end-pass runs — in both cases fall back to the plain "AVG SCORE" label rather
  // than printing a fake 0.00.
  const avgComposite = ta?.me.overall_composite ?? null;
  // Overview/Topics showcase the best question EXPANDED; the Questions tab lists every card
  // COLLAPSED until the student opens one. `undefined` = "nothing toggled yet", which is what
  // makes that default-open showcase collapsible on the FIRST tap — a plain `openId ?? bestQ.id`
  // can't express "explicitly closed", so it always re-opened itself and took two taps.
  const showcaseOpenId = openId === undefined ? (bestQ?.id ?? null) : openId;
  const listOpenId = openId ?? null;
  const toggleShowcase = (id: number): void => setOpenId(showcaseOpenId === id ? null : id);
  const toggleInList = (id: number): void => setOpenId(listOpenId === id ? null : id);
  // `class_avg_composite`/`overall_composite` are `null` until there's enough
  // data to average (class-side, or this student's own 0-question attempt).
  const hasClassAvg = typeof ta?.me.class_avg_composite === 'number';
  const overallDelta =
    ta &&
    typeof ta.me.class_avg_composite === 'number' &&
    typeof ta.me.overall_composite === 'number'
      ? ta.me.overall_composite - ta.me.class_avg_composite
      : 0;
  const neverAskedTopic = ta?.unexplored_topics.find((t) => t.class_asked_count === 0);
  const UNTOUCHED_PREVIEW = 4;
  // Switch panels from the top. All three tabs share one ScrollView, so without the reset a
  // switch made from far down a long panel lands mid-way through the next one — which, for a
  // link like "+51 more", reads as "nothing happened".
  const selectTab = (id: Tab): void => {
    setTab(id);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };
  /** Open Topics, whose "Not explored" section lists every untouched topic. */
  const goToTopics = (): void => selectTab('topics');
  const tabs: [Tab, string][] = [
    ['overview', 'Overview'],
    ['questions', `Questions · ${asked}`],
    ...(ta
      ? ([['topics', `Topics · ${ta.me.topics_explored}/${ta.me.topics_covered}`]] as [
          Tab,
          string,
        ][])
      : []),
  ];

  return (
    <View style={styles.screen}>
      <View style={[styles.hero, { paddingTop: insets.top + 14 }]}>
        <HeroBackground />
        <View style={styles.heroTopRow}>
          <Touchable
            accessibilityLabel="Close"
            onPress={() => navigation.getParent()?.goBack()}
            style={styles.iconBtn}
          >
            <Icon.x size={16} color="#fff" />
          </Touchable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.heroTitle}>Results</Text>
            <Text style={styles.heroSub}>
              {results.name} · {fmtDuration(timeUsed)}
            </Text>
          </View>
          <Touchable
            accessibilityLabel="Read the passage again"
            onPress={() => setReading(true)}
            style={styles.readingBtn}
          >
            <Icon.book size={14} color="#fff" />
            <Text style={styles.readingBtnText}>Reading</Text>
          </Touchable>
        </View>
        <View style={styles.heroScoreRow}>
          <Ring
            value={avgScore * 10}
            size={74}
            stroke={8}
            color="#fff"
            track="rgba(255,255,255,0.25)"
          >
            <Text style={styles.ringValue}>{avgScore.toFixed(1)}</Text>
          </Ring>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroEyebrow}>ASSESSMENT SUBMITTED</Text>
            <Text style={styles.heroHeadline}>
              {asked} question{asked !== 1 ? 's' : ''},{' '}
              <Text style={{ fontFamily: FONTS.serifItalic, letterSpacing: 0.3 }}>scored</Text>.
            </Text>
            <Text style={styles.heroMeta}>
              {avgComposite != null ? `AVG ${avgComposite.toFixed(2)}` : 'AVG SCORE'} · BEST{' '}
              {best.toFixed(2)}
            </Text>
          </View>
        </View>
        {ta ? (
          <View style={styles.heroBadgeRow}>
            {hasClassAvg ? (
              <View style={styles.heroBadge}>
                <DeltaArrow value={overallDelta} size={11} color="#fff" />
                <Text style={styles.heroBadgeText}>
                  VS CLASS {overallDelta >= 0 ? '+' : ''}
                  {overallDelta.toFixed(2)}
                </Text>
              </View>
            ) : null}
            <Touchable
              accessibilityLabel="View topic coverage"
              onPress={goToTopics}
              style={styles.heroBadge}
            >
              <Icon.target size={12} color="#fff" />
              <Text style={styles.heroBadgeText}>
                TOPICS {ta.me.topics_explored}/{ta.me.topics_covered}
              </Text>
            </Touchable>
          </View>
        ) : null}
      </View>

      <View style={styles.tabsRow}>
        {tabs.map(([id, label]) => (
          <Touchable
            key={id}
            onPress={() => selectTab(id)}
            style={[styles.tabBtn, tab === id && styles.tabBtnActive]}
          >
            <Text style={[styles.tabLabel, tab === id && styles.tabLabelActive]}>{label}</Text>
          </Touchable>
        ))}
      </View>
      <View style={styles.tabsDivider} />

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
      >
        {tab === 'overview' ? (
          <View style={{ gap: 14 }}>
            {bestQ ? (
              <View
                style={[
                  cardStyle({ backgroundColor: PRIMARY.soft, borderColor: `${PRIMARY.solid}33` }),
                ]}
              >
                <Text style={styles.insightText}>
                  Your sharpest question pulled the curve up — &ldquo;{bestQ.text}&rdquo;
                </Text>
              </View>
            ) : null}
            <View style={styles.statGrid}>
              {[
                [ta ? `${asked}/${ta.me.questions_cap}` : `${asked}`, 'Asked'],
                [best.toFixed(2), 'Best'],
                [avgScore.toFixed(2), 'Avg'],
                [`L${avgBloom}`, 'Bloom'],
                ...(ta
                  ? [
                      [`${ta.me.topics_explored}/${ta.me.topics_covered}`, 'Topics'],
                      ...(typeof ta.me.class_avg_composite === 'number'
                        ? [[ta.me.class_avg_composite.toFixed(2), 'Class avg']]
                        : []),
                    ]
                  : []),
              ].map(([value, label]) => (
                <View
                  key={label}
                  style={[
                    cardStyle({ padding: 12 }),
                    styles.statCell,
                    { width: ta ? '31.5%' : '23%' },
                  ]}
                >
                  <Text style={styles.statValue}>{value}</Text>
                  <Text style={styles.statLabel}>{label}</Text>
                </View>
              ))}
            </View>
            <View style={cardStyle()}>
              <View style={styles.skillHead}>
                <Text style={styles.skillTitle}>Skill breakdown</Text>
                <Text style={styles.skillEyebrow}>· session average</Text>
              </View>
              <View style={{ gap: 12, marginTop: 4 }}>
                <MetricBar label="Relevance" value={results.relevance_avg ?? 0} />
                <MetricBar label="Depth" value={results.depth_avg ?? 0} />
                <BloomDots level={avgBloom} />
              </View>
            </View>
            {ta ? (
              <View style={cardStyle()}>
                <View style={styles.topicCoverHead}>
                  <Text style={styles.skillTitle}>Topic coverage</Text>
                  <Text style={styles.skillEyebrow}>· {ta.me.topics_covered} covered</Text>
                  <View style={{ flex: 1 }} />
                  <Touchable
                    accessibilityLabel="See all topics"
                    onPress={goToTopics}
                    style={styles.seeAllBtn}
                  >
                    <Text style={styles.seeAllText}>See all</Text>
                    <Icon.chevronRight size={13} color={PRIMARY.solid} />
                  </Touchable>
                </View>
                <View style={styles.topicCoverBody}>
                  <Ring
                    value={
                      ta.me.topics_covered > 0
                        ? (ta.me.topics_explored / ta.me.topics_covered) * 100
                        : 0
                    }
                    size={54}
                    stroke={6}
                    color={PRIMARY.solid}
                    track={T.surfaceAlt}
                  >
                    <Text style={styles.topicCoverRingText}>
                      {ta.me.topics_explored}/{ta.me.topics_covered}
                    </Text>
                  </Ring>
                  <Text style={styles.topicCoverText}>
                    You probed {ta.me.topics_explored} of the {ta.me.topics_covered} topics this
                    assessment covers.
                    {ta.unexplored_topics.length > 0 ? (
                      <>
                        {' '}
                        Never touched:{' '}
                        <Text style={styles.topicCoverBold}>
                          {ta.unexplored_topics
                            .slice(0, UNTOUCHED_PREVIEW)
                            .map((t) => t.topic_name)
                            .join(', ')}
                        </Text>
                        {/* The overflow count reads as a link, so it behaves like one: it opens
                            the Topics tab, whose "Not explored" section lists all of them. It was
                            plain bold text before — tapping it did nothing. */}
                        {ta.unexplored_topics.length > UNTOUCHED_PREVIEW ? (
                          <Text
                            accessibilityRole="link"
                            accessibilityLabel={`Show all ${ta.unexplored_topics.length} untouched topics`}
                            onPress={goToTopics}
                            // Keeps RN's default press highlight: an inline link can't be a
                            // `Touchable` (a View isn't inline inside a Text), so that highlight
                            // is the only press feedback available here.
                            style={styles.topicCoverLink}
                          >
                            {' '}
                            +{ta.unexplored_topics.length - UNTOUCHED_PREVIEW} more
                          </Text>
                        ) : null}
                        .
                      </>
                    ) : null}
                  </Text>
                </View>
              </View>
            ) : null}
            {ta ? <TopicHighlightsRow ta={ta} /> : null}
            {bestQ ? (
              <View>
                <Eyebrow style={{ marginBottom: 10 }}>Your best question</Eyebrow>
                <QCard
                  q={bestQ}
                  n={questions.indexOf(bestQ) + 1}
                  coaching
                  open={showcaseOpenId === bestQ.id}
                  onToggle={() => toggleShowcase(bestQ.id)}
                />
              </View>
            ) : null}
            {results.coach_takeaway ? (
              <View style={[cardStyle({ backgroundColor: T.surfaceAlt }), styles.coachRow]}>
                <Icon.sparkles size={15} color={PRIMARY.solid} style={{ marginTop: 2 }} />
                <Text style={styles.coachText}>
                  <Text style={styles.coachBold}>Coach takeaway: </Text>
                  {results.coach_takeaway}
                </Text>
              </View>
            ) : null}
            {/* Faculty feedback is a HUMAN message from the student's teacher, not the AI
                coach line above it. It used to share the coach card's exact styling (same grey
                surfaceAlt card, same muted text) and sat last on a long tab, so students read
                straight past it — reported as "there's no way to see faculty feedback". Tinted
                + bordered so it reads as its own thing. */}
            {results.faculty_feedback ? (
              <View
                style={cardStyle({
                  backgroundColor: PRIMARY.soft,
                  borderColor: PRIMARY.solid,
                })}
              >
                <View style={styles.facultyHead}>
                  <Icon.book size={14} color={PRIMARY.ink} />
                  <Eyebrow color={PRIMARY.ink}>Faculty feedback</Eyebrow>
                </View>
                <Text style={styles.facultyText}>{results.faculty_feedback}</Text>
              </View>
            ) : null}
          </View>
        ) : tab === 'questions' ? (
          <View style={{ gap: 13 }}>
            {questions.map((q, i) => (
              <QCard
                key={q.id}
                q={q}
                n={i + 1}
                coaching
                open={listOpenId === q.id}
                onToggle={() => toggleInList(q.id)}
              />
            ))}
          </View>
        ) : ta ? (
          <View style={{ gap: 14 }}>
            <TopicHighlightsRow ta={ta} />
            {bestQ ? (
              <View>
                <Eyebrow style={{ marginBottom: 10 }}>Your best question</Eyebrow>
                <QCard
                  q={bestQ}
                  n={questions.indexOf(bestQ) + 1}
                  coaching
                  open={showcaseOpenId === bestQ.id}
                  onToggle={() => toggleShowcase(bestQ.id)}
                />
              </View>
            ) : null}
            <View>
              <View style={styles.skillHead}>
                <Text style={styles.skillTitle}>Explored</Text>
                <Text style={styles.skillEyebrow}>
                  · {ta.me.topics_explored} of {ta.me.topics_covered} · YOU VS CLASS
                </Text>
              </View>
              {ta.topics.length > 0 ? (
                <View style={{ gap: 10, marginTop: 10 }}>
                  {ta.topics
                    .filter((t) => t.explored)
                    .map((t) => (
                      <TopicCompareRow key={`${t.topic_type}-${t.topic_id}`} t={t} />
                    ))}
                </View>
              ) : (
                <View style={[cardStyle(), { marginTop: 10 }]}>
                  <Text style={styles.topicsPendingText}>
                    Your per-topic breakdown will appear here once grading finishes.
                  </Text>
                </View>
              )}
            </View>
            {ta.unexplored_topics.length > 0 ? (
              <View>
                <View style={styles.skillHead}>
                  <Text style={styles.skillTitle}>Not explored</Text>
                  <Text style={styles.skillEyebrow}>
                    · {ta.unexplored_topics.length} topic
                    {ta.unexplored_topics.length !== 1 ? 's' : ''} · nothing asked
                  </Text>
                </View>
                <View style={{ gap: 10, marginTop: 10 }}>
                  {ta.unexplored_topics.map((t) => (
                    <UnexploredRow key={`${t.topic_type}-${t.topic_id}`} t={t} />
                  ))}
                </View>
                {neverAskedTopic ? (
                  <View
                    style={[
                      cardStyle({ backgroundColor: T.surfaceAlt }),
                      styles.coachRow,
                      { marginTop: 10 },
                    ]}
                  >
                    <Icon.lightbulb size={14} color={T.muted} style={{ marginTop: 2 }} />
                    <Text style={styles.coachText}>
                      One of these —{' '}
                      <Text style={styles.coachBold}>{neverAskedTopic.topic_name}</Text> — nobody in
                      the class asked about. An easy way to stand out next attempt.
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Touchable
          accessibilityLabel="Done"
          onPress={() => navigation.getParent()?.goBack()}
          style={styles.doneBtn}
        >
          <Text style={styles.doneText}>Done</Text>
          <Icon.check size={15} color="#fff" />
        </Touchable>
      </View>

      <ReadingDrawer open={reading} onClose={() => setReading(false)}>
        <View style={[styles.drawerHead, { paddingTop: insets.top + 14 }]}>
          <View style={styles.drawerIcon}>
            <Icon.book size={16} color={PRIMARY.solid} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.drawerTitle}>The passage</Text>
            <Text style={styles.drawerSub}>{results.name.toUpperCase()}</Text>
          </View>
          <Touchable
            accessibilityLabel="Close"
            onPress={() => setReading(false)}
            style={styles.iconBtnLight}
          >
            <Icon.x size={16} color={T.muted} />
          </Touchable>
        </View>
        {/* Retry refetches the results too — its `reading_url` is presigned and can expire. */}
        <PdfReading url={results.reading_url} onRetry={() => void refetch()} />
      </ReadingDrawer>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  hero: { overflow: 'hidden', paddingBottom: 20, paddingHorizontal: 16 },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { fontFamily: FONTS.serif, fontSize: 15, fontWeight: '700', color: '#fff' },
  heroSub: { fontSize: 10.5, color: 'rgba(255,255,255,0.9)', fontFamily: FONTS.mono },
  readingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  readingBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: '#fff' },
  heroScoreRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  ringValue: { fontSize: 16, fontFamily: FONTS.monoBold, color: '#fff' },
  heroEyebrow: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: 'rgba(255,255,255,0.85)',
    letterSpacing: 0.5,
  },
  heroHeadline: {
    fontFamily: FONTS.serif,
    fontSize: 23,
    color: '#fff',
    letterSpacing: -0.4,
    marginTop: 4,
  },
  heroMeta: {
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.9)',
    marginTop: 5,
    fontFamily: FONTS.mono,
  },
  heroBadgeRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  heroBadgeText: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    color: '#fff',
    letterSpacing: 0.3,
  },
  tabsRow: {
    flexDirection: 'row',
    gap: 3,
    backgroundColor: T.surface,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabBtnActive: { borderBottomColor: PRIMARY.solid },
  tabLabel: { fontSize: 13, color: T.muted, fontFamily: FONTS.sansMedium },
  tabLabelActive: { color: T.ink, fontFamily: FONTS.sansBold },
  tabsDivider: { height: 1, backgroundColor: T.lineSoft },
  body: { padding: 16, paddingBottom: 28 },
  insightText: { fontFamily: FONTS.serif, fontSize: 16, color: T.ink, lineHeight: 22 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statCell: { alignItems: 'center' },
  statValue: { fontSize: 15, fontFamily: FONTS.monoBold, color: T.ink },
  statLabel: {
    fontSize: 8,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    marginTop: 3,
  },
  skillHead: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  skillTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  skillEyebrow: { fontSize: 10.5, color: T.mutedSoft, fontFamily: FONTS.mono },
  topicCoverHead: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  seeAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  seeAllText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: PRIMARY.solid },
  topicCoverBody: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 12 },
  topicCoverRingText: { fontFamily: FONTS.monoBold, fontSize: 12, color: PRIMARY.ink },
  topicCoverText: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 19 },
  topicCoverBold: { fontFamily: FONTS.sansBold, color: T.ink },
  // "+N more" — the accent colour is what tells the student it's tappable (it opens Topics).
  topicCoverLink: { fontFamily: FONTS.sansBold, color: PRIMARY.solid },
  topicDeltaGrid: { flexDirection: 'row', gap: 10 },
  topicDeltaCard: { flex: 1, borderColor: 'transparent' },
  topicDeltaName: {
    fontSize: 13,
    fontFamily: FONTS.sansBold,
    color: T.ink,
    marginTop: 6,
    lineHeight: 17,
  },
  topicDeltaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 9,
  },
  topicDeltaValue: { fontSize: 15, fontFamily: FONTS.monoBold, color: T.ink },
  topicDeltaVs: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  topicDeltaBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  topicDeltaBadgeText: { fontSize: 12, fontFamily: FONTS.monoBold },
  coachRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  coachText: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 19 },
  coachBold: { fontFamily: FONTS.sansBold, color: T.ink },
  facultyHead: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 8 },
  facultyText: { fontSize: 13, color: T.ink, lineHeight: 20 },
  topicsPendingText: { fontSize: 12.5, color: T.muted, lineHeight: 19, textAlign: 'center' },
  topicRowHead: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  topicRowTitle: { fontFamily: FONTS.serif, fontSize: 15, color: T.ink, letterSpacing: -0.1 },
  topicChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  topicRowScore: { fontFamily: FONTS.monoBold, fontSize: 16, color: T.ink },
  topicRowScoreMax: { fontSize: 9, fontFamily: FONTS.mono, color: T.mutedSoft },
  topicRowDeltaRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  topicRowDeltaText: { fontSize: 11.5, fontFamily: FONTS.monoBold },
  compareTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: T.surfaceAlt,
    marginTop: 12,
    overflow: 'visible',
  },
  compareFill: { height: 8, borderRadius: 4 },
  compareTick: {
    position: 'absolute',
    top: -2,
    width: 2,
    height: 12,
    backgroundColor: T.ink,
    borderRadius: 1,
    marginLeft: -1,
  },
  compareLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  compareLabel: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    letterSpacing: 0.3,
  },
  unexploredRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  unexploredIcon: {
    width: 28,
    height: 28,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unexploredName: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  unexploredSub: { fontSize: 11, color: T.muted, marginTop: 3 },
  notExploredBadge: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 999,
    backgroundColor: T.surfaceAlt,
  },
  notExploredBadgeText: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    letterSpacing: 0.3,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  doneBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 48,
    borderRadius: 12,
    backgroundColor: PRIMARY.solid,
  },
  doneText: { fontFamily: FONTS.sansSemibold, fontSize: 14.5, color: '#fff' },
  drawerHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  drawerIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: PRIMARY.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerTitle: { fontFamily: FONTS.serif, fontSize: 16, color: T.ink, letterSpacing: -0.2 },
  drawerSub: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft, letterSpacing: 0.3 },
  iconBtnLight: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
