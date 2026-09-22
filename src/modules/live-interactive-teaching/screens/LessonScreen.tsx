// Live graded assessment — student runner, driven ENTIRELY by Firestore via useLiveAssessment
// (faculty-paced). Renders the one current question (HTML + image), its options (HTML + image,
// tap image → full-screen), a countdown, submit → Firestore + REST, live score chips, the
// correct/wrong reveal, and — on faculty "completed" — the REST results. Back exits the module.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader, Touchable } from '@core/components';
import { useKeepScreenAwake, useNetwork } from '@core/hooks';
import { ensureOnline, showConfirm } from '@core/utils';

import {
  ClockErrorBlock,
  GradientFill,
  LiveProgressBar,
  PageHeader,
  PrimaryButton,
  PulseDot,
  Ring,
  ScreenWash,
  Tabs,
} from '../components';
import type { TabDef } from '../components';
import { useLiveAssessment } from '../hooks/useLiveAssessment';
import { Icon } from '../Icons';
import { ImageViewer, InlineImage, isRichContent, RichText } from '../RichContent';
import { liveApi } from '../services/liveAssessmentApi';
import type { LiveOption, LiveResultData, LiveResultQuestion } from '../services/liveTypes';
import type { Tone } from '../theme';
import { FONTS, ST, T, TEAL } from '../theme';
import type { LiveInteractiveTeachingStackParamList } from '../types';

type Nav = NativeStackNavigationProp<LiveInteractiveTeachingStackParamList>;
type Rt = RouteProp<LiveInteractiveTeachingStackParamList, 'LessonLive'>;

const letter = (i: number): string => String.fromCharCode(65 + i);
const mmss = (s: number): string =>
  `${Math.floor(s / 60)}:${String(Math.max(0, s % 60)).padStart(2, '0')}`;

/* ── After submit, before reveal — "answer locked" placeholder (1:1 with the prototype) ── */
const AnsweredWaiting = ({
  revealMode,
  neverGraded,
  autoPaced,
  autoSubmitted,
  remainingSec,
  pauseLeft,
  isLast,
  tone,
}: {
  revealMode: boolean;
  neverGraded: boolean;
  autoPaced: boolean;
  autoSubmitted: boolean;
  remainingSec: number | null;
  pauseLeft: number | null;
  isLast: boolean;
  tone: typeof TEAL;
}): JSX.Element => {
  // Three grading methods → three messages: per-question reveal (auto_result 1), reveal-at-end
  // (auto_result 0 + reveal_correct 'on-end'), and Never Graded (reveal_correct 'never') — which
  // shows/reveals nothing, so it must NOT promise "scores at the end".
  // Auto-paced (pacing_mode 'auto-paced') advances on its own → label it; faculty-paced shows no tail.
  const paceTail = autoPaced ? ' · auto-paced' : '';
  // LIT-M-S-13: once THIS question's timer has run out, "the class is still answering / the answer
  // appears when the timer ends" is misleading (the timer already ended). Switch to a state that
  // reflects the wait for the faculty to publish the answer.
  const timerEnded = remainingSec != null && remainingSec <= 0;
  const head = revealMode
    ? timerEnded
      ? "Time's up for this question"
      : 'Hang tight — the class is still answering'
    : neverGraded
      ? 'Results are hidden for this one'
      : 'Scores revealed at the end';
  const sub = revealMode
    ? timerEnded
      ? 'The correct answer appears once your faculty shares it.'
      : 'The correct answer appears when the timer ends, so nobody sees it early.'
    : neverGraded
      ? 'Your faculty will share the responses with the class. Your answer was still counted.'
      : 'Your faculty is showing all answers and your score on the results page once the class finishes.';
  return (
    <View style={{ marginTop: 16 }}>
      <View style={styles.lockedChip}>
        <Icon.check size={14} color={ST.success} />
        {/* S_LI_002: make it explicit when the timer locked the answer in, vs a manual Submit. */}
        <Text style={styles.lockedChipText}>
          {autoSubmitted ? 'Answer submitted automatically' : 'Answer locked in'}
        </Text>
      </View>
      <View style={styles.waitCard}>
        <View style={styles.waitCardIcon}>
          {/* Results-hidden state → a shield (privacy), matching web; otherwise the timer clock. */}
          {neverGraded ? (
            <Icon.shield size={18} color={T.mutedSoft} />
          ) : (
            <Icon.clock size={18} color={T.mutedSoft} />
          )}
        </View>
        <Text style={styles.waitCardHead}>{head}</Text>
        <Text style={styles.waitCardSub}>
          {autoSubmitted ? 'Your selected answer was submitted when the timer ended. ' : ''}
          {sub}
        </Text>
      </View>
      <View style={styles.waitFooter}>
        <PulseDot size={7} color={tone.solid} />
        <Text style={styles.waitFooterText}>
          {remainingSec != null && remainingSec > 0
            ? `Question closes in ${mmss(remainingSec)}${paceTail}`
            : // S_LI_007 / S_LI_009: on the LAST question the faculty ends (not advances) next, so
              // never show a "Next question" countdown or "waiting to continue" — match web's "Wrapping up".
              isLast
              ? 'Wrapping up…'
              : pauseLeft != null && pauseLeft > 0
                ? `Next question in ${mmss(pauseLeft)}${paceTail}`
                : autoPaced
                  ? 'Question closed · loading the next question…'
                  : 'Question closed · waiting for your faculty to continue…'}
        </Text>
      </View>
    </View>
  );
};

/* ── Timed out with NO answer submitted — the "Time's up" locked state. Web (and the prototype's
   `closed` state) NEVER leaves the answerable options on screen once the timer ends; it shows this
   status instead. So a student whose timer ran out — or who joined after the question already
   expired (LI-MOB-004) — sees "Time's up", not a dead, un-submittable option list. ── */
const TimedOutWaiting = ({
  revealMode,
  neverGraded,
  autoPaced,
  pauseLeft,
  isLast,
  tone,
}: {
  revealMode: boolean;
  neverGraded: boolean;
  autoPaced: boolean;
  pauseLeft: number | null;
  isLast: boolean;
  tone: typeof TEAL;
}): JSX.Element => {
  const sub = revealMode
    ? 'The correct answer appears once your faculty shares it.'
    : neverGraded
      ? "You're all set for this question."
      : 'Your score appears on the results page once the class finishes.';
  return (
    <View style={{ marginTop: 16 }}>
      <View style={[styles.revealChip, { backgroundColor: T.surfaceAlt, marginTop: 0 }]}>
        <Icon.x size={14} color={T.mutedSoft} />
        <Text style={[styles.revealChipText, { color: T.mutedSoft }]}>
          Time’s up — no answer submitted
        </Text>
      </View>
      <View style={styles.waitCard}>
        <View style={styles.waitCardIcon}>
          <Icon.clock size={18} color={T.mutedSoft} />
        </View>
        <Text style={styles.waitCardHead}>Time’s up for this question</Text>
        <Text style={styles.waitCardSub}>{sub}</Text>
      </View>
      <View style={styles.waitFooter}>
        <PulseDot size={7} color={tone.solid} />
        <Text style={styles.waitFooterText}>
          {isLast
            ? 'Wrapping up…'
            : pauseLeft != null && pauseLeft > 0
              ? `Next question in ${mmss(pauseLeft)}`
              : autoPaced
                ? 'Loading the next question…'
                : 'Waiting for your faculty to continue…'}
        </Text>
      </View>
    </View>
  );
};

/* ── One MCQ option (HTML/plain text + optional image, selection + reveal states) ── */
const OptionRow = ({
  opt,
  index,
  selected,
  reveal,
  disabled,
  onPress,
  onImage,
}: {
  opt: LiveOption;
  index: number;
  selected: boolean;
  reveal: boolean;
  disabled: boolean;
  onPress: () => void;
  onImage: (uri: string) => void;
}): JSX.Element => {
  const isCorrect = reveal && opt.is_answer === 1;
  const isWrongPick = reveal && selected && opt.is_answer !== 1;
  const border = isCorrect ? ST.success : isWrongPick ? ST.danger : selected ? TEAL.solid : T.line;
  const bg = isCorrect
    ? ST.successSoft
    : isWrongPick
      ? `${ST.danger}14`
      : selected
        ? TEAL.soft
        : T.surface;
  const name = opt.name ?? '';
  return (
    <Touchable
      accessibilityLabel={`Option ${letter(index)}`}
      disabled={disabled}
      onPress={onPress}
      style={[styles.optRow, { borderColor: border, backgroundColor: bg }]}
    >
      <View
        style={[
          styles.optLetter,
          { backgroundColor: selected || isCorrect ? TEAL.solid : T.surfaceAlt },
        ]}
      >
        <Text
          style={{
            color: selected || isCorrect ? '#fff' : T.muted,
            fontFamily: FONTS.monoBold,
            fontSize: 12,
          }}
        >
          {letter(index)}
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        {isRichContent(name) ? (
          <RichText value={name} fontSize={13.5} onImagePress={onImage} />
        ) : name ? (
          <Text style={styles.optText}>{name}</Text>
        ) : null}
        {/* Option image shown inline (LIT-S-009), tap to zoom — not a "View image" text link. */}
        {opt.option_image ? (
          <InlineImage
            uri={opt.option_image}
            height={130}
            onPress={() => onImage(opt.option_image!)}
          />
        ) : null}
      </View>
    </Touchable>
  );
};

/* ── One question review card (Questions tab) — 1:1 with the prototype's review card: correct/
   wrong accent, question text, "Your answer: X" + (when wrong) "Correct: Y". The prototype's
   topic/Bloom badges, explanation box and points are omitted — getLiveAssessmentResult returns
   none of those. ── */
const plain = (s: string | undefined): string => (s ?? '').replace(/<[^>]+>/g, '').trim();
const ReviewCard = ({
  q,
  index,
  onImagePress,
}: {
  q: LiveResultQuestion;
  index: number;
  onImagePress: (uri: string) => void;
}): JSX.Element => {
  const answered = q.selected_option_id != null && q.selected_option_id !== 0;
  const ok = q.answer_status === 1;
  // 3-way: correct (green ✓) · answered-wrong (red ✗) · not answered (grey dash — NOT red, since
  // skipped ≠ wrong).
  const accent = !answered ? T.mutedSoft : ok ? ST.success : ST.danger;
  const badgeBg = !answered ? T.surfaceAlt : ok ? ST.successSoft : `${ST.danger}1A`;
  const yourLabel = answered
    ? plain(q.options.find((o) => o.option_id === q.selected_option_id)?.name) || 'Your choice'
    : 'Not answered';
  const correctLabel = plain(q.options.find((o) => o.is_answer === 1)?.name);
  const qText = q.question_name ?? '';
  const hasQ = !!plain(qText);
  return (
    <View style={[styles.revCard, { borderLeftColor: accent }]}>
      <View style={styles.revHead}>
        <View style={[styles.revBadge, { backgroundColor: badgeBg }]}>
          {ok ? (
            <Icon.check size={13} color={ST.success} />
          ) : answered ? (
            <Icon.x size={12} color={ST.danger} />
          ) : (
            <View style={styles.revDash} />
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          {/* LIT-S-011: keep the question number on the SAME line as the text — render it as a
              leading inline sibling instead of prepending "N. " into the HTML string (which pushes
              the number onto its own line when the body starts with a block element). LIT-S-010: if
              the body is missing/empty, still show a stable "Question N" header so the card never
              renders as bare options. */}
          {hasQ ? (
            <View style={styles.revQRow}>
              <Text style={styles.revQNum}>{index + 1}.</Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                {isRichContent(qText) ? (
                  <RichText value={qText} fontSize={12.5} onImagePress={onImagePress} />
                ) : (
                  <Text style={styles.revQ}>{qText}</Text>
                )}
              </View>
            </View>
          ) : (
            <Text style={styles.revQ}>Question {index + 1}</Text>
          )}
          <Text style={[styles.revAns, { color: accent }]}>
            Your answer: <Text style={styles.revAnsStrong}>{yourLabel}</Text>
          </Text>
          {!ok && correctLabel ? (
            <Text style={styles.revCorrect}>
              Correct: <Text style={styles.revAnsStrong}>{correctLabel}</Text>
            </Text>
          ) : null}
          {/* LIT-M-S-14: show ALL answer options for the question (web parity for the ended-session
              Questions view). The correct option is green, the student's own pick is flagged; a
              wrong pick shows red. Data is already in the getLiveAssessmentResult payload (q.options). */}
          {q.options?.length ? (
            <View style={styles.revOpts}>
              {q.options.map((o, oi) => {
                const isCorrectOpt = o.is_answer === 1;
                const isYours = answered && o.option_id === q.selected_option_id;
                const isWrongPick = isYours && !isCorrectOpt;
                const optBorder = isCorrectOpt ? ST.success : isWrongPick ? ST.danger : T.line;
                const optBg = isCorrectOpt
                  ? ST.successSoft
                  : isWrongPick
                    ? `${ST.danger}14`
                    : T.surface;
                const optName = o.name ?? '';
                return (
                  <View
                    key={o.option_id ?? oi}
                    style={[styles.revOpt, { borderColor: optBorder, backgroundColor: optBg }]}
                  >
                    <Text style={styles.revOptLetter}>{letter(oi)}.</Text>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      {isRichContent(optName) ? (
                        <RichText value={optName} fontSize={12} onImagePress={onImagePress} />
                      ) : (
                        <Text style={styles.revOptText}>{optName}</Text>
                      )}
                    </View>
                    {isCorrectOpt ? (
                      <Text style={[styles.revOptTag, { color: ST.success }]}>Correct</Text>
                    ) : isYours ? (
                      <Text style={[styles.revOptTag, { color: ST.danger }]}>Your answer</Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
};

/* ── REST results — score hero + Overview / Questions tabs (1:1 with the prototype layout,
   adapted to the data the getLiveAssessmentResult endpoint returns). ── */
export const ResultsView = ({
  data,
  tone,
  onImagePress,
}: {
  data: LiveResultData;
  tone: Tone;
  onImagePress: (uri: string) => void;
}): JSX.Element => {
  const s = data.student_data;
  const [tab, setTab] = useState('overview');
  const acc = Math.round(s.percentage_scored);
  const msg =
    acc >= 80
      ? 'Excellent — you’ve got this unit down.'
      : acc >= 50
        ? 'Solid effort — a couple of topics to revisit.'
        : 'Worth another pass — check the review below.';
  const hasPercentile = typeof s.percentile === 'number' && s.percentile > 0;
  const questions = data.questions_info ?? [];
  const RESULT_TABS: TabDef[] = [
    { k: 'overview', label: 'Overview' },
    { k: 'questions', label: 'Questions', count: questions.length },
  ];

  return (
    <View style={styles.flex}>
      {/* Score hero */}
      <View style={styles.heroWrap}>
        <View style={[styles.heroCard, { borderColor: `${tone.solid}33` }]}>
          <GradientFill from={tone.solid} to={tone.ink} />
          <Ring value={acc} size={64} stroke={7} color="#fff" track="rgba(255,255,255,0.25)">
            <Text style={styles.heroRingText}>{acc}%</Text>
          </Ring>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.heroCorrect}>
              {s.right_answered}/{s.total_questions}{' '}
              <Text style={styles.heroCorrectSub}>correct</Text>
            </Text>
            <Text style={styles.heroMeta}>
              {s.wrong_answered} wrong · {s.unattempted_questions} skipped
            </Text>
          </View>
        </View>
      </View>

      <Tabs tabs={RESULT_TABS} active={tab} onChange={setTab} tone={tone} />

      <ScrollView contentContainerStyle={styles.resScroll} showsVerticalScrollIndicator={false}>
        {tab === 'overview' ? (
          <>
            <View
              style={[
                styles.msgCard,
                { backgroundColor: tone.soft, borderColor: `${tone.solid}33` },
              ]}
            >
              <Text style={[styles.msgText, { color: tone.ink }]}>{msg}</Text>
            </View>
            <View style={styles.tileRow}>
              <View style={styles.tile}>
                <Text style={styles.tileLbl}>YOU</Text>
                <Text style={styles.tileNum}>{acc}%</Text>
              </View>
              <View style={styles.tile}>
                <Text style={styles.tileLbl}>{hasPercentile ? 'PERCENTILE' : 'CORRECT'}</Text>
                <Text style={[styles.tileNum, { color: T.muted }]}>
                  {hasPercentile
                    ? `${Math.round(s.percentile)}th`
                    : `${s.right_answered}/${s.total_questions}`}
                </Text>
              </View>
            </View>
            {hasPercentile ? (
              <View style={styles.avgRow}>
                <PulseDot size={7} color={s.percentile >= 50 ? ST.success : ST.warning} />
                <Text
                  style={[styles.avgText, { color: s.percentile >= 50 ? ST.success : ST.warning }]}
                >
                  {s.percentile >= 50
                    ? `Ahead of ${Math.round(s.percentile)}% of the class`
                    : `Behind ${100 - Math.round(s.percentile)}% of the class`}
                </Text>
              </View>
            ) : null}
            <View style={styles.breakRow}>
              <View style={styles.breakTile}>
                <Text style={[styles.breakNum, { color: ST.success }]}>{s.right_answered}</Text>
                <Text style={styles.breakLbl}>Correct</Text>
              </View>
              <View style={styles.breakTile}>
                <Text style={[styles.breakNum, { color: ST.danger }]}>{s.wrong_answered}</Text>
                <Text style={styles.breakLbl}>Wrong</Text>
              </View>
              <View style={styles.breakTile}>
                <Text style={[styles.breakNum, { color: T.muted }]}>{s.unattempted_questions}</Text>
                <Text style={styles.breakLbl}>Skipped</Text>
              </View>
            </View>
          </>
        ) : questions.length ? (
          <View style={{ gap: 9 }}>
            {questions.map((qq, i) => (
              <ReviewCard key={qq.question_id ?? i} q={qq} index={i} onImagePress={onImagePress} />
            ))}
          </View>
        ) : (
          <Text style={styles.emptyReview}>
            Per-question review isn’t available for this session.
          </Text>
        )}
      </ScrollView>
    </View>
  );
};

export const LessonScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Rt>();
  const insets = useSafeAreaInsets();
  const tone = TEAL;
  // Live network state (LIT-S-007 / LIT-M-S-05): while offline, block option selection AND disable
  // Submit so the student is told up front — not only when they tap Submit. The @core request
  // chokepoint still guards the actual write; this is the pre-emptive UI gate the QA asked for.
  const { isConnected } = useNetwork();

  const live = useLiveAssessment({
    testId: params.testId,
    code: params.code,
    studentId: params.studentId,
    revealCorrect: params.revealCorrect,
    pacingMode: params.pacingMode,
    student: params.student,
  });

  const [viewer, setViewer] = useState<string | null>(null);
  const [result, setResult] = useState<LiveResultData | null>(null);
  const [resultLoading, setResultLoading] = useState(false);

  // Close any open full-screen image preview on ANY state change of the live question — the faculty
  // moving to a NEW question, the answer being revealed, the timer running out, the answer being
  // submitted, or the session ending — so the student never stays stuck on a stale image while the
  // question underneath has moved on. `live.phase` covers getready/live/timeout/reveal/completed;
  // isSubmitted covers the answered-while-live case phase doesn't distinguish. On the results screen
  // these are all stable, so a results-image tap is never auto-dismissed.
  useEffect(() => {
    setViewer(null);
  }, [live.question?.id, live.phase, live.isSubmitted]);
  const leavingRef = useRef(false); // set when WE navigate away (goHome) so beforeRemove allows it
  const confirmingRef = useRef(false); // a leave confirm is already open

  // Keep the device screen ON for the whole live runner (a student can read/think on one question
  // for minutes without touching the screen). This ALSO prevents the OS auto-lock — which used to
  // fire an AppState background and (with the old anti-cheat) end the test. Released on the results
  // screen / unmount.
  useKeepScreenAwake(!live.completed, 'live-lesson');

  const goHome = useCallback((): void => {
    leavingRef.current = true;
    (navigation.getParent() as { goBack: () => void } | undefined)?.goBack();
  }, [navigation]);

  // While the assessment is LIVE, confirm before leaving (leaving mid-class means missing
  // questions) via the app-standard popup. Leaving does NOT end the test — the student can rejoin
  // while it's still running (no endStudentTest) — so the copy says so.
  const requestExit = useCallback((): void => {
    if (live.completed) {
      goHome();
      return;
    }
    if (confirmingRef.current) return;
    confirmingRef.current = true;
    showConfirm({
      title: 'Leave the live class?',
      message:
        "The class is still live. You can rejoin while it's running, but you'll miss any questions asked in the meantime.",
      confirmText: 'Leave',
      cancelText: 'Stay',
      destructive: true,
      onConfirm: () => {
        confirmingRef.current = false;
        goHome();
      },
      onCancel: () => {
        confirmingRef.current = false;
      },
    });
  }, [live.completed, goHome]);

  // Reliably intercept ALL back navigation on native-stack — Android hardware back (the JS
  // BackHandler doesn't win here) and, on the results screen, route it to the Dashboard rather than
  // the module's internal pop. Our own goHome sets leavingRef so it isn't re-intercepted.
  useEffect(() => {
    const unsub = navigation.addListener('beforeRemove', (e) => {
      if (leavingRef.current) return;
      e.preventDefault();
      if (live.completed) {
        goHome();
        return;
      }
      requestExit();
    });
    return unsub;
  }, [navigation, live.completed, goHome, requestExit]);

  // NOTE: no background/AppState auto-end. Leaving or backgrounding NEVER ends or locks the test —
  // endStudentTest is one-way (blocks re-entry), so a screen-lock / Wi-Fi-toggle / accidental
  // background must not trip it. The student can always rejoin while the class is live (product
  // decision: "leaving keeps it joinable"). Integrity is handled faculty-side.

  // On faculty completion → fetch REST results (once).
  useEffect(() => {
    if (!live.completed || result || resultLoading) return;
    setResultLoading(true);
    void liveApi
      .getResult(params.testId)
      .then((r) => setResult(r?.data ?? null))
      .catch(() => undefined)
      .finally(() => setResultLoading(false));
  }, [live.completed, result, resultLoading, params.testId]);

  const q = live.question;
  const canSubmit = !live.isSubmitted && !live.isReveal && live.selectedId != null;
  const answered = live.selectedId != null;
  const answeredCorrect =
    answered && live.options.find((o) => o.id === live.selectedId)?.is_answer === 1;
  // Reveal outcome: correct (green) · wrong (red) · not answered (grey — "No answer", not "Wrong Answer").
  const revealTone = !answered ? T.mutedSoft : answeredCorrect ? ST.success : ST.danger;
  // LI-MOB-003: only say "Time's up" when the student's own timer actually ran out. If the question
  // was closed with time still on the clock (the faculty moved on early, or it's untimed), "Time's
  // up" is wrong — show just "No answer submitted".
  const revealLabel = !answered
    ? live.timedOut
      ? 'Time’s up — no answer submitted'
      : 'No answer submitted'
    : answeredCorrect
      ? 'Correct'
      : 'Wrong Answer';
  // Last question → the faculty ends (not advances) next, so the wait copy differs.
  const isLast = live.total > 0 && live.currentIndex >= live.total;

  // ── Completed → results ──
  if (live.completed) {
    return (
      <View style={styles.flex}>
        <ScreenWash soft={tone.soft} />
        <PageHeader title="Results" subtitle={params.title} onBack={goHome} tone={tone} />
        {result ? (
          <ResultsView data={result} tone={tone} onImagePress={setViewer} />
        ) : (
          <Loader label={resultLoading ? 'Loading your results…' : 'Test ended'} />
        )}
        <View style={[styles.footer, { paddingBottom: insets.bottom + 18 }]}>
          <PrimaryButton label="Back to home" tone={tone} onPress={goHome} height={46} />
        </View>
        {/* #16: full-screen preview for a tapped result image (must be a root overlay, not inside a
            card — the ImageViewer fills its parent). */}
        {viewer ? <ImageViewer uri={viewer} onClose={() => setViewer(null)} /> : null}
      </View>
    );
  }

  // ── Waiting / timeout / live ──
  return (
    <View style={styles.flex}>
      <ScreenWash soft={tone.soft} />
      <PageHeader
        title={params.title}
        subtitle="Live Interactive Teaching"
        onBack={requestExit}
        tone={tone}
      />

      {live.clockError ? (
        /* Device date moved to the PAST mid-assessment → block answering until it's fixed. */
        <ClockErrorBlock onRetry={live.recheckClock} tone={tone} />
      ) : live.phase === 'getready' ? (
        /* Get-ready lead-in before the question starts (faculty publishes ques_published_time ~10s
           ahead). Big countdown = ques_published_time − now; flips to the live question at 0. */
        <View style={styles.getReadyBox}>
          <Text style={[styles.getReadyNum, { color: tone.solid }]}>{live.getReadyLeft ?? ''}</Text>
          <Text style={styles.getReadyTitle}>Question {live.currentIndex} starts in…</Text>
          <Text style={styles.getReadyHint}>Get ready</Text>
        </View>
      ) : live.phase === 'waiting' || !q ? (
        // The lobby only enters here once the faculty has started (current_question > 0), so this
        // branch is really just the brief post-navigation load gap while the bank + first snapshot
        // arrive. Show a neutral loader (not "waiting for faculty") so the hand-off doesn't flash a
        // different-looking intermediate screen before the get-ready / question paints.
        <Loader label="Starting…" />
      ) : (
        <>
          <LiveProgressBar
            qIdx={live.currentIndex - 1}
            total={live.total}
            timeLeft={live.remainingSec ?? 0}
            tone={tone}
          />
          <ScrollView contentContainerStyle={styles.qBody} showsVerticalScrollIndicator={false}>
            <Text style={styles.qNum}>Question {live.currentIndex}</Text>
            {isRichContent(q.name ?? '') ? (
              <RichText value={q.name ?? ''} fontSize={16} onImagePress={setViewer} />
            ) : (
              <Text style={styles.qText}>{q.name}</Text>
            )}
            {/* Question image shown inline (LIT-S-009), tap to zoom — not a "View image" text link. */}
            {q.question_image ? (
              <InlineImage
                uri={q.question_image}
                height={200}
                onPress={() => setViewer(q.question_image!)}
              />
            ) : null}

            {live.isReveal ? (
              /* ── Reveal (immediate mode) — correct/wrong + review + why ── */
              <View style={{ marginTop: 14 }}>
                <View
                  style={[
                    styles.revealChip,
                    { backgroundColor: !answered ? T.surfaceAlt : `${revealTone}14` },
                  ]}
                >
                  {answeredCorrect ? (
                    <Icon.check size={15} color={ST.success} />
                  ) : answered ? (
                    <Icon.x size={14} color={ST.danger} />
                  ) : (
                    <Icon.clock size={14} color={T.mutedSoft} />
                  )}
                  <Text style={[styles.revealChipText, { color: revealTone }]}>{revealLabel}</Text>
                </View>
                <View style={{ gap: 8 }}>
                  {live.options.map((opt, i) => (
                    <OptionRow
                      key={opt.id ?? i}
                      opt={opt}
                      index={i}
                      selected={live.selectedId === opt.id}
                      reveal
                      disabled
                      onPress={() => undefined}
                      onImage={setViewer}
                    />
                  ))}
                </View>
                {q.presentation_notes ? (
                  <View style={styles.whyCard}>
                    <Text style={styles.whyText}>
                      <Text style={styles.whyLabel}>Why: </Text>
                      {q.presentation_notes.replace(/<[^>]+>/g, '')}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.waitFooter}>
                  <PulseDot size={7} color={tone.solid} />
                  <Text style={styles.waitFooterText}>
                    {isLast
                      ? 'Wrapping up…'
                      : live.pauseLeft != null && live.pauseLeft > 0
                        ? `Next question in ${mmss(live.pauseLeft)}…`
                        : live.autoPaced
                          ? 'Loading the next question…'
                          : 'Waiting for your faculty to continue…'}
                  </Text>
                </View>
              </View>
            ) : live.isSubmitted ? (
              /* ── Answered, waiting (immediate vs end placeholder) ── */
              <AnsweredWaiting
                revealMode={live.revealMode}
                neverGraded={live.neverGraded}
                autoPaced={live.autoPaced}
                autoSubmitted={live.autoSubmitted}
                remainingSec={live.remainingSec}
                pauseLeft={live.pauseLeft}
                isLast={isLast}
                tone={tone}
              />
            ) : live.phase === 'timeout' ? (
              /* ── Timed out with NO answer — show the "Time's up" locked state, NOT the answerable
                 options (web parity: options never linger past the timer). ── */
              <TimedOutWaiting
                revealMode={live.revealMode}
                neverGraded={live.neverGraded}
                autoPaced={live.autoPaced}
                pauseLeft={live.pauseLeft}
                isLast={isLast}
                tone={tone}
              />
            ) : (
              /* ── Answering — selectable options ── */
              <>
                <View style={{ gap: 8, marginTop: 14 }}>
                  {live.options.map((opt, i) => (
                    <OptionRow
                      key={opt.id ?? i}
                      opt={opt}
                      index={i}
                      selected={live.selectedId === opt.id}
                      reveal={false}
                      disabled={!isConnected}
                      onPress={() => opt.id != null && live.select(opt.id)}
                      onImage={setViewer}
                    />
                  ))}
                </View>
                <Text style={styles.autoLockHint}>
                  {!isConnected
                    ? 'You’re offline — reconnect to select and submit your answer.'
                    : 'Locks automatically when the timer ends.'}
                </Text>
              </>
            )}
          </ScrollView>

          {!live.isReveal && !live.isSubmitted && live.phase !== 'timeout' ? (
            <View style={[styles.footer, { paddingBottom: insets.bottom + 18 }]}>
              <PrimaryButton
                label="Submit answer"
                tone={tone}
                // Disabled while offline (LIT-S-007) so the student sees the blocked state before
                // tapping. ensureOnline() in onPress stays as a final guard (shows the standard
                // offline alert) so the answer is never locked in without connectivity (LIT-M-S-05).
                disabled={!canSubmit || !isConnected}
                onPress={() => {
                  if (ensureOnline()) live.submit();
                }}
                height={46}
              />
            </View>
          ) : null}
        </>
      )}

      {viewer ? <ImageViewer uri={viewer} onClose={() => setViewer(null)} /> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: T.bg },
  // get-ready interstitial ("Question N starts in… / <count> / Get ready")
  getReadyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  getReadyNum: { fontFamily: FONTS.serif, fontSize: 72, lineHeight: 78 },
  getReadyTitle: {
    fontFamily: FONTS.sansBold,
    fontSize: 22,
    color: T.ink,
    letterSpacing: -0.3,
    marginTop: 10,
    textAlign: 'center',
  },
  getReadyHint: { fontFamily: FONTS.mono, fontSize: 14, color: T.muted, marginTop: 8 },
  qBody: { padding: 18, paddingBottom: 30 },
  qNum: {
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    color: T.muted,
    letterSpacing: 0.4,
    marginBottom: 8,
  },
  qText: { fontFamily: FONTS.sans, fontSize: 16, color: T.ink, lineHeight: 24 },
  optRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  optLetter: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optText: { fontFamily: FONTS.sans, fontSize: 13.5, color: T.ink, lineHeight: 20 },
  autoLockHint: {
    fontFamily: FONTS.sans,
    fontSize: 11,
    color: T.mutedSoft,
    textAlign: 'center',
    marginTop: 10,
  },
  // answered-waiting placeholder
  lockedChip: {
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
  lockedChipText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: ST.success },
  waitCard: {
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 22,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  waitCardIcon: {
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
  waitCardHead: {
    fontFamily: FONTS.sansSemibold,
    fontSize: 13.5,
    color: T.ink,
    textAlign: 'center',
  },
  waitCardSub: {
    fontFamily: FONTS.sans,
    fontSize: 12,
    color: T.muted,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 4,
  },
  waitFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
  },
  waitFooterText: { fontFamily: FONTS.sans, fontSize: 12, color: T.mutedSoft, textAlign: 'center' },
  // reveal
  revealChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 999,
    marginBottom: 14,
    marginTop: 14,
  },
  revealChipText: { fontFamily: FONTS.sansBold, fontSize: 13 },
  whyCard: {
    backgroundColor: TEAL.soft,
    borderWidth: 1,
    borderColor: `${TEAL.solid}33`,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginTop: 12,
  },
  whyText: { fontFamily: FONTS.sans, fontSize: 12, color: T.muted, lineHeight: 19 },
  whyLabel: { fontFamily: FONTS.sansSemibold, color: TEAL.ink },
  footer: { paddingHorizontal: 18, paddingBottom: 18, paddingTop: 6 },
  // ── Results: score hero ──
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
  // ── Results: tab content ──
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
  tileLbl: {
    fontFamily: FONTS.mono,
    fontSize: 9,
    color: T.mutedSoft,
    letterSpacing: 0.3,
  },
  tileNum: { fontFamily: FONTS.monoBold, fontSize: 20, color: T.ink, marginTop: 3 },
  avgRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 2 },
  avgText: { fontFamily: FONTS.sansSemibold, fontSize: 12 },
  breakRow: { flexDirection: 'row', gap: 9 },
  breakTile: {
    flex: 1,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  breakNum: { fontFamily: FONTS.monoBold, fontSize: 22 },
  breakLbl: { fontFamily: FONTS.sans, fontSize: 11, color: T.muted, marginTop: 3 },
  // ── Results: question review cards ──
  revCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderLeftWidth: 3,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  revHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  revBadge: {
    width: 22,
    height: 22,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  revQ: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: T.ink, lineHeight: 18 },
  // Number + question body on one line (LIT-S-011).
  revQRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  revQNum: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: T.ink, lineHeight: 18 },
  revDash: { width: 9, height: 2, borderRadius: 1, backgroundColor: T.mutedSoft },
  revAns: { fontFamily: FONTS.sans, fontSize: 11.5, marginTop: 6, lineHeight: 16 },
  revAnsStrong: { fontFamily: FONTS.sansBold },
  revCorrect: {
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    color: ST.success,
    marginTop: 2,
    lineHeight: 16,
  },
  // ── Results: full option list per review card (LIT-M-S-14) ──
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
  revOptLetter: { fontFamily: FONTS.monoBold, fontSize: 11, color: T.muted },
  revOptText: { fontFamily: FONTS.sans, fontSize: 12, color: T.ink, lineHeight: 17 },
  revOptTag: { fontFamily: FONTS.sansBold, fontSize: 10, letterSpacing: 0.2 },
  emptyReview: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.muted,
    textAlign: 'center',
    marginTop: 30,
  },
});
