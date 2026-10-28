// Live survey results — shown once the faculty ends the session. Reads
// getLiveSurveyResult and renders it in the Live Interactive Teaching results layout
// (gradient header, ring hero, Overview / Questions tabs, review cards, fixed CTA),
// with every value taken from that module so both live results pages read alike.
// A survey has no correct answer, so the ring/tiles count answered vs skipped. Each review
// card shows the whole class's responses like web — the same bars / word cloud / answers
// as the live screen, with this student's pick tagged YOU ("You didn't answer this one" /
// "No one answered this question." otherwise). Anonymity hides WHO answered, not the class
// results; only results visibility "Never" hides them (then just the student's own answers).
//
// Every <Text> sets an explicit `fontFamily` (see theme.ts FONTS).
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

import { ErrorState, Loader, Touchable } from '@core/components';
import { selectAuthProfile } from '@modules/auth';
import { ImageViewer, RichText } from '@modules/live-interactive-teaching';
import { useAppSelector } from '@store/hooks';

import { decodeDoc, hasAnswer, needsRichRender, toResultView, type ResultView } from '../answers';
import { IMAGE_MAX_HEIGHT, SurveyResult } from '../components';
import { Icon } from '../Icons';
import { useLiveSurveyResult } from '../hooks/useLiveSurveyResult';
import { SV_EMOJI, SV_LIKERT } from '../scales';
import { liveSurveyApi } from '../services/liveSurveyApi';
import type { SurveyAnswerDoc } from '../services/liveSurveyTypes';
import type { LiveSurveyStackParamList, SurveyAnswer, SurveyTally } from '../types';
import { FONTS, ORANGE, T, inkOn, type Tone } from '../theme';

const tone: Tone = ORANGE;
const letter = (i: number): string => String.fromCharCode(65 + i);

/* ── Live Interactive Teaching building blocks (same values as that module) ── */

function GradientFill({ from, to, id }: { from: string; to: string; id: string }): JSX.Element {
  const [box, setBox] = useState({ w: 0, h: 0 });
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setBox((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
      }}
    >
      {box.w > 0 ? (
        <Svg width={box.w} height={box.h}>
          <Defs>
            <LinearGradient
              id={id}
              x1="0"
              y1="0"
              x2={box.w}
              y2={box.h}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0" stopColor={from} />
              <Stop offset="1" stopColor={to} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={box.w} height={box.h} fill={`url(#${id})`} />
        </Svg>
      ) : null}
    </View>
  );
}

/** Soft tint at the top of the page fading to the page bg by 55%. */
function ScreenWash(): JSX.Element {
  const [box, setBox] = useState({ w: 0, h: 0 });
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setBox((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
      }}
    >
      {box.w > 0 ? (
        <Svg width={box.w} height={box.h}>
          <Defs>
            <LinearGradient
              id="ls-res-wash"
              x1="0"
              y1="0"
              x2="0"
              y2={box.h}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0" stopColor={tone.soft} />
              <Stop offset="0.55" stopColor={T.bg} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={box.w} height={box.h} fill="url(#ls-res-wash)" />
        </Svg>
      ) : null}
    </View>
  );
}

/** Gradient page header with the faint hexagon watermark. */
function ResultsHeader({
  title,
  subtitle,
  onBack,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
}): JSX.Element {
  const insets = useSafeAreaInsets();
  const hex = 130;
  const pts = `${hex * 0.25},${hex * 0.04} ${hex * 0.75},${hex * 0.04} ${hex},${hex * 0.5} ${hex * 0.75},${hex * 0.96} ${hex * 0.25},${hex * 0.96} 0,${hex * 0.5}`;
  return (
    <View style={[s.header, { paddingTop: insets.top + 12 }]}>
      <GradientFill from={tone.solid} to={tone.ink} id="ls-res-head" />
      <View pointerEvents="none" style={s.hex}>
        <Svg width={hex} height={hex}>
          <Polygon points={pts} fill="rgba(255,255,255,0.1)" />
        </Svg>
      </View>
      <View style={s.headerRow}>
        <Touchable accessibilityLabel="Back" onPress={onBack} style={s.backBtn}>
          <Icon.chevronLeft size={17} color="#fff" />
        </Touchable>
        <View style={s.headerText}>
          <Text style={s.headerTitle} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={s.headerSub} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

function Ring({ value, children }: { value: number; children?: ReactNode }): JSX.Element {
  const size = 64;
  const stroke = 7;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const off = c - (Math.min(100, value) / 100) * c;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={s.ringSvg}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.25)"
          strokeWidth={stroke}
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#fff"
          strokeWidth={stroke}
          strokeDasharray={c}
          strokeDashoffset={off}
          strokeLinecap="round"
        />
      </Svg>
      {children}
    </View>
  );
}

type TabKey = 'overview' | 'questions';

function Tabs({
  active,
  onChange,
  count,
}: {
  active: TabKey;
  onChange: (k: TabKey) => void;
  count: number;
}): JSX.Element {
  const tabs: { k: TabKey; label: string; count?: number }[] = [
    { k: 'overview', label: 'Overview' },
    { k: 'questions', label: 'Questions', count },
  ];
  return (
    <View style={s.tabsWrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.tabsRow}
      >
        {tabs.map((t) => {
          const on = active === t.k;
          return (
            <Touchable
              key={t.k}
              accessibilityLabel={t.label}
              onPress={() => onChange(t.k)}
              style={[s.tab, { borderBottomColor: on ? tone.solid : 'transparent' }]}
            >
              <Text
                style={{
                  fontFamily: on ? FONTS.sansBold : FONTS.sansMedium,
                  fontSize: 13,
                  color: on ? tone.ink : T.muted,
                }}
              >
                {t.label}
              </Text>
              {typeof t.count === 'number' ? (
                <View style={[s.tabCount, { backgroundColor: on ? tone.solid : T.surfaceAlt }]}>
                  <Text style={[s.tabCountText, { color: on ? inkOn(tone.solid) : T.mutedSoft }]}>
                    {t.count}
                  </Text>
                </View>
              ) : null}
            </Touchable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/* ── Per-question review card ── */

/** A review card's question text — rendered rich (code / LaTeX / tables / images) when authored
 *  that way, with the same renderer as the live screen; plain text otherwise. */
function QuestionTitle({
  html,
  plain,
  index,
  onImage,
}: {
  html: string;
  plain: string;
  index: number;
  onImage?: (uri: string) => void;
}): JSX.Element {
  return needsRichRender(html) ? (
    <View style={s.revQText}>
      <RichText
        value={html}
        fontSize={12.5}
        onImagePress={onImage}
        maxImageHeight={IMAGE_MAX_HEIGHT}
      />
    </View>
  ) : (
    <Text style={[s.revQ, s.revQText]}>{plain || `Question ${index + 1}`}</Text>
  );
}

/** The answer choices a question offers, with this student's picks and the class share. */
interface Choice {
  key: string | number;
  label: string;
  /** MCQ option body as authored (rendered rich when it carries code / LaTeX / tables / images) */
  html?: string;
  mine: boolean;
  /** class share, 0–100 */
  pct: number;
}

const pctOf = (count: number, total: number): number =>
  total > 0 ? Math.round((count / total) * 100) : 0;

const choicesOf = (v: ResultView): Choice[] | null => {
  const { question: q, mine, tally } = v;
  const total = tally.respondents;
  const at = (i: number): number => tally.dist[i] ?? 0;
  const isMine = (i: number): boolean => (Array.isArray(mine) ? mine.includes(i) : mine === i);
  switch (q.kind) {
    case 'mcq-single':
    case 'mcq-multi':
      return q.options.map((o, i) => ({
        key: o.id,
        label: o.label,
        html: o.html,
        mine: isMine(i),
        pct: pctOf(at(i), total),
      }));
    case 'yes-no':
      return ['Yes', 'No'].map((l, i) => ({
        key: l,
        label: l,
        mine: isMine(i),
        pct: pctOf(at(i), total),
      }));
    case 'likert-5':
      return SV_LIKERT.map((l, i) => ({
        key: l,
        label: l,
        mine: isMine(i),
        pct: pctOf(at(i), total),
      }));
    case 'emoji':
      return SV_EMOJI.map((em, i) => ({
        key: em.l,
        label: `${em.e}  ${em.l}`,
        mine: isMine(i),
        pct: pctOf(at(i), total),
      }));
    case 'rating-5':
      return [5, 4, 3, 2, 1].map((n) => ({
        key: n,
        label: '★'.repeat(n),
        mine: mine === n,
        pct: pctOf(at(n - 1), total),
      }));
    default:
      return null;
  }
};

/** "Your answer: …" text for any kind. */
const answerLabel = (v: ResultView): string => {
  const { question: q, mine } = v;
  if (!hasAnswer(mine)) return 'Not answered';
  const a = mine as Exclude<SurveyAnswer, null>;
  switch (q.kind) {
    case 'mcq-single':
    case 'mcq-multi':
      return (Array.isArray(a) ? a : [a as number])
        .map((i) => q.options[i]?.label)
        .filter(Boolean)
        .join(', ');
    case 'yes-no':
      return a === 0 ? 'Yes' : 'No';
    case 'likert-5':
      return SV_LIKERT[a as number] ?? '';
    case 'emoji': {
      const em = SV_EMOJI[a as number];
      return em ? `${em.e} ${em.l}` : '';
    }
    case 'rating-5':
      return '★'.repeat(a as number);
    default:
      return String(a);
  }
};

/**
 * The results API counts INCLUDE this student, but SurveyResult (shared with the live screen)
 * takes everyone ELSE's tally and adds the student's own pick back as its +1 — so take it out.
 */
const othersTally = (v: ResultView): SurveyTally => {
  const { question: q, mine, tally } = v;
  if (!hasAnswer(mine)) return tally;
  const dist = [...tally.dist];
  const dec = (i: number): void => {
    dist[i] = Math.max(0, (dist[i] ?? 0) - 1);
  };
  if (Array.isArray(mine)) mine.forEach(dec);
  else if (typeof mine === 'number') dec(q.kind === 'rating-5' ? mine - 1 : mine);
  let words = tally.words;
  let samples = tally.samples;
  if (typeof mine === 'string') {
    const key = mine.trim().toLowerCase();
    if (q.kind === 'word-cloud') {
      words = tally.words
        .map((w) => (w.t.trim().toLowerCase() === key ? { ...w, n: w.n - 1 } : w))
        .filter((w) => w.n > 0);
    } else {
      const i = samples.findIndex((t) => t.trim().toLowerCase() === key);
      if (i >= 0) samples = [...samples.slice(0, i), ...samples.slice(i + 1)];
    }
  }
  return { dist, words, samples, respondents: Math.max(0, tally.respondents - 1) };
};

/** Web-style class results for one question: YOU-tagged bars / cloud / answers. */
function ClassReviewCard({
  v,
  index,
  onImage,
}: {
  v: ResultView;
  index: number;
  onImage: (uri: string) => void;
}): JSX.Element {
  const answered = hasAnswer(v.mine);
  const accent = answered ? tone.solid : T.mutedSoft;
  const { question: q } = v;
  return (
    <View style={s.revCard}>
      <View style={[s.revRail, { backgroundColor: accent }]} />
      <View style={s.revHead}>
        <View style={[s.revBadge, { backgroundColor: answered ? tone.soft : T.surfaceAlt }]}>
          {answered ? <Icon.check size={13} color={tone.solid} /> : <View style={s.revDash} />}
        </View>
        <View style={s.revBody}>
          <View style={s.revQRow}>
            <Text style={s.revQNum}>{index + 1}.</Text>
            <QuestionTitle html={q.promptHtml} plain={q.prompt} index={index} onImage={onImage} />
          </View>
          {!answered ? <Text style={s.notAnswered}>You didn&apos;t answer this one</Text> : null}
          <View style={s.classBody}>
            {v.tally.respondents > 0 ? (
              <SurveyResult
                q={q}
                mine={v.mine}
                tone={tone}
                tally={othersTally(v)}
                onImagePress={onImage}
              />
            ) : (
              <Text style={s.noOne}>No one answered this question.</Text>
            )}
          </View>
        </View>
      </View>
    </View>
  );
}

/** Results visibility "Never": only this student's own answers — no class data. */
function ReviewCard({
  v,
  index,
  hideClass,
  onImage,
}: {
  v: ResultView;
  index: number;
  hideClass: boolean;
  onImage: (uri: string) => void;
}): JSX.Element {
  const answered = hasAnswer(v.mine);
  const accent = answered ? tone.solid : T.mutedSoft;
  const choices = choicesOf(v);
  const { question: q, mine, tally } = v;

  // Other students' free answers (word cloud / short text), minus this student's own.
  const own = typeof mine === 'string' ? mine.trim().toLowerCase() : null;
  const otherTexts =
    q.kind === 'word-cloud'
      ? tally.words.filter((w) => w.t.trim().toLowerCase() !== own).map((w) => w.t)
      : q.kind === 'short-text'
        ? tally.samples.filter((t) => t.trim().toLowerCase() !== own)
        : [];

  // NPS: 11 buckets are summarised as the class score instead of listed.
  let npsLine: string | null = null;
  if (q.kind === 'nps') {
    const sum = tally.dist.reduce((x, y) => x + y, 0);
    if (sum > 0) {
      const det = tally.dist.slice(0, 7).reduce((x, y) => x + y, 0);
      const pro = (tally.dist[9] ?? 0) + (tally.dist[10] ?? 0);
      const pas = sum - det - pro;
      npsLine = `Class NPS ${Math.round(((pro - det) / sum) * 100)} · Detractors ${pctOf(det, sum)}% · Passives ${pctOf(pas, sum)}% · Promoters ${pctOf(pro, sum)}%`;
    }
  }

  return (
    <View style={s.revCard}>
      <View style={[s.revRail, { backgroundColor: accent }]} />
      <View style={s.revHead}>
        <View style={[s.revBadge, { backgroundColor: answered ? tone.soft : T.surfaceAlt }]}>
          {answered ? <Icon.check size={13} color={tone.solid} /> : <View style={s.revDash} />}
        </View>
        <View style={s.revBody}>
          <View style={s.revQRow}>
            <Text style={s.revQNum}>{index + 1}.</Text>
            <QuestionTitle html={q.promptHtml} plain={q.prompt} index={index} onImage={onImage} />
          </View>
          <Text style={[s.revAns, { color: accent }]}>
            Your answer: <Text style={s.revAnsStrong}>{answerLabel(v)}</Text>
          </Text>

          {choices ? (
            <View style={s.revOpts}>
              {choices.map((c, ci) => (
                <View
                  key={c.key}
                  style={[
                    s.revOpt,
                    {
                      borderColor: c.mine ? tone.solid : T.line,
                      backgroundColor: c.mine ? tone.soft : T.surface,
                    },
                  ]}
                >
                  <Text style={s.revOptLetter}>{letter(ci)}.</Text>
                  {c.html && needsRichRender(c.html) ? (
                    <View style={s.revOptRich}>
                      <RichText
                        value={c.html}
                        fontSize={12}
                        onImagePress={onImage}
                        maxImageHeight={IMAGE_MAX_HEIGHT}
                      />
                    </View>
                  ) : (
                    <Text style={s.revOptText}>{c.label}</Text>
                  )}
                  {c.mine ? (
                    <Text style={[s.revOptTag, { color: tone.ink }]}>Your answer</Text>
                  ) : null}
                  {hideClass ? null : <Text style={s.revOptPct}>{c.pct}%</Text>}
                </View>
              ))}
            </View>
          ) : null}

          {!hideClass && npsLine ? <Text style={s.classNote}>{npsLine}</Text> : null}

          {!hideClass && otherTexts.length > 0 ? (
            <View style={s.revOpts}>
              <Text style={s.classLabel}>CLASS RESPONSES</Text>
              {otherTexts.map((t, ti) => (
                <View key={`${t}-${ti}`} style={[s.revOpt, s.revOptPlain]}>
                  <Text style={s.revOptText}>{t}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/* ── Screen ── */

export function LiveSurveyResultScreen(): JSX.Element {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { params } = useRoute<RouteProp<LiveSurveyStackParamList, 'LiveSurveyResult'>>();
  const result = useLiveSurveyResult(params.surveyId);
  // Prefer what the backend says over the navigation params: arriving from the activity list
  // ("View Results") passes no params at all, and reading them alone made an anonymous survey
  // look like a named one — which would have shown other people's answers.
  const anonymous = result.data?.anonymous ?? params.anonymous === true;
  // Anonymous still shows the class results (web: "Here's what the class said"); only
  // results visibility "Never" hides them.
  // Anonymous hides the whole class view, not just names — the same rule the Live Interactive
  // Teaching poll already follows ("the answer is counted, results shared by faculty"). Hiding
  // the name is not the same as being unattributable: with a handful of respondents, one visible
  // answer plus your own identifies the author. The student still sees everything they wrote.
  const hideClass = anonymous || (result.data?.reveal_results ?? params.reveal) === 'never';
  const [tab, setTab] = useState<TabKey>('overview');
  // A tapped image in a question or an option, shown full screen — the answering screen
  // has had this since the start; the results page had no way to open one at all.
  const [viewer, setViewer] = useState<string | null>(null);
  const uid = useAppSelector(selectAuthProfile)?.user_id ?? 0;

  // getLiveSurveyResult returns only ONE option in `my_answer` for a multi-select
  // question, so the student's full picks are read back from their own Firestore
  // answer doc (still there right after the session ends).
  const [multiDocs, setMultiDocs] = useState<Record<number, SurveyAnswerDoc>>({});
  const sid = params.sid;
  useEffect(() => {
    const multi = (result.data?.questions ?? []).filter((q) => q.kind === 'mcq-multi');
    if (!sid || !uid || multi.length === 0) return;
    let alive = true;
    void Promise.all(
      multi.map((q) =>
        liveSurveyApi
          .readAnswer(sid, q.id, uid)
          .then((d) => [q.id, d] as const)
          .catch(() => [q.id, null] as const),
      ),
    ).then((pairs) => {
      if (!alive) return;
      const next: Record<number, SurveyAnswerDoc> = {};
      for (const [qid, d] of pairs) if (d) next[qid] = d;
      setMultiDocs(next);
    });
    return () => {
      alive = false;
    };
  }, [result.data, sid, uid]);

  const views = useMemo(
    () =>
      (result.data?.questions ?? [])
        .map(toResultView)
        .filter((v): v is ResultView => v != null)
        .map((v) => {
          const doc = v.question.kind === 'mcq-multi' ? multiDocs[v.question.id] : undefined;
          const picks = doc ? decodeDoc(v.question, doc) : null;
          return picks != null ? { ...v, mine: picks } : v;
        }),
    [result.data, multiDocs],
  );

  // Back exits the whole module (the results replaced the live screen).
  const goHome = (): void =>
    (navigation.getParent() as { goBack: () => void } | undefined)?.goBack();

  const total = views.length;
  const answered = views.filter((v) => hasAnswer(v.mine)).length;
  const skipped = total - answered;
  const pct = total > 0 ? Math.round((answered / total) * 100) : 0;

  return (
    <View style={s.flex}>
      <ScreenWash />
      <ResultsHeader
        title="Live survey results"
        subtitle={result.data?.name || params.name}
        onBack={goHome}
      />

      {result.isError ? (
        <ErrorState error={result.error} onRetry={() => void result.refetch()} />
      ) : result.isPending ? (
        <Loader label="Loading your results…" />
      ) : (
        <View style={s.flex}>
          {/* Hero */}
          <View style={s.heroWrap}>
            <View style={[s.heroCard, { borderColor: `${tone.solid}33` }]}>
              <GradientFill from={tone.solid} to={tone.ink} id="ls-res-hero" />
              <Ring value={pct}>
                <Text style={s.heroRingText}>{pct}%</Text>
              </Ring>
              <View style={s.heroText}>
                <Text style={s.heroCorrect}>
                  {answered}/{total} <Text style={s.heroCorrectSub}>answered</Text>
                </Text>
                <Text style={s.heroMeta}>
                  {skipped} skipped{anonymous ? ' · anonymous' : ''}
                </Text>
              </View>
            </View>
          </View>

          <Tabs active={tab} onChange={setTab} count={total} />

          <ScrollView contentContainerStyle={s.resScroll} showsVerticalScrollIndicator={false}>
            {tab === 'overview' ? (
              <>
                <View
                  style={[
                    s.msgCard,
                    { backgroundColor: tone.soft, borderColor: `${tone.solid}33` },
                  ]}
                >
                  <Text style={[s.msgText, { color: tone.ink }]}>
                    {anonymous
                      ? 'Thanks for sharing your feedback — your responses were recorded anonymously.'
                      : 'Thanks for sharing your feedback — your responses are in.'}
                  </Text>
                </View>
                <View style={s.tileRow}>
                  <View style={s.tile}>
                    <Text style={s.tileLbl}>YOU</Text>
                    <Text style={s.tileNum}>{pct}%</Text>
                  </View>
                  <View style={s.tile}>
                    <Text style={s.tileLbl}>QUESTIONS</Text>
                    <Text style={s.tileNum}>{total}</Text>
                  </View>
                </View>
                <View style={s.tileRow}>
                  <View style={s.tile}>
                    <Text style={s.tileLbl}>ANSWERED</Text>
                    <Text style={s.tileNum}>{answered}</Text>
                  </View>
                  <View style={s.tile}>
                    <Text style={s.tileLbl}>SKIPPED</Text>
                    <Text style={s.tileNum}>{skipped}</Text>
                  </View>
                </View>
              </>
            ) : total > 0 ? (
              <View style={s.revList}>
                {views.map((v, i) =>
                  hideClass ? (
                    <ReviewCard key={v.question.id} v={v} index={i} hideClass onImage={setViewer} />
                  ) : (
                    <ClassReviewCard key={v.question.id} v={v} index={i} onImage={setViewer} />
                  ),
                )}
              </View>
            ) : (
              <Text style={s.emptyReview}>
                Per-question review isn’t available for this session.
              </Text>
            )}
          </ScrollView>
        </View>
      )}

      <View style={[s.footer, { paddingBottom: insets.bottom + 18 }]}>
        <Touchable accessibilityLabel="Back to home" onPress={goHome} style={s.primaryBtn}>
          <Text style={[s.primaryLabel, { color: inkOn(tone.solid) }]}>Back to home</Text>
        </Touchable>
      </View>

      {/* Root-level overlay, matching the answering screen. */}
      {viewer ? <ImageViewer uri={viewer} onClose={() => setViewer(null)} /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: T.bg },

  // header
  header: { paddingHorizontal: 14, paddingBottom: 15, overflow: 'hidden' },
  hex: {
    position: 'absolute',
    top: -34,
    right: -18,
    width: 130,
    height: 130,
    transform: [{ rotate: '12deg' }],
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1, minWidth: 0 },
  headerTitle: {
    fontFamily: FONTS.serif,
    fontSize: 18,
    color: '#fff',
    lineHeight: 21,
    letterSpacing: -0.3,
  },
  headerSub: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 1,
  },

  // tabs
  tabsWrap: { borderBottomWidth: 1, borderBottomColor: T.line, backgroundColor: T.surface },
  tabsRow: { flexDirection: 'row', gap: 2, paddingHorizontal: 10 },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 13,
    borderBottomWidth: 2,
  },
  tabCount: { borderRadius: 999, paddingVertical: 1, paddingHorizontal: 6 },
  tabCountText: { fontFamily: FONTS.monoBold, fontSize: 9.5 },

  // hero
  ringSvg: { position: 'absolute', transform: [{ rotate: '-90deg' }] },
  heroWrap: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12 },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    paddingVertical: 16,
    paddingHorizontal: 18,
  },
  heroText: { flex: 1, minWidth: 0 },
  heroRingText: { fontFamily: FONTS.monoBold, fontSize: 18, color: '#fff' },
  heroCorrect: { fontFamily: FONTS.monoBold, fontSize: 21, color: '#fff', letterSpacing: -0.4 },
  heroCorrectSub: {
    fontFamily: FONTS.sansSemibold,
    fontSize: 12.5,
    color: 'rgba(255,255,255,0.85)',
  },
  heroMeta: {
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.92)',
    marginTop: 3,
  },

  // overview
  resScroll: { padding: 16, paddingBottom: 26, gap: 16 },
  msgCard: { borderWidth: 1, borderRadius: 13, paddingVertical: 13, paddingHorizontal: 15 },
  msgText: { fontFamily: FONTS.sansMedium, fontSize: 13, lineHeight: 19 },
  tileRow: { flexDirection: 'row', gap: 9 },
  tile: {
    flex: 1,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  tileLbl: { fontFamily: FONTS.mono, fontSize: 9, color: T.mutedSoft, letterSpacing: 0.3 },
  tileNum: { fontFamily: FONTS.monoBold, fontSize: 20, color: T.ink, marginTop: 3 },

  // questions
  revList: { gap: 9 },
  // The answered/skipped colour rail is its own absolutely-positioned View, not a coloured
  // `borderLeft`: Android drops a per-side border colour on a rounded card, so the rail never
  // showed there (ISS_011). overflow:hidden clips it to the card's rounded corners on both platforms.
  revCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    overflow: 'hidden',
    paddingVertical: 12,
    paddingLeft: 16,
    paddingRight: 14,
  },
  revRail: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 3 },
  revHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  revBody: { flex: 1, minWidth: 0 },
  revBadge: {
    width: 22,
    height: 22,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  revDash: { width: 9, height: 2, borderRadius: 1, backgroundColor: T.mutedSoft },
  revQRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  revQNum: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: T.ink, lineHeight: 18 },
  revQ: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: T.ink, lineHeight: 18 },
  revQText: { flex: 1, minWidth: 0 },
  revAns: { fontFamily: FONTS.sans, fontSize: 11.5, marginTop: 6, lineHeight: 16 },
  revAnsStrong: { fontFamily: FONTS.sansBold },
  revOpts: { gap: 6, marginTop: 9 },
  revOpt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 9,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  revOptPlain: { borderColor: T.line, backgroundColor: T.surface },
  revOptLetter: { fontFamily: FONTS.monoBold, fontSize: 11, color: T.muted },
  revOptText: { flex: 1, fontFamily: FONTS.sans, fontSize: 12, color: T.ink, lineHeight: 17 },
  revOptRich: { flex: 1, minWidth: 0 },
  revOptTag: { fontFamily: FONTS.sansBold, fontSize: 10, letterSpacing: 0.2 },
  revOptPct: {
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    color: T.muted,
    minWidth: 34,
    textAlign: 'right',
  },
  classLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    color: T.mutedSoft,
    letterSpacing: 0.4,
  },
  classNote: {
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    color: T.muted,
    lineHeight: 16,
    marginTop: 8,
  },
  notAnswered: { fontFamily: FONTS.mono, fontSize: 11.5, color: T.mutedSoft, marginTop: 6 },
  classBody: { marginTop: 12 },
  noOne: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted },
  emptyReview: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.muted,
    textAlign: 'center',
    marginTop: 30,
  },

  // footer CTA
  footer: { paddingHorizontal: 18, paddingTop: 6 },
  primaryBtn: {
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 9,
    paddingHorizontal: 16,
    backgroundColor: tone.solid,
    shadowColor: tone.solid,
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  primaryLabel: { fontFamily: FONTS.sansSemibold, fontSize: 14.5 },
});
