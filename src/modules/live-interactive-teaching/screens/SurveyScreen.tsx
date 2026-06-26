// Live survey — student answering (live) runner, 1:1 with the prototype.
// Reached via a push from SurveyLobby; runs the live questions then the "done"
// screen. Nine question kinds, a single per-question countdown, answers lock on
// submit OR when the timer ends, and live class results after each lock (unless
// the question hides results). Back / "Back to home" exit the module to the
// Dashboard (same pop transition as the Join Code screen → Dashboard).
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { Touchable } from '@core/components';

import {
  LiveProgressBar,
  MovingOn,
  PageHeader,
  PrimaryButton,
  PulseDot,
  ScreenWash,
  mmss,
} from '../components';
import { EMOJI_SCALE, LIKERT, SURVEY } from '../data/liveTeaching';
import { Icon } from '../Icons';
import { FONTS, ORANGE, ST, TEAL, T, type Tone } from '../theme';
import type { LiveInteractiveTeachingStackParamList, SurveyAnswer, SurveyQuestion } from '../types';

type Nav = NativeStackNavigationProp<LiveInteractiveTeachingStackParamList>;
type Phase = 'live' | 'done';

const isBlank = (d: SurveyAnswer): boolean =>
  d == null || (Array.isArray(d) && d.length === 0) || (typeof d === 'string' && !d.trim());

/* ════════ Live class-results renderer ════════ */
const ResultBar = ({
  label,
  count,
  total,
  hot,
  tone,
}: {
  label: string;
  count: number;
  total: number;
  hot: boolean;
  tone: Tone;
}): JSX.Element => {
  const pct = Math.round((count / total) * 100);
  return (
    <View style={{ marginBottom: 7 }}>
      <View style={styles.resTop}>
        <View style={styles.row5}>
          <Text style={[styles.resLabel, { fontFamily: hot ? FONTS.sansBold : FONTS.sansMedium }]}>
            {label}
          </Text>
          {hot ? (
            <View style={[styles.youTag, { backgroundColor: tone.soft }]}>
              <Text style={[styles.youTagText, { color: tone.ink }]}>YOU</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.resPct}>{pct}%</Text>
      </View>
      <View style={styles.resTrack}>
        <View
          style={{
            width: `${pct}%`,
            height: '100%',
            borderRadius: 999,
            backgroundColor: hot ? tone.solid : `${tone.solid}66`,
          }}
        />
      </View>
    </View>
  );
};

const SurveyResult = ({
  q,
  mine,
  tone,
}: {
  q: SurveyQuestion;
  mine: SurveyAnswer;
  tone: Tone;
}): JSX.Element | null => {
  const dist = q.dist ?? [];
  const total = dist.reduce((a, b) => a + b, 0) + 1; // +1 = the student
  const isHot = (i: number): boolean => (Array.isArray(mine) ? mine.includes(i) : mine === i);

  if (q.kind === 'mcq-single' || q.kind === 'mcq-multi') {
    return (
      <View>
        {(q.options ?? []).map((o, i) => (
          <ResultBar
            key={i}
            label={o}
            total={total}
            count={(dist[i] ?? 0) + (isHot(i) ? 1 : 0)}
            hot={isHot(i)}
            tone={tone}
          />
        ))}
      </View>
    );
  }
  if (q.kind === 'yes-no') {
    return (
      <View>
        {['Yes', 'No'].map((o, i) => (
          <ResultBar
            key={i}
            label={o}
            total={total}
            count={(dist[i] ?? 0) + (mine === i ? 1 : 0)}
            hot={mine === i}
            tone={tone}
          />
        ))}
      </View>
    );
  }
  if (q.kind === 'likert-5') {
    return (
      <View>
        {LIKERT.map((o, i) => (
          <ResultBar
            key={i}
            label={o}
            total={total}
            count={(dist[i] ?? 0) + (mine === i ? 1 : 0)}
            hot={mine === i}
            tone={tone}
          />
        ))}
      </View>
    );
  }
  if (q.kind === 'rating-5') {
    const d = dist.map((x, i) => x + (mine === i + 1 ? 1 : 0));
    const sum = d.reduce((a, b) => a + b, 0);
    const avg = (d.reduce((a, b, i) => a + b * (i + 1), 0) / sum).toFixed(1);
    return (
      <View>
        <View style={styles.avgRow}>
          <Text style={styles.avgNum}>{avg}</Text>
          <Text style={styles.avgUnit}>avg · {total} responses</Text>
        </View>
        {[5, 4, 3, 2, 1].map((n) => (
          <ResultBar
            key={n}
            label={'★'.repeat(n)}
            total={total}
            count={d[n - 1] ?? 0}
            hot={mine === n}
            tone={tone}
          />
        ))}
      </View>
    );
  }
  if (q.kind === 'emoji') {
    return (
      <View style={styles.emojiResRow}>
        {EMOJI_SCALE.map((em, i) => {
          const c = (dist[i] ?? 0) + (mine === i ? 1 : 0);
          const pct = Math.round((c / total) * 100);
          const on = mine === i;
          return (
            <View key={i} style={{ flex: 1, alignItems: 'center' }}>
              <Text style={{ fontSize: 22, opacity: on ? 1 : 0.55 }}>{em.e}</Text>
              <Text
                style={{
                  fontFamily: on ? FONTS.monoBold : FONTS.monoMedium,
                  fontSize: 11,
                  color: on ? tone.ink : T.muted,
                  marginTop: 2,
                }}
              >
                {pct}%
              </Text>
            </View>
          );
        })}
      </View>
    );
  }
  if (q.kind === 'nps') {
    const d = dist.map((x, i) => x + (mine === i ? 1 : 0));
    const sum = d.reduce((a, b) => a + b, 0) || 1;
    const det = d.slice(0, 7).reduce((a, b) => a + b, 0);
    const pas = (d[7] ?? 0) + (d[8] ?? 0);
    const pro = (d[9] ?? 0) + (d[10] ?? 0);
    const score = Math.round((pro / sum - det / sum) * 100);
    return (
      <View>
        <View style={styles.avgRow}>
          <Text style={styles.avgNum}>{score}</Text>
          <Text style={styles.avgUnit}>NPS · {sum} responses</Text>
        </View>
        <View style={styles.npsBar}>
          <View style={{ width: `${(det / sum) * 100}%`, backgroundColor: ST.danger }} />
          <View style={{ width: `${(pas / sum) * 100}%`, backgroundColor: ST.warning }} />
          <View style={{ width: `${(pro / sum) * 100}%`, backgroundColor: ST.success }} />
        </View>
        <View style={styles.npsLegend}>
          <Text style={styles.npsLegendText}>Detractors {Math.round((det / sum) * 100)}%</Text>
          <Text style={styles.npsLegendText}>Passives {Math.round((pas / sum) * 100)}%</Text>
          <Text style={styles.npsLegendText}>Promoters {Math.round((pro / sum) * 100)}%</Text>
        </View>
      </View>
    );
  }
  if (q.kind === 'word-cloud') {
    const words = (q.words ?? []).map((w) => ({ ...w }));
    if (typeof mine === 'string' && mine.trim()) {
      const ex = words.find((w) => w.t.toLowerCase() === mine.toLowerCase());
      if (ex) ex.n += 1;
      else words.push({ t: mine, n: 1, you: true });
    }
    const max = Math.max(...words.map((w) => w.n));
    return (
      <View style={styles.cloudWrap}>
        {words.map((w, i) => (
          <Text
            key={i}
            style={{
              fontFamily: FONTS.serif,
              fontSize: 13 + (w.n / max) * 16,
              lineHeight: (13 + (w.n / max) * 16) * 1.05,
              color: w.you ? tone.solid : i % 2 ? TEAL.ink : ORANGE.ink,
            }}
          >
            {w.t}
          </Text>
        ))}
      </View>
    );
  }
  if (q.kind === 'short-text') {
    const items = [
      ...(typeof mine === 'string' && mine.trim() ? [{ t: mine, you: true }] : []),
      ...(q.samples ?? []).map((t) => ({ t, you: false })),
    ];
    return (
      <View style={{ gap: 7 }}>
        {items.map((r, i) => (
          <View
            key={i}
            style={[
              styles.textItem,
              r.you
                ? { backgroundColor: tone.soft, borderWidth: 1, borderColor: `${tone.solid}33` }
                : { backgroundColor: T.surfaceAlt },
            ]}
          >
            <Text style={styles.textItemText}>
              {r.t}
              {r.you ? <Text style={[styles.textItemYou, { color: tone.ink }]}> · you</Text> : null}
            </Text>
          </View>
        ))}
      </View>
    );
  }
  return null;
};

/* ════════ Answer input (open question) ════════ */
const AnswerInput = ({
  q,
  draft,
  setDraft,
  tone,
}: {
  q: SurveyQuestion;
  draft: SurveyAnswer;
  setDraft: (d: SurveyAnswer) => void;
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
  if (q.kind === 'yes-no') {
    return (
      <View style={{ flexDirection: 'row', gap: 11 }}>
        {['Yes', 'No'].map((o, i) => {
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
  if (q.kind === 'rating-5') {
    const v = typeof draft === 'number' ? draft : 0;
    return (
      <View>
        <View style={styles.starsRow}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Touchable
              key={n}
              accessibilityLabel={`${n} stars`}
              onPress={() => setDraft(n)}
              style={{ padding: 2 }}
            >
              <Text
                style={{
                  fontFamily: FONTS.sans,
                  fontSize: 36,
                  lineHeight: 40,
                  color: v >= n ? tone.solid : T.line,
                }}
              >
                ★
              </Text>
            </Touchable>
          ))}
        </View>
        <View style={styles.ratingLabels}>
          <Text style={styles.ratingLabel}>{q.labelMin}</Text>
          <Text style={styles.ratingLabel}>{q.labelMax}</Text>
        </View>
      </View>
    );
  }
  if (q.kind === 'likert-5') {
    return (
      <View style={{ gap: 8 }}>
        {LIKERT.map((o, i) => {
          const on = draft === i;
          return (
            <Touchable
              key={i}
              accessibilityLabel={o}
              onPress={() => setDraft(i)}
              style={[
                styles.likert,
                {
                  borderColor: on ? tone.solid : T.line,
                  backgroundColor: on ? tone.soft : T.surface,
                },
              ]}
            >
              <View style={[styles.radioSm, { borderColor: on ? tone.solid : T.line }]}>
                {on ? <View style={[styles.radioDotSm, { backgroundColor: tone.solid }]} /> : null}
              </View>
              <Text
                style={[
                  styles.likertText,
                  { fontFamily: on ? FONTS.sansSemibold : FONTS.sansMedium },
                ]}
              >
                {o}
              </Text>
            </Touchable>
          );
        })}
      </View>
    );
  }
  if (q.kind === 'emoji') {
    return (
      <View style={styles.emojiRow}>
        {EMOJI_SCALE.map((em, i) => {
          const on = draft === i;
          return (
            <Touchable
              key={i}
              accessibilityLabel={em.l}
              onPress={() => setDraft(i)}
              style={[
                styles.emojiBtn,
                {
                  borderColor: on ? tone.solid : T.line,
                  backgroundColor: on ? tone.soft : T.surface,
                },
              ]}
            >
              <Text style={{ fontSize: 28, lineHeight: 32, opacity: on ? 1 : 0.55 }}>{em.e}</Text>
              <Text style={[styles.emojiLabel, { color: on ? tone.ink : T.muted }]}>{em.l}</Text>
            </Touchable>
          );
        })}
      </View>
    );
  }
  if (q.kind === 'nps') {
    return (
      <View>
        <View style={styles.npsGrid}>
          {Array.from({ length: 11 }).map((_, n) => {
            const on = draft === n;
            return (
              <Touchable
                key={n}
                accessibilityLabel={String(n)}
                onPress={() => setDraft(n)}
                style={[
                  styles.npsCell,
                  {
                    borderColor: on ? tone.solid : T.line,
                    backgroundColor: on ? tone.solid : T.surface,
                  },
                ]}
              >
                <Text
                  style={{ fontFamily: FONTS.monoBold, fontSize: 15, color: on ? '#fff' : T.ink }}
                >
                  {n}
                </Text>
              </Touchable>
            );
          })}
        </View>
        <View style={styles.npsEnds}>
          <Text style={styles.ratingLabel}>Not likely</Text>
          <Text style={styles.ratingLabel}>Very likely</Text>
        </View>
      </View>
    );
  }
  if (q.kind === 'word-cloud') {
    const empty = typeof draft !== 'string' || draft === '';
    return (
      <View>
        {/* Centered placeholder behind a transparent input: stays visible until
            the user types, while the empty centered field keeps the caret in the
            CENTRE (a native placeholder on a centered input parks the iOS caret
            off to one side). */}
        <View style={[styles.numWrap, { borderColor: draft ? tone.solid : T.line }]}>
          {empty ? (
            <View pointerEvents="none" style={styles.numPlaceholderWrap}>
              <Text style={styles.cloudPlaceholder}>One word…</Text>
            </View>
          ) : null}
          <TextInput
            value={typeof draft === 'string' ? draft : ''}
            onChangeText={(t) => setDraft(t.replace(/\s.*/, ''))}
            maxLength={20}
            autoFocus
            style={styles.cloudInput}
          />
        </View>
        <Text style={styles.inputHint}>Just one word — it joins the class word cloud.</Text>
      </View>
    );
  }
  if (q.kind === 'short-text') {
    return (
      <View>
        <TextInput
          value={typeof draft === 'string' ? draft : ''}
          onChangeText={(t) => setDraft(t)}
          placeholder={q.placeholder ?? 'Your answer…'}
          placeholderTextColor={T.mutedSoft}
          multiline
          numberOfLines={4}
          style={[styles.textArea, { borderColor: draft ? tone.solid : T.line }]}
        />
        {SURVEY.anonymous ? (
          <View style={styles.anonNote}>
            <Icon.shield size={12} color={T.mutedSoft} />
            <Text style={styles.anonNoteText}>Submitted anonymously.</Text>
          </View>
        ) : null}
      </View>
    );
  }
  return null;
};

/* ════════ Screen ════════ */
export const SurveyScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const sv = SURVEY;
  const tone = ORANGE;

  const [phase, setPhase] = useState<Phase>('live');
  const [qIdx, setQIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, SurveyAnswer>>({});
  const [draft, setDraft] = useState<SurveyAnswer>(null);
  const [locked, setLocked] = useState(false);
  const [timeLeft, setTimeLeft] = useState(sv.questions[0]!.seconds);
  const [transitioning, setTransitioning] = useState(false);

  const q = sv.questions[qIdx]!;
  const showResults = sv.revealResults && !q.hideResults;
  const last = qIdx + 1 >= sv.questions.length;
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

  // Latest answer snapshot the countdown reads when the timer ends — kept in a
  // ref so per-keystroke draft changes don't restart the 1s tick (the host's
  // countdown is independent of typing, matching the prototype).
  const latest = useRef({ draft, last, qId: q.id });
  latest.current = { draft, last, qId: q.id };

  // host-driven per-question countdown; on 0 the question locks → transition
  useEffect(() => {
    if (phase !== 'live' || transitioning) return undefined;
    if (timeLeft <= 0) {
      const { draft: d, last: ls, qId } = latest.current;
      setAnswers((a) => (qId in a ? a : { ...a, [qId]: d }));
      if (ls) setPhase('done');
      else setTransitioning(true);
      return undefined;
    }
    const t = setTimeout(() => setTimeLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [phase, transitioning, timeLeft]);

  // brief "moving on" interstitial, then the next question appears
  useEffect(() => {
    if (!transitioning) return undefined;
    const t = setTimeout(() => {
      setQIdx((i) => i + 1);
      setDraft(null);
      setLocked(false);
      setTimeLeft(sv.questions[qIdx + 1]!.seconds);
      setTransitioning(false);
    }, 1400);
    return () => clearTimeout(t);
  }, [transitioning, qIdx, sv.questions]);

  const submit = (): void => {
    setAnswers((a) => ({ ...a, [q.id]: draft }));
    setLocked(true);
  };

  /* ── Done ── */
  if (phase === 'done') {
    return (
      <View style={styles.flex}>
        <ScreenWash soft={TEAL.soft} />
        <PageHeader title="Live survey" subtitle={sv.course} onBack={goHome} tone={TEAL} />
        <View style={styles.centerBody}>
          <View style={styles.doneIcon}>
            <Icon.check size={34} color={ST.success} />
          </View>
          <Text style={styles.doneTitle}>All done — thank you!</Text>
          <Text style={styles.doneDesc}>
            Your responses are in{sv.anonymous ? ' anonymously' : ''}. {sv.faculty} can see the
            class results live.
          </Text>
          <PrimaryButton
            label="Back to home"
            tone={TEAL}
            fullWidth={false}
            onPress={goHome}
            height={44}
            style={{ marginTop: 22 }}
          />
        </View>
      </View>
    );
  }

  /* ── Live ── */
  return (
    <View style={[styles.flex, { backgroundColor: T.bg }]}>
      <PageHeader
        title={sv.title}
        subtitle={`${sv.faculty} · ${sv.course}`}
        onBack={goHome}
        tone={tone}
        right={
          sv.anonymous ? (
            <View style={styles.headerBadge}>
              <Icon.shield size={11} color="#fff" />
              <Text style={styles.headerBadgeText}>Anon</Text>
            </View>
          ) : null
        }
      />
      <LiveProgressBar qIdx={qIdx} total={sv.questions.length} timeLeft={timeLeft} tone={tone} />

      {transitioning ? (
        <MovingOn faculty={sv.faculty} nextNum={qIdx + 2} total={sv.questions.length} tone={tone} />
      ) : (
        <KeyboardAwareScrollView
          bottomOffset={24}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.liveContent}
        >
          <Text style={styles.prompt}>{q.prompt}</Text>

          {!locked ? (
            <>
              <AnswerInput q={q} draft={draft} setDraft={setDraft} tone={tone} />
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
          ) : (
            <View>
              <View style={styles.lockedPill}>
                <Icon.check size={14} color={ST.success} />
                <Text style={styles.lockedPillText}>Answer locked in</Text>
              </View>
              {showResults ? (
                <View style={styles.resultCard}>
                  <Text style={styles.resultHead}>Class results · live</Text>
                  <SurveyResult q={q} mine={answers[q.id] ?? null} tone={tone} />
                </View>
              ) : (
                <View style={styles.hiddenCard}>
                  <View style={styles.hiddenIcon}>
                    <Icon.shield size={18} color={T.mutedSoft} />
                  </View>
                  <Text style={styles.hiddenTitle}>Results are hidden for this one</Text>
                  <Text style={styles.hiddenDesc}>
                    {sv.faculty} will share the responses with the class. Your answer was still
                    counted.
                  </Text>
                </View>
              )}
              <View style={styles.nextRow}>
                <PulseDot size={7} color={tone.solid} />
                <Text style={styles.nextText}>
                  {last ? 'Wrapping up' : 'Next question'} in {mmss(timeLeft)} · {sv.faculty} sets
                  the pace
                </Text>
              </View>
            </View>
          )}
        </KeyboardAwareScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row5: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  // centered lobby/done body
  centerBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingBottom: 40,
  },
  lobbyTitle: {
    fontFamily: FONTS.serif,
    fontSize: 26,
    color: T.ink,
    letterSpacing: -0.3,
    marginTop: 20,
  },
  lobbyDesc: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.muted,
    marginTop: 6,
    lineHeight: 19.5,
    maxWidth: 280,
    textAlign: 'center',
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 16,
    justifyContent: 'center',
  },
  waitRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 26 },
  waitText: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted },
  doneIcon: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: ST.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  doneTitle: { fontFamily: FONTS.serif, fontSize: 24, color: T.ink },
  doneDesc: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.muted,
    marginTop: 7,
    lineHeight: 19.5,
    maxWidth: 290,
    textAlign: 'center',
  },
  // header anon badge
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
  radioSm: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDotSm: { width: 9, height: 9, borderRadius: 4.5 },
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
  starsRow: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  ratingLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingHorizontal: 4,
  },
  ratingLabel: { fontFamily: FONTS.sans, fontSize: 11, color: T.mutedSoft },
  likert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  likertText: { fontSize: 13.5, color: T.ink, flex: 1 },
  emojiRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  emojiBtn: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 2,
    borderRadius: 13,
    borderWidth: 1.5,
  },
  emojiLabel: { fontFamily: FONTS.sansSemibold, fontSize: 9.5 },
  npsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  npsCell: {
    width: '14.2%',
    flexGrow: 1,
    aspectRatio: 1,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  npsEnds: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingHorizontal: 2,
  },
  numWrap: {
    position: 'relative',
    borderWidth: 1.5,
    borderRadius: 13,
    backgroundColor: T.surface,
  },
  numPlaceholderWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cloudInput: {
    paddingVertical: 15,
    paddingHorizontal: 16,
    fontFamily: FONTS.serif,
    fontSize: 22,
    color: T.ink,
    backgroundColor: 'transparent',
    textAlign: 'center',
  },
  cloudPlaceholder: { fontFamily: FONTS.serif, fontSize: 22, color: T.mutedSoft },
  inputHint: {
    fontFamily: FONTS.sans,
    fontSize: 11,
    color: T.mutedSoft,
    textAlign: 'center',
    marginTop: 7,
  },
  textArea: {
    borderWidth: 1.5,
    borderRadius: 13,
    paddingVertical: 13,
    paddingHorizontal: 15,
    fontFamily: FONTS.sans,
    fontSize: 14,
    color: T.ink,
    backgroundColor: T.surface,
    minHeight: 96,
    textAlignVertical: 'top',
    lineHeight: 21,
  },
  anonNote: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 7 },
  anonNoteText: { fontFamily: FONTS.sans, fontSize: 11, color: T.mutedSoft },
  // locked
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
  resultCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 16,
  },
  resultHead: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: T.muted,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginBottom: 12,
  },
  hiddenCard: {
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 22,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  hiddenIcon: {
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
  hiddenTitle: { fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: T.ink },
  hiddenDesc: {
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
  // result bars
  resTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
  },
  resLabel: { fontSize: 11.5, color: T.ink },
  resPct: { fontFamily: FONTS.mono, fontSize: 11.5, color: T.mutedSoft },
  resTrack: { height: 8, backgroundColor: T.surfaceAlt, borderRadius: 999, overflow: 'hidden' },
  youTag: { paddingVertical: 1, paddingHorizontal: 6, borderRadius: 5 },
  youTagText: { fontFamily: FONTS.monoBold, fontSize: 8.5 },
  avgRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginBottom: 9 },
  avgNum: { fontFamily: FONTS.monoBold, fontSize: 22, color: T.ink },
  avgUnit: { fontFamily: FONTS.sans, fontSize: 11, color: T.muted },
  emojiResRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  npsBar: {
    flexDirection: 'row',
    height: 10,
    borderRadius: 999,
    overflow: 'hidden',
    marginBottom: 7,
  },
  npsLegend: { flexDirection: 'row', justifyContent: 'space-between' },
  npsLegendText: { fontFamily: FONTS.mono, fontSize: 10, color: T.muted },
  cloudWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, alignItems: 'center' },
  textItem: { borderRadius: 9, paddingVertical: 8, paddingHorizontal: 11 },
  textItemText: { fontFamily: FONTS.sans, fontSize: 12, color: T.ink, lineHeight: 17 },
  textItemYou: { fontFamily: FONTS.monoBold, fontSize: 8.5 },
});
