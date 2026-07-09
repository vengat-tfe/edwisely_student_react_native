// Live Survey — 1:1 with the prototype's LiveSurveyPage. A single screen driving
// a phase machine: code (join) → lobby (you're in) → live (per-question timer,
// submit, locked, live class results) → done. Fake data, no API yet.
//
// Every <Text>/<TextInput> sets an explicit `fontFamily` — Android does not
// inherit a default family, so nothing is left unset (see theme.ts FONTS).
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';
import { showToast } from '@core/utils';

import {
  Blink,
  Chip,
  GradientBadge,
  PageHeader,
  PhaseGradient,
  PrimaryButton,
  PulseRing,
  SurveyResult,
} from '../components';
import { SURVEY, SV_EMOJI, SV_LIKERT } from '../data/liveSurvey';
import { Icon } from '../Icons';
import type {
  LiveSurveyStackParamList,
  SurveyAnswer,
  SurveyEntry,
  SurveyPhase,
  SurveyQuestion,
} from '../types';
import { FONTS, ORANGE, ST, T, TEAL, type Tone } from '../theme';

const sv = SURVEY;
const tone: Tone = ORANGE;

const mmss = (t: number): string =>
  `${Math.floor(Math.max(0, t) / 60)}:${String(Math.max(0, t) % 60).padStart(2, '0')}`;

// ── The per-question answer input (its own component so `draft` state stays local
// to the live body). Renders the right control for each of the nine kinds. ──
function QuestionInput({
  q,
  draft,
  setDraft,
}: {
  q: SurveyQuestion;
  draft: SurveyAnswer;
  setDraft: (v: SurveyAnswer) => void;
}): JSX.Element | null {
  if (q.kind === 'mcq-single') {
    return (
      <View style={s.optCol}>
        {(q.options ?? []).map((o, i) => {
          const on = draft === i;
          return (
            <Touchable
              key={i}
              onPress={() => setDraft(i)}
              accessibilityLabel={o}
              style={[
                s.opt,
                {
                  borderColor: on ? tone.solid : T.line,
                  backgroundColor: on ? tone.soft : T.surface,
                },
              ]}
            >
              <View style={[s.radioOuter, { borderColor: on ? tone.solid : T.line }]}>
                {on ? <View style={[s.radioDot, { backgroundColor: tone.solid }]} /> : null}
              </View>
              <Text style={[s.optText, { fontFamily: on ? FONTS.sansSemibold : FONTS.sansMedium }]}>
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
      <View style={s.optCol}>
        {(q.options ?? []).map((o, i) => {
          const on = arr.includes(i);
          return (
            <Touchable
              key={i}
              onPress={() => setDraft(on ? arr.filter((x) => x !== i) : [...arr, i])}
              accessibilityLabel={o}
              style={[
                s.opt,
                {
                  borderColor: on ? tone.solid : T.line,
                  backgroundColor: on ? tone.soft : T.surface,
                },
              ]}
            >
              <View
                style={[
                  s.checkBox,
                  {
                    borderColor: on ? tone.solid : T.line,
                    backgroundColor: on ? tone.solid : 'transparent',
                  },
                ]}
              >
                {on ? <Icon.check size={13} color="#fff" /> : null}
              </View>
              <Text style={[s.optText, { fontFamily: on ? FONTS.sansSemibold : FONTS.sansMedium }]}>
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
      <View style={s.yesNoRow}>
        {['Yes', 'No'].map((o, i) => {
          const on = draft === i;
          return (
            <Touchable
              key={i}
              onPress={() => setDraft(i)}
              accessibilityLabel={o}
              style={[
                s.yesNo,
                {
                  borderColor: on ? tone.solid : T.line,
                  backgroundColor: on ? tone.soft : T.surface,
                },
              ]}
            >
              <Text style={[s.yesNoText, { color: on ? tone.ink : T.ink }]}>{o}</Text>
            </Touchable>
          );
        })}
      </View>
    );
  }

  if (q.kind === 'rating-5') {
    const val = typeof draft === 'number' ? draft : 0;
    return (
      <View>
        <View style={s.starsRow}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Touchable key={n} onPress={() => setDraft(n)} accessibilityLabel={`${n} stars`}>
              <Text style={[s.star, { color: val >= n ? tone.solid : T.line }]}>★</Text>
            </Touchable>
          ))}
        </View>
        <View style={s.ratingLabels}>
          <Text style={s.ratingLabel}>{q.labelMin}</Text>
          <Text style={s.ratingLabel}>{q.labelMax}</Text>
        </View>
      </View>
    );
  }

  if (q.kind === 'likert-5') {
    return (
      <View style={s.likertCol}>
        {SV_LIKERT.map((o, i) => {
          const on = draft === i;
          return (
            <Touchable
              key={i}
              onPress={() => setDraft(i)}
              accessibilityLabel={o}
              style={[
                s.likert,
                {
                  borderColor: on ? tone.solid : T.line,
                  backgroundColor: on ? tone.soft : T.surface,
                },
              ]}
            >
              <View style={[s.radioOuterSm, { borderColor: on ? tone.solid : T.line }]}>
                {on ? <View style={[s.radioDotSm, { backgroundColor: tone.solid }]} /> : null}
              </View>
              <Text
                style={[s.likertText, { fontFamily: on ? FONTS.sansSemibold : FONTS.sansMedium }]}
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
      <View style={s.emojiRow}>
        {SV_EMOJI.map((em, i) => {
          const on = draft === i;
          return (
            <Touchable
              key={i}
              onPress={() => setDraft(i)}
              accessibilityLabel={em.l}
              style={[
                s.emojiBtn,
                {
                  borderColor: on ? tone.solid : T.line,
                  backgroundColor: on ? tone.soft : T.surface,
                },
              ]}
            >
              {/* RN <Text> has no CSS `filter: grayscale` — dim the unselected emoji with opacity. */}
              <Text style={[s.emojiGlyph, on ? null : s.emojiGlyphDim]}>{em.e}</Text>
              <Text style={[s.emojiLabel, { color: on ? tone.ink : T.muted }]}>{em.l}</Text>
            </Touchable>
          );
        })}
      </View>
    );
  }

  if (q.kind === 'nps') {
    return (
      <View>
        <View style={s.npsRow}>
          {Array.from({ length: 11 }).map((_, n) => {
            const on = draft === n;
            return (
              <Touchable
                key={n}
                onPress={() => setDraft(n)}
                accessibilityLabel={String(n)}
                // Selected = the prototype's 135° tone.solid→tone.ink gradient; a
                // solid tone.solid reads the same at this button size.
                style={[
                  s.npsBtn,
                  {
                    borderColor: on ? tone.solid : T.line,
                    backgroundColor: on ? tone.solid : T.surface,
                  },
                ]}
              >
                <Text style={[s.npsNum, { color: on ? '#fff' : T.ink }]}>{n}</Text>
              </Touchable>
            );
          })}
        </View>
        <View style={s.npsEnds}>
          <Text style={s.npsEndText}>Not likely</Text>
          <Text style={s.npsEndText}>Very likely</Text>
        </View>
      </View>
    );
  }

  if (q.kind === 'word-cloud') {
    const val = typeof draft === 'string' ? draft : '';
    return (
      <View style={s.wordWrap}>
        <TextInput
          autoFocus
          value={val}
          onChangeText={(t) => setDraft(t.replace(/\s.*/, ''))}
          maxLength={20}
          placeholder="One word…"
          placeholderTextColor={T.mutedSoft}
          style={[s.wordInput, { borderColor: val ? tone.solid : T.line }]}
        />
        <Text style={s.wordHint}>Just one word — it joins the class word cloud.</Text>
      </View>
    );
  }

  if (q.kind === 'short-text') {
    const val = typeof draft === 'string' ? draft : '';
    return (
      <View>
        <TextInput
          autoFocus
          value={val}
          onChangeText={setDraft}
          multiline
          placeholder={q.placeholder ?? 'Your answer…'}
          placeholderTextColor={T.mutedSoft}
          style={[s.textArea, { borderColor: val ? tone.solid : T.line }]}
        />
        {sv.anonymous ? (
          <View style={s.anonRow}>
            <Icon.shield size={12} color={T.mutedSoft} />
            <Text style={s.anonText}>Submitted anonymously.</Text>
          </View>
        ) : null}
      </View>
    );
  }

  return null;
}

export function LiveSurveyScreen(): JSX.Element {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<LiveSurveyStackParamList, 'LiveSurveyHome'>>();
  const entry: SurveyEntry = route.params?.entry ?? 'known';

  const [phase, setPhase] = useState<SurveyPhase>(entry === 'cold' ? 'code' : 'lobby');
  const [code, setCode] = useState('');
  const [qIdx, setQIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, SurveyAnswer>>({});
  const [draft, setDraft] = useState<SurveyAnswer>(null);
  const [locked, setLocked] = useState(false);
  const [timeLeft, setTimeLeft] = useState(sv.questions[0]?.seconds ?? 0);
  const [transitioning, setTransitioning] = useState(false);

  // `noUncheckedIndexedAccess` makes indexed reads `… | undefined`; qIdx is always
  // in range, but everything below narrows/guards `q` so TS is satisfied.
  const q = sv.questions[qIdx];
  const showResults = sv.revealResults && !q?.hideResults;
  const last = qIdx + 1 >= sv.questions.length;
  const canSubmit =
    draft != null &&
    !(Array.isArray(draft) && draft.length === 0) &&
    !(typeof draft === 'string' && !draft.trim());

  const onBack = (): void => navigation.goBack();

  // Lobby auto-advances to the first question, exactly like the prototype.
  useEffect(() => {
    if (phase !== 'lobby') return;
    const t = setTimeout(() => {
      setPhase('live');
      setTimeLeft(sv.questions[0]?.seconds ?? 0);
    }, 1700);
    return () => clearTimeout(t);
  }, [phase]);

  // Per-question countdown: tick down each second; at 0 lock the answer and either
  // finish (last) or start the "moving on" transition.
  useEffect(() => {
    if (phase !== 'live' || transitioning || !q) return;
    if (timeLeft <= 0) {
      setAnswers((a) => (q.id in a ? a : { ...a, [q.id]: draft }));
      if (last) {
        showToast('Survey complete · +30 XP');
        setPhase('done');
      } else {
        setTransitioning(true);
      }
      return;
    }
    const t = setTimeout(() => setTimeLeft((prev) => prev - 1), 1000);
    return () => clearTimeout(t);
    // q/draft/last/showToast are read from the current render; deps mirror the prototype.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, transitioning, timeLeft]);

  // Brief "faculty is moving on…" interstitial, then advance to the next question.
  useEffect(() => {
    if (!transitioning) return;
    const t = setTimeout(() => {
      setQIdx((i) => i + 1);
      setDraft(null);
      setLocked(false);
      setTimeLeft(sv.questions[qIdx + 1]?.seconds ?? 0);
      setTransitioning(false);
    }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transitioning]);

  const submit = (): void => {
    if (!q) return;
    setAnswers((a) => ({ ...a, [q.id]: draft }));
    setLocked(true);
  };

  // ── Join by code / QR ──
  if (phase === 'code') {
    return (
      <View style={s.root}>
        <PhaseGradient from={tone.soft} stopAt={0.4} />
        <PageHeader
          title="Join a live session"
          subtitle="Enter the code or scan the QR"
          onBack={onBack}
          topInset={insets.top}
        />
        <KeyboardAwareScrollView
          bottomOffset={24}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={s.codeScroll}
        >
          <View style={s.codeInner}>
            <GradientBadge
              size={60}
              radius={16}
              from={tone.solid}
              to={tone.ink}
              style={s.codeBadge}
            >
              <Icon.chat size={26} color="#fff" />
            </GradientBadge>
            <Text style={s.joinTitle}>Join a live session</Text>
            <Text style={s.joinBody}>
              When your faculty starts a live survey or poll, scan the QR on the class screen or
              type the code they show. You&apos;ll see the survey the moment you&apos;re in.
            </Text>
            <Touchable
              onPress={() => setPhase('lobby')}
              accessibilityLabel="Scan QR"
              style={s.qrCard}
            >
              <View style={s.qrGrid}>
                {Array.from({ length: 49 }).map((_, i) => {
                  const on =
                    [
                      0, 1, 2, 3, 4, 5, 6, 7, 11, 13, 14, 18, 20, 21, 24, 26, 28, 30, 33, 35, 36,
                      37, 38, 42, 44, 46, 48,
                    ].includes(i) || i % 3 === 0;
                  return (
                    <View
                      key={i}
                      style={[s.qrCell, { backgroundColor: on ? T.ink : 'transparent' }]}
                    />
                  );
                })}
              </View>
              <View style={s.qrScan}>
                <Icon.search size={11} color={T.mutedSoft} />
                <Text style={s.qrScanText}>Tap to scan</Text>
              </View>
            </Touchable>
            <View style={s.orRow}>
              <View style={s.orLine} />
              <Text style={s.orText}>OR</Text>
              <View style={s.orLine} />
            </View>
            <TextInput
              value={code}
              onChangeText={(t) => setCode(t.toUpperCase())}
              maxLength={8}
              placeholder="ENTER CODE"
              placeholderTextColor={T.mutedSoft}
              autoCapitalize="characters"
              style={[s.codeInput, { borderColor: code ? tone.solid : T.line }]}
            />
            <Text style={s.codeHint}>
              Codes look like <Text style={s.codeHintMono}>XX-0000</Text>
            </Text>
            <PrimaryButton
              label="Join"
              tone={tone}
              trailingArrow
              disabled={code.trim().length < 4}
              onPress={() => setPhase('lobby')}
              style={s.joinBtn}
            />
          </View>
        </KeyboardAwareScrollView>
      </View>
    );
  }

  // ── Lobby ──
  if (phase === 'lobby') {
    const lastName = sv.faculty.split(' ').slice(-1)[0];
    return (
      <View style={s.root}>
        <PhaseGradient from={tone.soft} stopAt={0.45} />
        <PageHeader
          title="Live survey"
          subtitle={sv.course}
          onBack={onBack}
          topInset={insets.top}
        />
        <View style={s.centerBody}>
          <View style={s.lobbyBadgeWrap}>
            <PulseRing color={`${tone.solid}22`} size={84} />
            <GradientBadge size={64} radius={32} from={tone.solid} to={tone.ink}>
              <Icon.check size={30} color="#fff" />
            </GradientBadge>
          </View>
          <Text style={s.bigSerif24}>You&apos;re in!</Text>
          <Text style={s.centerMuted}>
            {sv.title} · started by {sv.faculty}. It&apos;ll begin the moment {lastName} starts.
          </Text>
          <View style={s.chipRow}>
            <Chip
              icon={<Icon.docs size={12} color={tone.solid} />}
              label={`${sv.questions.length} questions`}
              color={tone.ink}
              bg={tone.soft}
            />
            {sv.anonymous ? (
              <Chip
                icon={<Icon.shield size={12} color={TEAL.solid} />}
                label="Anonymous"
                color={TEAL.ink}
                bg={TEAL.soft}
              />
            ) : null}
            <Chip
              icon={<Icon.users size={12} color={T.mutedSoft} />}
              label={`${sv.joined} joined`}
              color={T.muted}
              bg={T.surfaceAlt}
            />
          </View>
          <View style={s.waitingRow}>
            <Blink style={[s.waitingDot, { backgroundColor: tone.solid }]}>
              <View />
            </Blink>
            <Text style={s.waitingText}>Waiting for {sv.faculty} to start…</Text>
          </View>
        </View>
      </View>
    );
  }

  // ── Done ──
  if (phase === 'done') {
    return (
      <View style={s.root}>
        <PhaseGradient from={TEAL.soft} stopAt={0.45} />
        <PageHeader
          title="Live survey"
          subtitle={sv.course}
          onBack={onBack}
          topInset={insets.top}
        />
        <View style={s.centerBody}>
          <View style={s.doneBadge}>
            <Icon.check size={38} color={ST.success} />
          </View>
          <Text style={s.bigSerif26}>All done — thank you!</Text>
          <Text style={s.centerMuted}>
            Your responses are in{sv.anonymous ? ' anonymously' : ''}. {sv.faculty} can see the
            class results live.
          </Text>
          <PrimaryButton
            label="Back to dashboard"
            tone={TEAL}
            onPress={onBack}
            height={44}
            fontSize={14}
            style={s.doneBtn}
          />
        </View>
      </View>
    );
  }

  // ── Live ──
  if (!q) return <View style={s.root} />;
  const urgent = timeLeft <= 5;
  return (
    <View style={s.root}>
      <PageHeader
        title={sv.title}
        subtitle={`${sv.faculty} · ${sv.course}`}
        onBack={onBack}
        topInset={insets.top}
        action={
          sv.anonymous ? (
            <View style={[s.anonChip, { backgroundColor: TEAL.soft }]}>
              <Icon.shield size={12} color={TEAL.solid} />
              <Text style={[s.anonChipText, { color: TEAL.ink }]}>Anonymous</Text>
            </View>
          ) : undefined
        }
      />

      {/* live status bar */}
      <View style={s.statusBar}>
        <View style={s.statusTop}>
          <View style={s.liveTag}>
            <Blink style={[s.liveDot, { backgroundColor: ST.danger }]}>
              <View />
            </Blink>
            <Text style={s.liveTagText}>
              LIVE · Question {qIdx + 1} of {sv.questions.length}
            </Text>
          </View>
          <View
            style={[
              s.timer,
              {
                backgroundColor: urgent ? ST.danger : tone.soft,
                borderColor: urgent ? ST.danger : `${tone.solid}44`,
              },
            ]}
          >
            <Icon.clock size={13} color={urgent ? '#fff' : tone.solid} />
            <Text style={[s.timerText, { color: urgent ? '#fff' : tone.ink }]}>
              {mmss(timeLeft)}
            </Text>
          </View>
        </View>
        <View style={s.segRow}>
          {sv.questions.map((_, i) => (
            <View
              key={i}
              style={[
                s.seg,
                {
                  backgroundColor:
                    i < qIdx ? tone.solid : i === qIdx ? `${tone.solid}99` : T.surfaceAlt,
                },
              ]}
            />
          ))}
        </View>
      </View>

      {transitioning ? (
        <View style={s.centerBody}>
          <View style={s.transBadgeWrap}>
            <PulseRing color={`${tone.solid}22`} size={60} />
            <GradientBadge size={44} radius={22} from={tone.solid} to={tone.ink}>
              <Icon.arrowRight size={22} color="#fff" />
            </GradientBadge>
          </View>
          <Text style={s.transTitle}>{sv.faculty} is moving on…</Text>
          <Text style={s.transSub}>
            Question {qIdx + 2} of {sv.questions.length} coming up
          </Text>
        </View>
      ) : (
        <KeyboardAwareScrollView
          bottomOffset={24}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={s.liveBody}
        >
          <Text style={s.prompt}>{q.prompt}</Text>

          {!locked ? (
            <>
              <QuestionInput q={q} draft={draft} setDraft={setDraft} />
              <PrimaryButton
                label="Submit answer"
                tone={tone}
                trailingArrow
                disabled={!canSubmit}
                onPress={submit}
                height={48}
                style={s.submitBtn}
              />
              <Text style={s.autoLock}>Locks automatically when the timer ends.</Text>
            </>
          ) : (
            <View>
              <View style={s.lockedPill}>
                <Icon.check size={14} color={ST.success} />
                <Text style={s.lockedPillText}>Answer locked in</Text>
              </View>
              {showResults ? (
                <View style={s.resultsCard}>
                  <View style={s.resultsHead}>
                    <Blink style={[s.resultsHeadDot, { backgroundColor: ST.danger }]}>
                      <View />
                    </Blink>
                    <Text style={s.resultsHeadText}>CLASS RESULTS · LIVE</Text>
                  </View>
                  <SurveyResult q={q} mine={answers[q.id] ?? null} tone={tone} />
                </View>
              ) : (
                <View style={s.hiddenCard}>
                  <View style={s.hiddenIcon}>
                    <Icon.shield size={20} color={T.mutedSoft} />
                  </View>
                  <Text style={s.hiddenTitle}>Results are hidden for this one</Text>
                  <Text style={s.hiddenBody}>
                    {sv.faculty} will share the responses with the class. Your answer was still
                    counted.
                  </Text>
                </View>
              )}
              <View style={s.nextRow}>
                <Blink style={[s.nextDot, { backgroundColor: tone.solid }]}>
                  <View />
                </Blink>
                <Text style={s.nextText}>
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
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },

  // Centered phase bodies (lobby / done / transition)
  centerBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  centerMuted: {
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: T.muted,
    textAlign: 'center',
    lineHeight: 21,
    marginTop: 8,
    maxWidth: 380,
  },
  bigSerif24: { fontFamily: FONTS.serif, fontSize: 24, letterSpacing: -0.3, color: T.ink },
  bigSerif26: {
    fontFamily: FONTS.serif,
    fontSize: 26,
    letterSpacing: -0.3,
    color: T.ink,
    textAlign: 'center',
  },

  // Code / join
  codeScroll: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 32, paddingBottom: 40 },
  codeInner: { alignItems: 'center', maxWidth: 460, alignSelf: 'center', width: '100%' },
  codeBadge: { marginBottom: 16 },
  joinTitle: { fontFamily: FONTS.serif, fontSize: 22, letterSpacing: -0.3, color: T.ink },
  joinBody: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.muted,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 6,
    maxWidth: 380,
  },
  qrCard: {
    marginTop: 24,
    width: 168,
    height: 168,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrGrid: { width: 102, flexDirection: 'row', flexWrap: 'wrap', gap: 3 },
  qrCell: { width: 12, height: 12, borderRadius: 1 },
  qrScan: { position: 'absolute', bottom: 9, flexDirection: 'row', alignItems: 'center', gap: 4 },
  qrScanText: { fontFamily: FONTS.mono, fontSize: 10, color: T.mutedSoft },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: 260,
    marginTop: 20,
    marginBottom: 16,
  },
  orLine: { flex: 1, height: 1, backgroundColor: T.line },
  orText: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft },
  codeInput: {
    width: 260,
    textAlign: 'center',
    letterSpacing: 3,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    fontFamily: FONTS.monoBold,
    fontSize: 19,
    color: T.ink,
    backgroundColor: T.surface,
  },
  codeHint: { fontFamily: FONTS.sans, fontSize: 11, color: T.mutedSoft, marginTop: 8 },
  codeHintMono: { fontFamily: FONTS.mono },
  joinBtn: { width: 260, marginTop: 20 },

  // Lobby
  lobbyBadgeWrap: {
    width: 84,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
    marginTop: 18,
    justifyContent: 'center',
  },
  waitingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 28 },
  waitingDot: { width: 8, height: 8, borderRadius: 4 },
  waitingText: { fontFamily: FONTS.sans, fontSize: 13, color: T.muted },

  // Done
  doneBadge: {
    width: 80,
    height: 80,
    borderRadius: 22,
    backgroundColor: ST.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  doneBtn: { marginTop: 24, paddingHorizontal: 24, alignSelf: 'center' },

  // Live status bar
  anonChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 999,
  },
  anonChipText: { fontFamily: FONTS.monoBold, fontSize: 11 },
  statusBar: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 13,
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  statusTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  liveTag: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  liveTagText: { fontFamily: FONTS.monoMedium, fontSize: 11, color: T.muted },
  timer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minWidth: 58,
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  timerText: { fontFamily: FONTS.monoBold, fontSize: 13 },
  segRow: { flexDirection: 'row', gap: 4 },
  seg: { flex: 1, height: 4, borderRadius: 999 },

  // Live body
  liveBody: { paddingHorizontal: 16, paddingTop: 24, paddingBottom: 36 },
  prompt: {
    fontFamily: FONTS.sansBold,
    fontSize: 21,
    color: T.ink,
    lineHeight: 28,
    letterSpacing: -0.2,
    marginBottom: 22,
  },

  // Options (mcq-single / multi)
  optCol: { gap: 10 },
  opt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 15,
    paddingHorizontal: 16,
    borderRadius: 13,
    borderWidth: 1.5,
  },
  optText: { fontSize: 14.5, color: T.ink, flexShrink: 1 },
  radioOuter: {
    width: 21,
    height: 21,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 11, height: 11, borderRadius: 6 },
  checkBox: {
    width: 21,
    height: 21,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Yes/No
  yesNoRow: { flexDirection: 'row', gap: 12 },
  yesNo: {
    flex: 1,
    paddingVertical: 24,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yesNoText: { fontFamily: FONTS.sansBold, fontSize: 17 },

  // Rating (stars)
  starsRow: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  star: { fontSize: 42, lineHeight: 46, paddingHorizontal: 2 },
  ratingLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    maxWidth: 320,
    alignSelf: 'center',
    width: '100%',
    marginTop: 10,
    paddingHorizontal: 6,
  },
  ratingLabel: { fontFamily: FONTS.sans, fontSize: 11.5, color: T.mutedSoft },

  // Likert
  likertCol: { gap: 9 },
  likert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 15,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  likertText: { fontSize: 14, color: T.ink, flexShrink: 1 },
  radioOuterSm: {
    width: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDotSm: { width: 10, height: 10, borderRadius: 5 },

  // Emoji
  emojiRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  emojiBtn: {
    flex: 1,
    alignItems: 'center',
    gap: 7,
    paddingVertical: 16,
    paddingHorizontal: 4,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  emojiGlyph: { fontSize: 32, lineHeight: 38 },
  emojiGlyphDim: { opacity: 0.55 },
  emojiLabel: { fontFamily: FONTS.sansSemibold, fontSize: 10.5 },

  // NPS
  npsRow: { flexDirection: 'row', gap: 6 },
  npsBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  npsNum: { fontFamily: FONTS.monoBold, fontSize: 15 },
  npsEnds: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 9,
    paddingHorizontal: 2,
  },
  npsEndText: { fontFamily: FONTS.sans, fontSize: 11.5, color: T.mutedSoft },

  // Word cloud
  wordWrap: { maxWidth: 420, alignSelf: 'center', width: '100%' },
  wordInput: {
    borderWidth: 1.5,
    borderRadius: 13,
    padding: 16,
    fontFamily: FONTS.serif,
    fontSize: 24,
    color: T.ink,
    backgroundColor: T.surface,
    textAlign: 'center',
  },
  wordHint: {
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    color: T.mutedSoft,
    textAlign: 'center',
    marginTop: 8,
  },

  // Short text
  textArea: {
    borderWidth: 1.5,
    borderRadius: 13,
    paddingVertical: 14,
    paddingHorizontal: 16,
    fontFamily: FONTS.sans,
    fontSize: 14.5,
    color: T.ink,
    backgroundColor: T.surface,
    lineHeight: 22,
    minHeight: 108,
    textAlignVertical: 'top',
  },
  anonRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 },
  anonText: { fontFamily: FONTS.sans, fontSize: 11.5, color: T.mutedSoft },

  // Submit + locked
  submitBtn: { marginTop: 24 },
  autoLock: {
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    color: T.mutedSoft,
    textAlign: 'center',
    marginTop: 11,
  },
  lockedPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 999,
    backgroundColor: ST.successSoft,
    marginBottom: 18,
  },
  lockedPillText: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: ST.success },
  resultsCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 18,
  },
  resultsHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 14 },
  resultsHeadDot: { width: 6, height: 6, borderRadius: 3 },
  resultsHeadText: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    color: T.muted,
    letterSpacing: 0.5,
  },
  hiddenCard: {
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 26,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  hiddenIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  hiddenTitle: { fontFamily: FONTS.sansSemibold, fontSize: 14.5, color: T.ink },
  hiddenBody: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    color: T.muted,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 5,
    maxWidth: 420,
  },
  nextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 18,
  },
  nextDot: { width: 7, height: 7, borderRadius: 4 },
  nextText: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.mutedSoft, textAlign: 'center' },

  // Transition
  transBadgeWrap: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  transTitle: { fontFamily: FONTS.sansBold, fontSize: 16, color: T.ink },
  transSub: { fontFamily: FONTS.mono, fontSize: 12.5, color: T.muted, marginTop: 5 },
});
