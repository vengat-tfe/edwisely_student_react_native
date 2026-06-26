// Live graded concept check — student (live) runner, 1:1 with the prototype.
// Reached via a push from LessonLobby; runs the live questions then the results
// page. Four question kinds, two reveal modes (after each question / at the end,
// chosen in the lobby), and a 3-tab results page (Overview / Analysis /
// Questions). Back / "Back to home" exit the module to the Dashboard.
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { Touchable } from '@core/components';

import {
  GradientFill,
  LiveProgressBar,
  MovingOn,
  PageHeader,
  PrimaryButton,
  PulseDot,
  Ring,
  Tabs,
  mmss,
} from '../components';
import {
  BLOOM_ORDER,
  LESSON,
  TF,
  gradeLesson,
  lessonAnsLabel,
  lessonCorrectLabel,
} from '../data/liveTeaching';
import { Icon } from '../Icons';
import { FONTS, ORANGE, ST, TEAL, T, accColor, type Tone } from '../theme';
import type {
  LessonAnswer,
  LessonQuestion,
  LessonRevealMode,
  LiveInteractiveTeachingStackParamList,
} from '../types';

type Nav = NativeStackNavigationProp<LiveInteractiveTeachingStackParamList>;
type Phase = 'live' | 'results';
type RTab = 'overview' | 'analysis' | 'questions';

const isBlank = (d: LessonAnswer): boolean =>
  d == null || (Array.isArray(d) && d.length === 0) || (typeof d === 'string' && !d.trim());

const REVEAL_MS = 3500;

/* ════════ Answer input (open question) ════════ */
const LessonAnswerInput = ({
  q,
  draft,
  setDraft,
  tone,
}: {
  q: LessonQuestion;
  draft: LessonAnswer;
  setDraft: (d: LessonAnswer) => void;
  tone: Tone;
}): JSX.Element | null => {
  if (q.kind === 'mcq-single') {
    return (
      <View style={{ gap: 9 }}>
        {(q.options ?? []).map((o, i) => {
          const on = draft === i;
          return (
            <Touchable
              key={i}
              accessibilityLabel={o}
              onPress={() => setDraft(i)}
              style={[
                styles.optRow,
                {
                  borderColor: on ? tone.solid : T.line,
                  backgroundColor: on ? tone.soft : T.surface,
                },
              ]}
            >
              <View style={[styles.radio, { borderColor: on ? tone.solid : T.line }]}>
                {on ? <View style={[styles.radioDot, { backgroundColor: tone.solid }]} /> : null}
              </View>
              <Text
                style={[styles.optText, { fontFamily: on ? FONTS.sansSemibold : FONTS.sansMedium }]}
              >
                {o}
              </Text>
            </Touchable>
          );
        })}
      </View>
    );
  }
  if (q.kind === 'true-false') {
    return (
      <View style={{ flexDirection: 'row', gap: 11 }}>
        {TF.map((o, i) => {
          const on = draft === i;
          return (
            <Touchable
              key={i}
              accessibilityLabel={o}
              onPress={() => setDraft(i)}
              style={[
                styles.yesNo,
                {
                  borderColor: on ? tone.solid : T.line,
                  backgroundColor: on ? tone.soft : T.surface,
                },
              ]}
            >
              <Text style={[styles.yesNoText, { color: on ? tone.ink : T.ink }]}>{o}</Text>
            </Touchable>
          );
        })}
      </View>
    );
  }
  if (q.kind === 'mcq-multi') {
    const arr = Array.isArray(draft) ? draft : [];
    return (
      <View style={{ gap: 9 }}>
        {(q.options ?? []).map((o, i) => {
          const on = arr.includes(i);
          return (
            <Touchable
              key={i}
              accessibilityLabel={o}
              onPress={() => setDraft(on ? arr.filter((x) => x !== i) : [...arr, i])}
              style={[
                styles.optRow,
                {
                  borderColor: on ? tone.solid : T.line,
                  backgroundColor: on ? tone.soft : T.surface,
                },
              ]}
            >
              <View
                style={[
                  styles.checkbox,
                  {
                    borderColor: on ? tone.solid : T.line,
                    backgroundColor: on ? tone.solid : 'transparent',
                  },
                ]}
              >
                {on ? <Icon.check size={13} color="#fff" /> : null}
              </View>
              <Text
                style={[styles.optText, { fontFamily: on ? FONTS.sansSemibold : FONTS.sansMedium }]}
              >
                {o}
              </Text>
            </Touchable>
          );
        })}
      </View>
    );
  }
  if (q.kind === 'numeric') {
    const empty = draft == null || String(draft) === '';
    return (
      <View>
        {/* Centered placeholder behind a transparent input: stays visible until
            the user types, while the empty centered field keeps the caret in the
            CENTRE (a native placeholder on a centered input parks the iOS caret
            off to one side). */}
        <View style={[styles.numWrap, { borderColor: draft ? tone.solid : T.line }]}>
          {empty ? (
            <View pointerEvents="none" style={styles.numPlaceholderWrap}>
              <Text style={styles.numPlaceholder}>Your answer</Text>
            </View>
          ) : null}
          <TextInput
            value={draft == null ? '' : String(draft)}
            onChangeText={(t) => setDraft(t.replace(/[^0-9.-]/g, ''))}
            inputMode="numeric"
            autoFocus
            style={styles.numInput}
          />
        </View>
        <Text style={styles.inputHint}>Enter a number.</Text>
      </View>
    );
  }
  return null;
};

/* ════════ Closed-question review row ════════ */
const ReviewOpt = ({
  label,
  isCorrectOpt,
  isYours,
}: {
  label: string;
  isCorrectOpt: boolean;
  isYours: boolean;
}): JSX.Element => {
  let bd: string = T.line;
  let bg: string = T.surface;
  let tag: string | null = null;
  let icon: JSX.Element | null = null;
  if (isCorrectOpt) {
    bd = ST.success;
    bg = ST.successSoft;
    tag = 'Correct';
    icon = <Icon.check size={13} color={ST.success} />;
  } else if (isYours) {
    bd = ST.danger;
    bg = `${ST.danger}14`;
    tag = 'Your answer';
    icon = <Icon.x size={12} color={ST.danger} />;
  }
  return (
    <View style={[styles.reviewOpt, { borderColor: bd, backgroundColor: bg }]}>
      <View style={{ width: 18, alignItems: 'center' }}>{icon}</View>
      <Text
        style={[
          styles.reviewText,
          { fontFamily: isCorrectOpt || isYours ? FONTS.sansSemibold : FONTS.sansMedium },
        ]}
      >
        {label}
      </Text>
      {tag ? (
        <Text style={[styles.reviewTag, { color: isCorrectOpt ? ST.success : ST.danger }]}>
          {tag}
        </Text>
      ) : null}
    </View>
  );
};

/* ════════ Screen ════════ */
export const LessonScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<LiveInteractiveTeachingStackParamList, 'LessonLive'>>();
  const L = LESSON;
  const tone = TEAL;
  // Reveal mode the faculty chose in the lobby (defaults to the session's).
  const reveal: LessonRevealMode = route.params?.reveal ?? L.revealMode;

  const [phase, setPhase] = useState<Phase>('live');
  const [rtab, setRtab] = useState<RTab>('overview');
  const [qIdx, setQIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, LessonAnswer>>({});
  const [draft, setDraft] = useState<LessonAnswer>(null);
  const [locked, setLocked] = useState(false);
  const [timeLeft, setTimeLeft] = useState(L.questions[0]!.seconds);
  const [transitioning, setTransitioning] = useState(false);
  const [closed, setClosed] = useState(false);

  const q = L.questions[qIdx]!;
  const last = qIdx + 1 >= L.questions.length;
  const correct = gradeLesson(q, answers[q.id] ?? null);
  const canSubmit = !isBlank(draft);

  // Exit the whole module back to the Dashboard — pops the module off the root
  // stack, the same pop transition as the Join Code screen → Dashboard. Used by
  // the header back, the "Back to home" button, and Android hardware back.
  const goHome = useCallback((): void => {
    (navigation.getParent() as { goBack: () => void } | undefined)?.goBack();
  }, [navigation]);

  // ⚠️ PLATFORM: Android-only — route the hardware back button to the Dashboard
  // too (so it never lands on the now-inert wait screen). On iOS BackHandler
  // never fires; swipe-back is disabled for this screen (routes.tsx).
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      goHome();
      return true;
    });
    return () => sub.remove();
  }, [goHome]);

  // Latest snapshot the countdown reads when the timer ends — kept in a ref so
  // per-keystroke draft changes don't restart the 1s tick.
  const latest = useRef({ draft, last, qId: q.id, reveal });
  latest.current = { draft, last, qId: q.id, reveal };

  // countdown — when it hits 0 the question CLOSES (answers stop)
  useEffect(() => {
    if (phase !== 'live' || transitioning || closed) return undefined;
    if (timeLeft <= 0) {
      const { draft: d, last: ls, qId, reveal: rv } = latest.current;
      setAnswers((a) => (qId in a ? a : { ...a, [qId]: d }));
      if (rv === 'immediate') setClosed(true);
      else if (ls) setPhase('results');
      else setTransitioning(true);
      return undefined;
    }
    const t = setTimeout(() => setTimeLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [phase, transitioning, closed, timeLeft]);

  // reveal stage (immediate mode): hold the answer briefly, then move on
  useEffect(() => {
    if (!closed) return undefined;
    const t = setTimeout(() => {
      if (last) setPhase('results');
      else {
        setClosed(false);
        setTransitioning(true);
      }
    }, REVEAL_MS);
    return () => clearTimeout(t);
  }, [closed, last]);

  useEffect(() => {
    if (!transitioning) return undefined;
    const t = setTimeout(() => {
      setQIdx((i) => i + 1);
      setDraft(null);
      setLocked(false);
      setClosed(false);
      setTimeLeft(L.questions[qIdx + 1]!.seconds);
      setTransitioning(false);
    }, 1400);
    return () => clearTimeout(t);
  }, [transitioning, qIdx, L.questions]);

  const submit = (): void => {
    setAnswers((a) => ({ ...a, [q.id]: draft }));
    setLocked(true);
  };

  /* ── Results ── */
  if (phase === 'results') {
    const nCorrect = L.questions.filter((qq) => gradeLesson(qq, answers[qq.id] ?? null)).length;
    const score = L.questions.reduce(
      (s, qq) => s + (gradeLesson(qq, answers[qq.id] ?? null) ? qq.points : 0),
      0,
    );
    const maxScore = L.questions.reduce((s, qq) => s + qq.points, 0);
    const acc = Math.round((nCorrect / L.questions.length) * 100);
    const msg =
      acc >= 80
        ? 'Excellent — you’ve got this unit down.'
        : acc >= 50
          ? 'Solid effort — a couple of topics to revisit.'
          : 'Worth another pass — check the explanations below.';
    const groupBy = (
      key: 'topic' | 'bloom',
      order?: readonly string[],
    ): { k: string; total: number; correct: number }[] => {
      const m: Record<string, { k: string; total: number; correct: number }> = {};
      L.questions.forEach((qq) => {
        const k = qq[key];
        if (!m[k]) m[k] = { k, total: 0, correct: 0 };
        m[k]!.total += 1;
        if (gradeLesson(qq, answers[qq.id] ?? null)) m[k]!.correct += 1;
      });
      const arr = Object.values(m);
      return order ? arr.sort((a, b) => order.indexOf(a.k) - order.indexOf(b.k)) : arr;
    };
    const topics = groupBy('topic');
    const blooms = groupBy('bloom', BLOOM_ORDER);
    const classAvg = 68;
    const weakest = [...topics].sort((a, b) => a.correct / a.total - b.correct / b.total)[0];
    const RTABS = [
      { k: 'overview', label: 'Overview' },
      { k: 'analysis', label: 'Analysis' },
      { k: 'questions', label: 'Questions', count: L.questions.length },
    ];
    const analysisRow = (label: string, c: number, total: number): JSX.Element => {
      const p = Math.round((c / total) * 100);
      const col = accColor(p);
      return (
        <View key={label} style={{ marginBottom: 11 }}>
          <View style={styles.aRowTop}>
            <Text style={styles.aRowLabel}>{label}</Text>
            <Text style={styles.aRowMeta}>
              {c}/{total} · <Text style={{ fontFamily: FONTS.monoBold, color: col }}>{p}%</Text>
            </Text>
          </View>
          <View style={styles.aTrack}>
            <View
              style={{ width: `${p}%`, height: '100%', borderRadius: 999, backgroundColor: col }}
            />
          </View>
        </View>
      );
    };

    return (
      <View style={[styles.flex, { backgroundColor: T.bg }]}>
        <PageHeader
          title="Results"
          subtitle={`${L.title} · ${L.faculty}`}
          onBack={goHome}
          tone={tone}
        />
        {/* persistent score hero */}
        <View style={styles.heroWrap}>
          <View style={styles.heroCard}>
            <GradientFill from={tone.solid} to={tone.ink} />
            <Ring value={acc} size={64} stroke={7} color="#fff" track="rgba(255,255,255,0.25)">
              <Text style={styles.heroRingText}>{acc}%</Text>
            </Ring>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.heroBig}>
                {nCorrect}/{L.questions.length} <Text style={styles.heroBigSub}>correct</Text>
              </Text>
              <Text style={styles.heroSub}>
                {score} of {maxScore} points · +{score} XP
              </Text>
            </View>
          </View>
        </View>
        <Tabs tabs={RTABS} active={rtab} onChange={(k) => setRtab(k as RTab)} tone={tone} />
        <ScrollView
          contentContainerStyle={styles.resultsScroll}
          showsVerticalScrollIndicator={false}
        >
          {rtab === 'overview' ? (
            <>
              <View
                style={[
                  styles.msgCard,
                  { backgroundColor: tone.soft, borderColor: `${tone.solid}33` },
                ]}
              >
                <Text style={[styles.msgText, { color: tone.ink }]}>{msg}</Text>
              </View>
              <View style={styles.cmpGrid}>
                <View style={styles.cmpCard}>
                  <Text style={styles.cmpLabel}>You</Text>
                  <Text style={[styles.cmpNum, { color: T.ink }]}>{acc}%</Text>
                </View>
                <View style={styles.cmpCard}>
                  <Text style={styles.cmpLabel}>Class average</Text>
                  <Text style={[styles.cmpNum, { color: T.muted }]}>{classAvg}%</Text>
                </View>
              </View>
              <View style={styles.cmpLineRow}>
                {acc >= classAvg ? (
                  <>
                    <Icon.arrowUp size={13} color={ST.success} />
                    <Text style={[styles.cmpLineText, { color: ST.success }]}>
                      {acc - classAvg} pts above the class average
                    </Text>
                  </>
                ) : (
                  <>
                    <Icon.arrowDown size={13} color={ST.warning} />
                    <Text style={[styles.cmpLineText, { color: ST.warning }]}>
                      {classAvg - acc} pts below the class average
                    </Text>
                  </>
                )}
              </View>
              {weakest && weakest.correct / weakest.total < 1 ? (
                <View style={styles.focusCard}>
                  <View style={styles.focusIcon}>
                    <Icon.target size={16} color={ORANGE.solid} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.focusTitle}>Focus next on {weakest.k}</Text>
                    <Text style={styles.focusDesc}>
                      Your weakest topic here — {weakest.correct}/{weakest.total} correct.
                    </Text>
                  </View>
                </View>
              ) : null}
            </>
          ) : null}

          {rtab === 'analysis' ? (
            <>
              <View>
                <Text style={styles.secLabel}>Topic analysis</Text>
                <View style={styles.analysisCard}>
                  {topics.map((t) => analysisRow(t.k, t.correct, t.total))}
                </View>
                <Text style={styles.secCaption}>Where you stand on each topic covered.</Text>
              </View>
              <View>
                <Text style={styles.secLabel}>Bloom&apos;s level analysis</Text>
                <View style={styles.analysisCard}>
                  {blooms.map((b) => analysisRow(b.k, b.correct, b.total))}
                </View>
                <Text style={styles.secCaption}>
                  How you did across cognitive levels — recall vs. applying concepts.
                </Text>
              </View>
            </>
          ) : null}

          {rtab === 'questions' ? (
            <View style={{ gap: 9 }}>
              {L.questions.map((qq, i) => {
                const ok = gradeLesson(qq, answers[qq.id] ?? null);
                return (
                  <View key={qq.id} style={styles.qReviewCard}>
                    {/* Filled left stripe (clipped by the card radius) — reliable on
                        Android, where a coloured borderLeft + borderRadius doesn't render. */}
                    <View
                      style={[
                        styles.qReviewStripe,
                        { backgroundColor: ok ? ST.success : ST.danger },
                      ]}
                    />
                    <View style={styles.qReviewBody}>
                      <View
                        style={[
                          styles.qReviewMark,
                          { backgroundColor: ok ? ST.successSoft : `${ST.danger}1A` },
                        ]}
                      >
                        {ok ? (
                          <Icon.check size={13} color={ST.success} />
                        ) : (
                          <Icon.x size={12} color={ST.danger} />
                        )}
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={styles.qReviewTags}>
                          <View style={[styles.tag, { backgroundColor: TEAL.soft }]}>
                            <Text style={[styles.tagText, { color: TEAL.ink }]}>{qq.topic}</Text>
                          </View>
                          <View style={[styles.tag, { backgroundColor: ORANGE.soft }]}>
                            <Text style={[styles.tagText, { color: ORANGE.ink }]}>{qq.bloom}</Text>
                          </View>
                        </View>
                        <Text style={styles.qReviewPrompt}>
                          {i + 1}. {qq.prompt}
                        </Text>
                        <Text style={[styles.qReviewAns, { color: ok ? ST.success : ST.danger }]}>
                          Your answer:{' '}
                          <Text style={{ fontFamily: FONTS.sansBold }}>
                            {lessonAnsLabel(qq, answers[qq.id] ?? null)}
                          </Text>
                        </Text>
                        {!ok ? (
                          <Text style={[styles.qReviewAns, { color: ST.success }]}>
                            Correct:{' '}
                            <Text style={{ fontFamily: FONTS.sansBold }}>
                              {lessonCorrectLabel(qq)}
                            </Text>
                          </Text>
                        ) : null}
                        <Text style={styles.qReviewExplain}>{qq.explain}</Text>
                      </View>
                      <Text style={[styles.qReviewPts, { color: ok ? ST.success : T.mutedSoft }]}>
                        {ok ? `+${qq.points}` : '0'}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : null}

          <PrimaryButton
            label="Back to home"
            tone={tone}
            trailingIcon
            onPress={goHome}
            height={46}
            style={{ marginTop: 16 }}
          />
        </ScrollView>
      </View>
    );
  }

  /* ── Live ── */
  return (
    <View style={[styles.flex, { backgroundColor: T.bg }]}>
      <PageHeader
        title={L.title}
        subtitle={`${L.faculty} · ${L.course}`}
        onBack={goHome}
        tone={tone}
        right={
          <View style={styles.headerBadge}>
            <Icon.target size={11} color="#fff" />
            <Text style={styles.headerBadgeText}>Graded</Text>
          </View>
        }
      />
      <LiveProgressBar qIdx={qIdx} total={L.questions.length} timeLeft={timeLeft} tone={tone} />

      {transitioning ? (
        <MovingOn faculty={L.faculty} nextNum={qIdx + 2} total={L.questions.length} tone={tone} />
      ) : (
        <KeyboardAwareScrollView
          bottomOffset={24}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.liveContent}
        >
          <View style={styles.pointsBadge}>
            <Icon.zap size={11} color={ORANGE.ink} />
            <Text style={styles.pointsText}>{q.points} points</Text>
          </View>
          <Text style={styles.prompt}>{q.prompt}</Text>

          {/* Answering — open question */}
          {!locked && !closed ? (
            <>
              <LessonAnswerInput q={q} draft={draft} setDraft={setDraft} tone={tone} />
              <PrimaryButton
                label="Submit answer"
                tone={tone}
                trailingIcon
                disabled={!canSubmit}
                onPress={submit}
                height={46}
                style={{ marginTop: 22 }}
              />
              <Text style={styles.autoLock}>Locks automatically when the timer ends.</Text>
            </>
          ) : null}

          {/* Locked but question still open — never reveal yet */}
          {locked && !closed ? (
            <View>
              <View style={styles.lockedPill}>
                <Icon.check size={14} color={ST.success} />
                <Text style={styles.lockedPillText}>Answer locked in</Text>
              </View>
              <View style={styles.waitCard}>
                <View style={styles.waitIcon}>
                  <Icon.clock size={18} color={T.mutedSoft} />
                </View>
                <Text style={styles.waitCardTitle}>
                  {reveal === 'immediate'
                    ? 'Hang tight — the class is still answering'
                    : 'Scores revealed at the end'}
                </Text>
                <Text style={styles.waitCardDesc}>
                  {reveal === 'immediate'
                    ? 'The correct answer appears when the timer ends, so nobody sees it early.'
                    : `${L.faculty} is showing all answers and your score on the results page once the class finishes.`}
                </Text>
              </View>
              <View style={styles.nextRow}>
                <PulseDot size={7} color={tone.solid} />
                <Text style={styles.nextText}>
                  Question closes in {mmss(timeLeft)} · {L.faculty} sets the pace
                </Text>
              </View>
            </View>
          ) : null}

          {/* Question closed — reveal the answer (immediate mode) */}
          {closed ? (
            <View>
              <View
                style={[
                  styles.resultPill,
                  { backgroundColor: correct ? ST.successSoft : `${ST.danger}14` },
                ]}
              >
                {correct ? (
                  <Icon.check size={15} color={ST.success} />
                ) : (
                  <Icon.x size={14} color={ST.danger} />
                )}
                <Text style={[styles.resultPillText, { color: correct ? ST.success : ST.danger }]}>
                  {correct ? `Correct · +${q.points}` : 'Not quite'}
                </Text>
              </View>

              {q.kind === 'mcq-single' || q.kind === 'true-false' ? (
                <View style={{ gap: 8 }}>
                  {(q.kind === 'true-false' ? [...TF] : (q.options ?? [])).map((o, i) => (
                    <ReviewOpt
                      key={i}
                      label={o}
                      isCorrectOpt={i === (q.correct as number)}
                      isYours={answers[q.id] === i && i !== (q.correct as number)}
                    />
                  ))}
                </View>
              ) : null}

              {q.kind === 'mcq-multi' ? (
                <View style={{ gap: 8 }}>
                  {(q.options ?? []).map((o, i) => (
                    <ReviewOpt
                      key={i}
                      label={o}
                      isCorrectOpt={(q.correct as number[]).includes(i)}
                      isYours={
                        (Array.isArray(answers[q.id]) ? (answers[q.id] as number[]) : []).includes(
                          i,
                        ) && !(q.correct as number[]).includes(i)
                      }
                    />
                  ))}
                </View>
              ) : null}

              {q.kind === 'numeric' ? (
                <View style={{ flexDirection: 'row', gap: 9 }}>
                  <View
                    style={[
                      styles.numBox,
                      {
                        borderColor: correct ? ST.success : ST.danger,
                        backgroundColor: correct ? ST.successSoft : `${ST.danger}14`,
                      },
                    ]}
                  >
                    <Text style={styles.numBoxLabel}>YOUR ANSWER</Text>
                    <Text style={[styles.numBoxVal, { color: T.ink }]}>
                      {lessonAnsLabel(q, answers[q.id] ?? null)}
                    </Text>
                  </View>
                  {!correct ? (
                    <View
                      style={[
                        styles.numBox,
                        { borderColor: ST.success, backgroundColor: ST.successSoft },
                      ]}
                    >
                      <Text style={styles.numBoxLabel}>CORRECT</Text>
                      <Text style={[styles.numBoxVal, { color: ST.success }]}>{q.answer}</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}

              <View
                style={[
                  styles.whyCard,
                  { backgroundColor: tone.soft, borderColor: `${tone.solid}33` },
                ]}
              >
                <Text style={styles.whyText}>
                  <Text style={{ fontFamily: FONTS.sansBold, color: tone.ink }}>Why: </Text>
                  {q.explain}
                </Text>
              </View>
              <View style={styles.nextRow}>
                <PulseDot size={7} color={tone.solid} />
                <Text style={styles.nextText}>
                  Question closed · {last ? 'wrapping up' : `${L.faculty} is moving on`}…
                </Text>
              </View>
            </View>
          ) : null}
        </KeyboardAwareScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // lobby
  lobbyScroll: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 24,
  },
  lobbyTitle: {
    fontFamily: FONTS.serif,
    fontSize: 26,
    color: T.ink,
    letterSpacing: -0.3,
    marginTop: 18,
    textAlign: 'center',
  },
  lobbyDesc: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.muted,
    marginTop: 6,
    lineHeight: 19.5,
    maxWidth: 290,
    textAlign: 'center',
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 16,
    justifyContent: 'center',
  },
  revealCard: {
    marginTop: 20,
    width: '100%',
    maxWidth: 300,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  revealHead: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: T.muted,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  revealOpt: {
    flex: 1,
    borderWidth: 1.5,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  revealHint: { fontFamily: FONTS.sans, fontSize: 10, color: T.mutedSoft, marginTop: 7 },
  waitRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 22 },
  waitText: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted },
  // header badge
  headerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  headerBadgeText: { fontFamily: FONTS.monoBold, fontSize: 10.5, color: '#fff' },
  // live content
  liveContent: { padding: 16, paddingTop: 18, paddingBottom: 26 },
  pointsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: ORANGE.soft,
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: 999,
    marginBottom: 10,
  },
  pointsText: { fontFamily: FONTS.monoBold, fontSize: 10, color: ORANGE.ink },
  prompt: {
    fontFamily: FONTS.sansBold,
    fontSize: 18,
    color: T.ink,
    lineHeight: 24,
    letterSpacing: -0.2,
    marginBottom: 18,
  },
  autoLock: {
    fontFamily: FONTS.sans,
    fontSize: 11,
    color: T.mutedSoft,
    textAlign: 'center',
    marginTop: 10,
  },
  // options
  optRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 14,
    paddingHorizontal: 15,
    borderRadius: 13,
    borderWidth: 1.5,
  },
  optText: { fontSize: 14, color: T.ink, flex: 1 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yesNo: {
    flex: 1,
    paddingVertical: 20,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yesNoText: { fontFamily: FONTS.sansBold, fontSize: 16 },
  numWrap: {
    position: 'relative',
    borderWidth: 1.5,
    borderRadius: 13,
    backgroundColor: T.surface,
  },
  numInput: {
    paddingVertical: 15,
    paddingHorizontal: 16,
    fontFamily: FONTS.monoBold,
    fontSize: 22,
    color: T.ink,
    backgroundColor: 'transparent',
    textAlign: 'center',
  },
  numPlaceholderWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numPlaceholder: { fontFamily: FONTS.monoBold, fontSize: 22, color: T.mutedSoft },
  inputHint: {
    fontFamily: FONTS.sans,
    fontSize: 11,
    color: T.mutedSoft,
    textAlign: 'center',
    marginTop: 7,
  },
  // locked open
  lockedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    alignSelf: 'flex-start',
    backgroundColor: ST.successSoft,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
    marginBottom: 16,
  },
  lockedPillText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: ST.success },
  waitCard: {
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 22,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  waitIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  waitCardTitle: {
    fontFamily: FONTS.sansSemibold,
    fontSize: 13.5,
    color: T.ink,
    textAlign: 'center',
  },
  waitCardDesc: {
    fontFamily: FONTS.sans,
    fontSize: 12,
    color: T.muted,
    marginTop: 4,
    lineHeight: 18,
    textAlign: 'center',
  },
  nextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
  },
  nextText: { fontFamily: FONTS.sans, fontSize: 12, color: T.mutedSoft, textAlign: 'center' },
  // closed reveal
  resultPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 999,
    marginBottom: 14,
  },
  resultPillText: { fontFamily: FONTS.sansBold, fontSize: 13 },
  reviewOpt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 13,
    borderRadius: 11,
    borderWidth: 1.5,
  },
  reviewText: { flex: 1, fontSize: 13.5, color: T.ink },
  reviewTag: { fontFamily: FONTS.monoBold, fontSize: 8.5, textTransform: 'uppercase' },
  numBox: {
    flex: 1,
    paddingVertical: 11,
    paddingHorizontal: 13,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  numBoxLabel: { fontFamily: FONTS.mono, fontSize: 9, color: T.mutedSoft },
  numBoxVal: { fontFamily: FONTS.monoBold, fontSize: 18, marginTop: 2 },
  whyCard: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginTop: 12,
  },
  whyText: { fontFamily: FONTS.sans, fontSize: 12, color: T.muted, lineHeight: 18.5 },
  // results hero
  heroWrap: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12 },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    borderRadius: 16,
    overflow: 'hidden',
    paddingVertical: 16,
    paddingHorizontal: 18,
  },
  heroRingText: { fontFamily: FONTS.monoBold, fontSize: 18, color: '#fff' },
  heroBig: { fontFamily: FONTS.monoBold, fontSize: 21, color: '#fff', letterSpacing: -0.4 },
  heroBigSub: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: 'rgba(255,255,255,0.85)' },
  heroSub: {
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.92)',
    marginTop: 3,
  },
  // results scroll
  resultsScroll: { padding: 16, paddingBottom: 26, gap: 16 },
  msgCard: { borderWidth: 1, borderRadius: 13, paddingVertical: 13, paddingHorizontal: 15 },
  msgText: { fontFamily: FONTS.sansMedium, fontSize: 13, lineHeight: 19 },
  cmpGrid: { flexDirection: 'row', gap: 9 },
  cmpCard: {
    flex: 1,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  cmpLabel: {
    fontFamily: FONTS.mono,
    fontSize: 9,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  cmpNum: { fontFamily: FONTS.monoBold, fontSize: 20, marginTop: 3 },
  cmpLineRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 2 },
  cmpLineText: { fontFamily: FONTS.sansSemibold, fontSize: 12 },
  focusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    paddingVertical: 13,
    paddingHorizontal: 15,
  },
  focusIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: ORANGE.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusTitle: { fontFamily: FONTS.sansBold, fontSize: 12.5, color: T.ink },
  focusDesc: { fontFamily: FONTS.sans, fontSize: 11.5, color: T.muted, marginTop: 1 },
  // analysis
  secLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: T.muted,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginBottom: 9,
  },
  secCaption: {
    fontFamily: FONTS.sans,
    fontSize: 10.5,
    color: T.mutedSoft,
    marginTop: 7,
    paddingLeft: 2,
  },
  analysisCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingTop: 14,
    paddingHorizontal: 15,
    paddingBottom: 4,
  },
  aRowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 5,
  },
  aRowLabel: { fontFamily: FONTS.sansMedium, fontSize: 12.5, color: T.ink },
  aRowMeta: { fontFamily: FONTS.mono, fontSize: 11, color: T.muted },
  aTrack: { height: 7, backgroundColor: T.surfaceAlt, borderRadius: 999, overflow: 'hidden' },
  // questions review — "background-as-border": the card bg (T.line) shows as the
  // 1px outline on the three non-stripe sides (the body is inset 1px there); the
  // 3px coloured stripe is flush on the left and rounds into the corners. No
  // borders, so it renders identically on Android (a coloured borderLeft +
  // borderRadius does not).
  qReviewCard: {
    flexDirection: 'row',
    backgroundColor: T.line,
    borderRadius: 12,
    overflow: 'hidden',
  },
  qReviewStripe: { width: 3 },
  qReviewBody: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: T.surface,
    marginTop: 1,
    marginBottom: 1,
    marginRight: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  qReviewMark: {
    width: 22,
    height: 22,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qReviewTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 5 },
  tag: { paddingVertical: 2, paddingHorizontal: 7, borderRadius: 5 },
  tagText: { fontFamily: FONTS.monoBold, fontSize: 8.5 },
  qReviewPrompt: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: T.ink, lineHeight: 17.5 },
  qReviewAns: { fontFamily: FONTS.sans, fontSize: 11.5, marginTop: 4 },
  qReviewExplain: {
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    color: T.muted,
    lineHeight: 17,
    marginTop: 6,
    backgroundColor: T.surfaceAlt,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  qReviewPts: { fontFamily: FONTS.monoBold, fontSize: 10 },
});
