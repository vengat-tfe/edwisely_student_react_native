// Results phase of the runner — prototype ExamResults: gradient hero (score ring),
// 5 tabs (Overview · Topics · Bloom's · Time · Review) powered entirely by
// GET /adaptive/getQuizAnalysis, plus the catch-up hint from GET /getWeakTopics.
import { memo, useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { isRichContent, RichText } from '@modules/assessments';
import {
  ErrorState,
  Loader,
  prefetchHtmlImageRatios,
  prefetchImageUrl,
  Touchable,
} from '@core/components';

import {
  Bar,
  GhostButton,
  GradientPanel,
  PrimaryButton,
  Ring,
  SecHead,
  StatCells,
} from '../components';
import { QuestionContent } from '../components/QuestionContent';
import { StartConfirmSheet } from '../components/StartConfirmSheet';
import { Icon } from '../Icons';
import { useQuizAnalysis, useWeakTopics } from '../hooks/usePracticeTests';
import {
  BLOOM_META,
  DIFF_META,
  fmtDuration,
  fmtDurationShort,
  FONTS,
  inkOn,
  ST,
  T,
  TONE,
  TONE2,
  type Tone,
} from '../theme';
import {
  selectedIdsOf,
  type QuizAnalysis,
  type ReviewQuestion,
  type SubmissionType,
  type TopicObj,
} from '../types';

type TabKey = 'overview' | 'topics' | 'bloom' | 'time' | 'review';
const TABS: { k: TabKey; l: string }[] = [
  { k: 'overview', l: 'Overview' },
  { k: 'topics', l: 'Topics' },
  { k: 'bloom', l: "Bloom's" },
  { k: 'time', l: 'Time' },
  { k: 'review', l: 'Review' },
];

const stripHtml = (s: string): string =>
  s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();

const reasonText = (type: SubmissionType | null, a: QuizAnalysis): string => {
  if (type === 1) return 'Time limit reached';
  if (type === 4) return 'Auto-submitted';
  if (type === 2) return 'Interrupted';
  return a.review.length >= a.header.total_questions ? 'All questions completed' : 'Ended early';
};

// Proctoring log helpers — chronological events from overview.proctoring.events.
/** "autoSubmitTriggered" → "Auto Submit Triggered" (camelCase → Title Case). */
const humanizeEvent = (code: string): string =>
  code
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (c) => c.toUpperCase())
    .trim();

/** "2024-01-15 16:56:34+05:30" → "16:56:34" (server IST time, straight from the string
 *  so no device-timezone/Intl surprises). */
const eventTime = (stamp: string): string => /(\d{2}:\d{2}:\d{2})/.exec(stamp)?.[1] ?? '';

/** Codes that aren't student violations — hidden from the proctoring log (and its count) so a
 *  clean attempt doesn't read as "1 event":
 *  · monitoringStarted/-Stopped — session-lifecycle markers.
 *  · warningIssued — OUR reaction to a tabHidden that's already listed, so showing it logs the
 *    same incident twice (note the matching timestamps in the log). */
const isNonViolationEvent = (code: string): boolean => /monitoring|warningIssued/i.test(code);

/** Severity → badge colors (LOW green · MEDIUM amber · HIGH/CRITICAL red). */
const SEVERITY: Record<string, { fg: string; bg: string }> = {
  LOW: { fg: ST.success, bg: 'transparent' },
  MEDIUM: { fg: ST.warning, bg: ST.warningSoft },
  HIGH: { fg: ST.danger, bg: ST.dangerSoft },
  CRITICAL: { fg: ST.danger, bg: ST.dangerSoft },
};

// ── Overview ──────────────────────────────────────────────────────────────────
const TREND_H = 72;
const TREND_PAD = 8; // inset so dots at 0%/100% and the first/last point aren't clipped
const DOT_R = 3.5;

const TrendChart = ({ a, tone }: { a: QuizAnalysis; tone: Tone }): JSX.Element => {
  // Measure the real width so we can draw in true pixels — no preserveAspectRatio="none"
  // stretching (which turned the dots into ellipses) and no edge clipping.
  const [w, setW] = useState(0);
  const trend = a.overview.performance_trend;
  const x = (i: number): number =>
    trend.length < 2 ? w / 2 : TREND_PAD + (i / (trend.length - 1)) * (w - 2 * TREND_PAD);
  const y = (v: number): number =>
    TREND_PAD + (1 - Math.min(100, Math.max(0, v)) / 100) * (TREND_H - 2 * TREND_PAD);
  const pts = trend.map((p, i) => `${x(i)},${y(p.cumulative_accuracy)}`).join(' ');
  const baseY = TREND_H - TREND_PAD;
  return (
    <View>
      <View style={{ height: TREND_H }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w > 0 ? (
          <Svg width={w} height={TREND_H}>
            <Line x1={0} y1={baseY} x2={w} y2={baseY} stroke={T.line} strokeWidth={1} />
            {trend.length > 1 ? (
              <Polyline
                points={pts}
                fill="none"
                stroke={tone.solid}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ) : null}
            {trend.map((p, i) => (
              <Circle
                key={i}
                cx={x(i)}
                cy={y(p.cumulative_accuracy)}
                r={DOT_R}
                fill={
                  p.answer_status === 1
                    ? ST.success
                    : p.answer_status === 0
                      ? ST.danger
                      : T.mutedSoft
                }
              />
            ))}
          </Svg>
        ) : null}
      </View>
      <View style={styles.trendAxis}>
        <Text style={styles.trendAxisText}>Q1</Text>
        <Text style={styles.trendAxisText}>Q{trend.length}</Text>
      </View>
    </View>
  );
};

const OverviewTab = ({ a, tone }: { a: QuizAnalysis; tone: Tone }): JSX.Element => {
  const o = a.overview;
  // Drop lifecycle markers (monitoringStarted) first — only real violations belong in the log.
  // Newest first, like the reference (timestamps are fixed-width IST strings, so a plain
  // string compare orders them correctly).
  const events = [...(o.proctoring.events ?? [])]
    .filter((e) => !isNonViolationEvent(e.event_code))
    .sort((x, y) => y.timestamp.localeCompare(x.timestamp));
  const clean = events.length === 0;
  return (
    <View style={{ gap: 14 }}>
      <StatCells
        vSize={16}
        cells={[
          { v: `${o.correct}/${o.total}`, l: 'Correct' },
          { v: `${Math.round(o.accuracy)}%`, l: 'Accuracy' },
          { v: fmtDurationShort(o.avg_time_per_question), l: 'Avg / Q' },
        ]}
      />
      <View style={styles.card}>
        <SecHead label="Performance trend" eyebrow="cumulative accuracy" />
        {o.performance_trend.length === 0 ? (
          <Text style={styles.emptyNote}>Not enough data to show a trend.</Text>
        ) : (
          <TrendChart a={a} tone={tone} />
        )}
      </View>
      <View style={styles.card}>
        <SecHead label="By difficulty" eyebrow="how the test adapted" />
        {o.by_difficulty.length === 0 ? (
          <Text style={styles.emptyNote}>No difficulty breakdown yet.</Text>
        ) : (
          <>
            <View style={{ gap: 11 }}>
              {o.by_difficulty.map((d) => {
                const meta = DIFF_META[d.level] ?? DIFF_META.Medium;
                return (
                  <View key={d.level}>
                    <View style={styles.barHead}>
                      <Text style={[styles.barLabel, { color: meta.tone.ink }]}>{d.level}</Text>
                      <Text style={styles.barMeta}>
                        {d.correct}/{d.total} · {Math.round(d.accuracy)}%
                      </Text>
                    </View>
                    <Bar
                      value={d.accuracy}
                      color={meta.tone.solid}
                      height={7}
                      track={T.surfaceAlt}
                    />
                  </View>
                );
              })}
            </View>
            {o.path.length > 0 ? (
              <View style={styles.pathRow}>
                <Text style={styles.pathLabel}>PATH</Text>
                {o.path.map((ch, i) => {
                  const meta =
                    ch === 'E' ? DIFF_META.Easy : ch === 'H' ? DIFF_META.Hard : DIFF_META.Medium;
                  const status = o.performance_trend[i]?.answer_status;
                  return (
                    <View
                      key={i}
                      style={[
                        styles.pathChip,
                        {
                          backgroundColor: meta.tone.soft,
                          borderColor:
                            status === 1 ? ST.success : status === 0 ? ST.danger : T.line,
                        },
                      ]}
                    >
                      <Text style={[styles.pathChipText, { color: meta.tone.ink }]}>{ch}</Text>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </>
        )}
      </View>
      <View style={styles.card}>
        <View style={styles.proctorHead}>
          <Text style={styles.proctorTitle}>Proctoring log</Text>
          <View style={[styles.proctorCountPill, clean && styles.proctorCountPillClean]}>
            <Text style={[styles.proctorCountText, clean && styles.proctorCountTextClean]}>
              {events.length} event{events.length !== 1 ? 's' : ''}
            </Text>
          </View>
        </View>
        {clean ? (
          <Text style={styles.proctorClean}>No violations recorded during this test.</Text>
        ) : (
          <View style={{ gap: 8 }}>
            {events.map((ev, i) => {
              const sev = SEVERITY[ev.severity] ?? { fg: ST.success, bg: 'transparent' };
              return (
                <View key={i} style={styles.proctorRow}>
                  <View style={[styles.sevBadge, { backgroundColor: sev.bg }]}>
                    <Text style={[styles.sevText, { color: sev.fg }]}>{ev.severity}</Text>
                  </View>
                  <Text style={styles.proctorEvent} numberOfLines={1}>
                    {humanizeEvent(ev.event_code)}
                  </Text>
                  <Text style={styles.proctorTime}>{eventTime(ev.timestamp)}</Text>
                </View>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
};

// ── Topics ────────────────────────────────────────────────────────────────────
const TopicsTab = ({ a, csm }: { a: QuizAnalysis; csm: number }): JSX.Element => {
  const weakQ = useWeakTopics(csm, true);
  const weak = weakQ.data ?? [];
  return (
    <View style={{ gap: 14 }}>
      <View style={styles.card}>
        <SecHead label="Accuracy by topic" eyebrow={`${a.topics.data.length} topics`} />
        <View style={{ gap: 13 }}>
          {a.topics.data.map((t) => {
            const c = t.accuracy >= 75 ? ST.success : t.accuracy >= 50 ? TONE2.solid : ST.danger;
            return (
              <View key={t.topic_id}>
                <View style={styles.barHead}>
                  <Text style={styles.topicName} numberOfLines={2}>
                    {t.topic_name}
                  </Text>
                  <Text style={[styles.topicPct, { color: t.total > 0 ? c : T.mutedSoft }]}>
                    {t.total > 0
                      ? `${t.correct}/${t.total} · ${Math.round(t.accuracy)}%`
                      : 'not served'}
                  </Text>
                </View>
                <Bar value={t.accuracy} color={c} height={7} track={T.surfaceAlt} />
              </View>
            );
          })}
        </View>
        {a.topics.weakest_topic ? (
          <View style={styles.hintBox}>
            <Text style={styles.hintText}>
              💡 Weakest: <Text style={styles.hintStrong}>{a.topics.weakest_topic}</Text>. Consider
              a catch-up track on this topic.
            </Text>
          </View>
        ) : null}
      </View>
      {weak.length > 0 ? (
        <View style={styles.card}>
          <SecHead label="Catch-up picks" eyebrow="for this subject" />
          <View style={styles.weakChips}>
            {weak.map((w) => (
              <View key={w.code} style={styles.weakChip}>
                <Icon.zap size={11} color={TONE2.solid} />
                <Text style={styles.weakChipText} numberOfLines={1}>
                  {w.name}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
};

// ── Bloom's ───────────────────────────────────────────────────────────────────
const BloomTab = ({ a }: { a: QuizAnalysis }): JSX.Element => (
  <View style={{ gap: 14 }}>
    <View style={styles.card}>
      <SecHead label="Bloom's taxonomy" eyebrow="cognitive level" />
      <Text style={styles.bloomDesc}>
        How you performed across levels of thinking — from recalling facts to higher-order
        reasoning.
      </Text>
      {a.blooms.length === 0 ? (
        <Text style={styles.emptyNote}>{"No Bloom's data available for this test."}</Text>
      ) : (
        <View style={{ gap: 14 }}>
          {a.blooms.map((b) => {
            const meta = BLOOM_META[b.blooms_name] ?? { tone: TONE2, hint: '' };
            return (
              <View key={b.blooms_level}>
                <View style={styles.bloomHead}>
                  <Text style={[styles.bloomName, { color: meta.tone.ink }]}>{b.blooms_name}</Text>
                  {meta.hint ? <Text style={styles.bloomHint}>· {meta.hint}</Text> : null}
                  <Text style={[styles.bloomPct, { color: meta.tone.solid }]}>
                    {b.correct} of {b.total} available · {Math.round(b.accuracy)}%
                  </Text>
                </View>
                <Bar value={b.accuracy} color={meta.tone.solid} height={8} track={T.surfaceAlt} />
              </View>
            );
          })}
        </View>
      )}
    </View>
  </View>
);

// ── Time ──────────────────────────────────────────────────────────────────────
const TimeTab = ({ a, tone }: { a: QuizAnalysis; tone: Tone }): JSX.Element => {
  const times = a.time.per_question;
  const slowest = Math.max(1, ...times.map((t) => t.time_spent));
  return (
    <View style={{ gap: 14 }}>
      <StatCells
        // 4-up in the width the other rows give 3 cells, so a notch smaller — fits the widest
        // short duration ("1hr 40m") without truncating on a narrow device.
        vSize={13.5}
        cells={[
          { v: fmtDurationShort(a.time.total), l: 'Total time' },
          { v: fmtDurationShort(a.time.avg_per_question), l: 'Avg / Q' },
          { v: fmtDurationShort(a.time.fastest), l: 'Fastest' },
          { v: fmtDurationShort(a.time.slowest), l: 'Slowest' },
        ]}
      />
      <View style={styles.card}>
        <SecHead label="Time per question" eyebrow={`${fmtDurationShort(a.time.total)} total`} />
        {times.length === 0 ? (
          <Text style={styles.emptyNote}>No per-question time data available.</Text>
        ) : (
          <>
            <View style={styles.timeBars}>
              {times.map((t) => (
                <View key={t.question_number} style={styles.timeBarCol}>
                  <View
                    style={[
                      styles.timeBar,
                      {
                        height: Math.max(5, (t.time_spent / slowest) * 80),
                        backgroundColor:
                          t.answer_status === 1
                            ? tone.solid
                            : t.answer_status === 0
                              ? `${ST.danger}99`
                              : T.mutedSoft,
                      },
                    ]}
                  />
                  <Text style={styles.timeBarNum}>{t.question_number}</Text>
                </View>
              ))}
            </View>
            <View style={styles.timeLegend}>
              <View style={styles.mixLegendItem}>
                <View style={[styles.mixDot, { backgroundColor: tone.solid }]} />
                <Text style={styles.mixLegendText}>Correct</Text>
              </View>
              <View style={styles.mixLegendItem}>
                <View style={[styles.mixDot, { backgroundColor: `${ST.danger}99` }]} />
                <Text style={styles.mixLegendText}>Wrong</Text>
              </View>
            </View>
          </>
        )}
      </View>
    </View>
  );
};

// ── Review ────────────────────────────────────────────────────────────────────
// memo: `open` lives per-card, but any parent re-render (tab switch, refetch) would otherwise
// re-render all 15 cards — re-parsing every expanded question's HTML and remounting its images.
// `r` is a stable object off the query cache and `tone` is a module constant, so a shallow
// compare is enough.
const ReviewCard = memo(function ReviewCard({
  r,
  tone,
  prewarmDelay,
}: {
  r: ReviewQuestion;
  tone: Tone;
  prewarmDelay: number;
}) {
  const [open, setOpen] = useState(false);
  // Keep-alive: once a card's body has mounted it STAYS mounted and is only hidden on collapse
  // (display:'none' drops it from layout, so the collapsed card is still just the header). The
  // expensive work — HTML parse, image decode, the code editor's syntax-highlight mount — happens
  // once; every later open of the same question is instant with no re-cost.
  const [everOpen, setEverOpen] = useState(false);
  // Pre-warm: mount the body (hidden) a staggered beat after the Review tab appears, so the parse
  // is already done before the user taps — this is what removes the FIRST-open delay (the images'
  // bytes are separately prefetched in ReviewTab, so they decode fast once revealed). Staggered by
  // card index so 15 bodies never mount in one frame. Runs off the interaction, on a results
  // screen the user is reading, so it's invisible.
  useEffect(() => {
    const t = setTimeout(() => setEverOpen(true), prewarmDelay);
    return () => clearTimeout(t);
  }, [prewarmDelay]);
  const picked = selectedIdsOf(r.selected_option_id).map((v) => String(v));
  const ok = r.answer_status === 1;
  const skipped = r.answer_status === -1;
  const toggle = (): void => {
    setEverOpen(true);
    setOpen((o) => !o);
  };
  return (
    <View style={[styles.reviewCard, { borderColor: open ? `${tone.solid}55` : T.line }]}>
      <Touchable
        accessibilityLabel={`Question ${r.question_number}`}
        onPress={toggle}
        style={styles.reviewHead}
      >
        <View
          style={[
            styles.reviewStatus,
            { backgroundColor: ok ? ST.successSoft : skipped ? T.surfaceAlt : ST.dangerSoft },
          ]}
        >
          {ok ? (
            <Icon.check size={13} color={ST.success} />
          ) : skipped ? (
            <Icon.chevronRight size={12} color={T.muted} />
          ) : (
            <Icon.x size={12} color={ST.danger} />
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.reviewTitle} numberOfLines={1}>
            Q{r.question_number}. {stripHtml(r.question_text)}
          </Text>
          <Text style={styles.reviewMeta} numberOfLines={1}>
            {r.topic_name} · {r.difficulty_label} · {fmtDurationShort(r.time_spent)}
          </Text>
        </View>
        <Icon.chevronDown
          size={15}
          color={T.muted}
          style={{ transform: [{ rotate: open ? '180deg' : '0deg' }], flexShrink: 0 }}
        />
      </Touchable>
      {everOpen ? (
        <View style={[styles.reviewBody, open ? null : styles.hiddenBody]}>
          {/* QuestionContent covers all three cases — code block, rich HTML, and plain text. The
              plain-text fallback matters: without it a question with no HTML/LaTeX rendered as
              NOTHING here, leaving only the 1-line collapsed title. */}
          <QuestionContent
            value={r.question_text}
            color={T.ink}
            fontSize={13}
            textStyle={styles.reviewQuestionText}
          />
          {r.question_img ? (
            <Image source={{ uri: r.question_img }} style={styles.reviewImg} resizeMode="contain" />
          ) : null}
          {r.field_type === 3 ? (
            <View style={{ gap: 6 }}>
              <View
                style={[
                  styles.reviewOpt,
                  {
                    borderColor: ok ? ST.success : ST.danger,
                    backgroundColor: ok ? ST.successSoft : ST.dangerSoft,
                  },
                ]}
              >
                <Text style={[styles.reviewOptLetter, { color: ok ? ST.success : ST.danger }]}>
                  YOURS
                </Text>
                <Text style={styles.reviewOptText}>
                  {picked.length > 0 ? picked.join(', ') : '—'}
                </Text>
              </View>
              <View
                style={[
                  styles.reviewOpt,
                  { borderColor: ST.success, backgroundColor: ST.successSoft },
                ]}
              >
                <Text style={[styles.reviewOptLetter, { color: ST.success }]}>CORRECT</Text>
                <Text style={styles.reviewOptText}>
                  {r.correct_option_id.map(String).join(', ')}
                </Text>
              </View>
            </View>
          ) : (
            <View style={{ gap: 6 }}>
              {r.options.map((opt, oi) => {
                const isAns = opt.is_answer === 1;
                const isPick = picked.includes(String(opt.option_id));
                return (
                  <View
                    key={opt.option_id}
                    style={[
                      styles.reviewOpt,
                      {
                        borderColor: isAns ? ST.success : isPick ? ST.danger : T.line,
                        backgroundColor: isAns
                          ? ST.successSoft
                          : isPick
                            ? ST.dangerSoft
                            : T.surface,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.reviewOptLetter,
                        { color: isAns ? ST.success : isPick ? ST.danger : T.muted },
                      ]}
                    >
                      {String.fromCharCode(65 + oi)}
                    </Text>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      {isRichContent(opt.option_text) ? (
                        <RichText value={opt.option_text} color={T.ink} fontSize={12.5} />
                      ) : (
                        <Text style={styles.reviewOptText}>{opt.option_text}</Text>
                      )}
                    </View>
                    {isAns ? (
                      <Text style={[styles.reviewBadge, { color: ST.success }]}>CORRECT</Text>
                    ) : null}
                    {isPick && !isAns ? (
                      <Text style={[styles.reviewBadge, { color: ST.danger }]}>YOURS</Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}
          {r.solution ? (
            <View style={styles.solutionBox}>
              {/* Labelled like the web result page (💡 SOLUTION). Without it the block reads as
                  more question body — especially now a code solution renders its own dark panel,
                  which visually swallows the tinted box that used to be the only cue. */}
              <View style={styles.solutionHead}>
                <Icon.bulb size={12} color={TONE.solid} />
                <Text style={styles.solutionLabel}>SOLUTION</Text>
              </View>
              <QuestionContent
                value={r.solution}
                color={T.muted}
                fontSize={12}
                textStyle={styles.solutionText}
              />
            </View>
          ) : null}
          {r.solution_image ? (
            <Image
              source={{ uri: r.solution_image }}
              style={styles.reviewImg}
              resizeMode="contain"
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
});

/** The Review list. Warms every question's image aspect ratios as soon as the tab is shown, so a
 *  card that the user later expands already knows how tall its images are and opens at the right
 *  height instead of settling once the bytes arrive. Runs in an effect (never during layout) and
 *  is a no-op for questions with no images. */
const ReviewTab = ({ review, tone }: { review: ReviewQuestion[]; tone: Tone }): JSX.Element => {
  useEffect(() => {
    for (const r of review) {
      prefetchHtmlImageRatios(r.question_text);
      prefetchHtmlImageRatios(r.solution);
      // The standalone image fields aren't inside the HTML, so warm them directly.
      prefetchImageUrl(r.question_img);
      prefetchImageUrl(r.solution_image);
      for (const o of r.options ?? []) prefetchImageUrl(o.option_img);
    }
  }, [review]);
  return (
    <View style={{ gap: 9 }}>
      {review.map((r, i) => (
        // Stagger the pre-warm by index (120ms apart) so the bodies mount over time, not in one
        // frame. Capped so a long quiz doesn't push the last card's warm-up minutes out.
        <ReviewCard
          key={r.question_id}
          r={r}
          tone={tone}
          prewarmDelay={200 + Math.min(i, 12) * 120}
        />
      ))}
    </View>
  );
};

// ── phase root ────────────────────────────────────────────────────────────────
export const ResultsPhase = ({
  practiceId,
  csm,
  subjectName,
  scopeLabel,
  topics,
  tone,
  submissionType,
  onDone,
  onRetake,
}: {
  practiceId: number;
  csm: number;
  subjectName: string;
  scopeLabel: string;
  topics: TopicObj[];
  tone: Tone;
  submissionType: SubmissionType | null;
  onDone: () => void;
  onRetake: () => void;
}): JSX.Element => {
  const insets = useSafeAreaInsets();
  const analysisQ = useQuizAnalysis(practiceId, true);
  const [tab, setTab] = useState<TabKey>('overview');
  const [retakeAsk, setRetakeAsk] = useState(false);

  const a = analysisQ.data;
  return (
    <View style={styles.flex}>
      <GradientPanel tone={tone} decorSize={180} style={{ paddingTop: insets.top }}>
        <View style={styles.heroInner}>
          <View style={styles.heroRow}>
            <Touchable accessibilityLabel="Close results" onPress={onDone} style={styles.heroClose}>
              <Icon.x size={16} color="#FFFFFF" />
            </Touchable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.heroTitle}>Test complete</Text>
              <Text style={styles.heroSub} numberOfLines={1}>
                {subjectName} · {scopeLabel}
              </Text>
            </View>
          </View>
          {a ? (
            <View style={styles.heroScoreRow}>
              <Ring
                value={a.header.performance}
                size={72}
                stroke={8}
                color="#FFFFFF"
                track="rgba(255,255,255,0.25)"
              >
                <Text style={styles.heroRingText}>{Math.round(a.header.performance)}%</Text>
              </Ring>
              <View style={{ flex: 1 }}>
                <Text style={styles.heroCorrect}>
                  {a.header.correct_questions} / {a.header.total_questions} correct
                </Text>
                <Text style={styles.heroReason}>
                  {reasonText(submissionType, a)} · {fmtDuration(a.header.time_spent)} taken
                </Text>
              </View>
            </View>
          ) : null}
        </View>
      </GradientPanel>

      {analysisQ.isPending || analysisQ.isFetching ? (
        <Loader />
      ) : analysisQ.isError || !a ? (
        <View style={styles.errorWrap}>
          <ErrorState error={analysisQ.error} onRetry={() => void analysisQ.refetch()} />
          <GhostButton label="Done" onPress={onDone} style={{ marginTop: 12 }} />
        </View>
      ) : (
        <>
          <View style={styles.tabStrip}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.tabRow}>
                {TABS.map((t) => {
                  const on = tab === t.k;
                  return (
                    <Touchable
                      key={t.k}
                      accessibilityLabel={t.l}
                      onPress={() => setTab(t.k)}
                      style={[
                        styles.tabBtn,
                        {
                          borderColor: on ? tone.solid : T.line,
                          backgroundColor: on ? tone.solid : T.surface,
                        },
                      ]}
                    >
                      <Text style={[styles.tabText, { color: on ? inkOn(tone.solid) : T.ink }]}>
                        {t.l}
                      </Text>
                    </Touchable>
                  );
                })}
              </View>
            </ScrollView>
          </View>
          <ScrollView
            key={tab}
            contentContainerStyle={[
              styles.tabContent,
              tab === 'review' && a.review.length === 0 ? styles.tabContentCenter : null,
            ]}
            showsVerticalScrollIndicator={false}
          >
            {tab === 'overview' ? <OverviewTab a={a} tone={tone} /> : null}
            {tab === 'topics' ? <TopicsTab a={a} csm={csm} /> : null}
            {tab === 'bloom' ? <BloomTab a={a} /> : null}
            {tab === 'time' ? <TimeTab a={a} tone={tone} /> : null}
            {tab === 'review' ? (
              a.review.length === 0 ? (
                <Text style={styles.emptyNote}>No questions to review.</Text>
              ) : (
                <ReviewTab review={a.review} tone={tone} />
              )
            ) : null}
          </ScrollView>
          <View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
            <GhostButton label="Done" onPress={onDone} style={{ flex: 1 }} />
            <PrimaryButton
              label="Retake"
              onPress={() => setRetakeAsk(true)}
              tone={tone}
              lead={Icon.refresh}
              height={46}
              fontSize={14}
              style={{ flex: 1 }}
            />
          </View>
        </>
      )}

      {retakeAsk ? (
        <StartConfirmSheet
          mode="retake"
          subjectName={subjectName}
          scopeLabel={scopeLabel}
          topicCount={topics.length}
          tone={tone}
          onCancel={() => setRetakeAsk(false)}
          onStart={() => {
            setRetakeAsk(false);
            onRetake();
          }}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  heroInner: { paddingTop: 16, paddingHorizontal: 16, paddingBottom: 18 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  heroClose: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { fontSize: 16, fontFamily: FONTS.serif, color: '#FFFFFF' },
  heroSub: { fontSize: 11, fontFamily: FONTS.mono, color: 'rgba(255,255,255,0.9)' },
  heroScoreRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  heroRingText: { fontSize: 17, fontFamily: FONTS.monoExtraBold, color: '#FFFFFF' },
  heroCorrect: {
    fontSize: 22,
    fontFamily: FONTS.sansExtraBold,
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  heroReason: { fontSize: 12, color: 'rgba(255,255,255,0.92)', marginTop: 3 },
  tabStrip: {
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
    paddingTop: 10,
    paddingBottom: 8,
    paddingHorizontal: 16,
  },
  tabRow: { flexDirection: 'row', gap: 6 },
  tabBtn: {
    height: 32,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold },
  tabContent: { paddingTop: 16, paddingHorizontal: 16, paddingBottom: 28 },
  tabContentCenter: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
  emptyNote: {
    fontSize: 12.5,
    fontFamily: FONTS.sansMedium,
    color: T.muted,
    textAlign: 'center',
    paddingVertical: 18,
  },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  barHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 10,
    marginBottom: 5,
  },
  barLabel: { fontSize: 12.5, fontFamily: FONTS.sansSemibold },
  barMeta: { fontSize: 11, fontFamily: FONTS.mono, color: T.muted },
  trendAxis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  trendAxisText: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
  pathRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 12, flexWrap: 'wrap' },
  pathLabel: { fontSize: 9.5, fontFamily: FONTS.mono, color: T.mutedSoft, marginRight: 3 },
  pathChip: {
    width: 16,
    height: 16,
    borderRadius: 5,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pathChipText: { fontSize: 8.5, fontFamily: FONTS.monoBold },
  proctorHead: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 12 },
  proctorTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  proctorCountPill: {
    backgroundColor: ST.dangerSoft,
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 9,
  },
  proctorCountText: { fontSize: 11, fontFamily: FONTS.monoBold, color: ST.danger },
  proctorCountPillClean: { backgroundColor: ST.successSoft },
  proctorCountTextClean: { color: ST.success },
  proctorClean: { fontSize: 12.5, color: T.muted, lineHeight: 18 },
  proctorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: T.surfaceAlt,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  sevBadge: { borderRadius: 6, paddingVertical: 3, paddingHorizontal: 8 },
  sevText: { fontSize: 10, fontFamily: FONTS.monoBold, letterSpacing: 0.4 },
  proctorEvent: { flex: 1, fontSize: 13, fontFamily: FONTS.sansMedium, color: T.ink },
  proctorTime: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft },
  topicName: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontFamily: FONTS.sansSemibold,
    color: T.ink,
    lineHeight: 18,
  },
  topicPct: { flexShrink: 0, fontSize: 11, fontFamily: FONTS.monoBold },
  hintBox: {
    marginTop: 13,
    backgroundColor: T.surfaceAlt,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  hintText: { fontSize: 12, color: T.muted, lineHeight: 18 },
  hintStrong: { color: T.ink, fontFamily: FONTS.sansBold },
  weakChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  weakChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: TONE2.soft,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 10,
    maxWidth: '100%',
  },
  weakChipText: { fontSize: 11.5, color: TONE2.ink, fontFamily: FONTS.sansMedium, maxWidth: 220 },
  bloomDesc: { fontSize: 12, color: T.muted, lineHeight: 18, marginBottom: 14 },
  bloomHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 5,
    flexWrap: 'wrap',
  },
  bloomName: { fontSize: 13, fontFamily: FONTS.sansBold },
  bloomHint: { fontSize: 10.5, color: T.mutedSoft, flexShrink: 1 },
  bloomPct: { marginLeft: 'auto', fontSize: 11, fontFamily: FONTS.monoBold },
  mixLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  mixDot: { width: 9, height: 9, borderRadius: 2 },
  mixLegendText: { fontSize: 11, color: T.muted, fontFamily: FONTS.mono },
  timeBars: { flexDirection: 'row', alignItems: 'flex-end', gap: 5, height: 96 },
  timeBarCol: { flex: 1, alignItems: 'center', gap: 3, minWidth: 0, justifyContent: 'flex-end' },
  timeBar: { width: '100%', maxWidth: 18, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  timeBarNum: { fontSize: 7.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  timeLegend: { flexDirection: 'row', gap: 14, marginTop: 10 },
  reviewCard: { backgroundColor: T.surface, borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  reviewHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  reviewStatus: {
    width: 24,
    height: 24,
    borderRadius: 7,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewTitle: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
  reviewMeta: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 2 },
  reviewBody: { paddingHorizontal: 14, paddingBottom: 13, gap: 6 },
  // Kept mounted (keep-alive) but removed from layout while collapsed.
  hiddenBody: { display: 'none' },
  // Matches the fontSize the <RichText> branch renders the same question at (13).
  reviewQuestionText: { fontSize: 13, color: T.ink, lineHeight: 20 },
  reviewImg: { width: '100%', height: 140, borderRadius: 9, backgroundColor: T.surfaceAlt },
  reviewOpt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 8,
    paddingHorizontal: 11,
    borderRadius: 9,
    borderWidth: 1,
  },
  reviewOptLetter: { fontSize: 11, fontFamily: FONTS.monoBold },
  reviewOptText: { flex: 1, fontSize: 12.5, color: T.ink },
  reviewBadge: { fontSize: 9, fontFamily: FONTS.monoBold },
  solutionBox: {
    backgroundColor: T.surfaceAlt,
    borderRadius: 9,
    paddingVertical: 9,
    paddingHorizontal: 11,
    marginTop: 2,
  },
  solutionHead: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 6 },
  solutionLabel: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    color: TONE.solid,
    letterSpacing: 0.6,
  },
  solutionText: { fontSize: 12, color: T.muted, lineHeight: 19 },
  errorWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
});
