// Assessment — the read + ask flow (prototype "Assessment"). Countdown timer,
// Reading/Questions tabs, scripted AI-scored questions, end/submit via the
// shared showConfirm() (CLAUDE.md: never roll a custom confirm sheet).
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
// RN's KeyboardAvoidingView no-ops on Android (behavior=undefined); the keyboard-
// controller one avoids the keyboard correctly on both platforms (KeyboardProvider
// is mounted in AppProviders) — same fix as casestudy/screens/CaseStudyScreen.tsx.
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader, Touchable } from '@core/components';
import { hideLoader, showConfirm, showLoader, showToast } from '@core/utils';

import {
  Bar,
  Chip,
  GradingCard,
  HexIcon,
  PdfReading,
  QCard,
  Spinner,
  TimeWarningToast,
} from '../components';
import {
  useCuriosityAttemptLive,
  useGradeQuestion,
  useSubmitCuriosity,
} from '../hooks/useStuCuriosityAssessment';
import { Icon } from '../Icons';
import { FONTS, PRIMARY, ST, T } from '../theme';
import type {
  CuriosityLiveCard,
  CuriosityQuestionResult,
  StuCuriosityAssessmentStackParamList,
} from '../types';

type Nav = NativeStackNavigationProp<StuCuriosityAssessmentStackParamList, 'Assessment'>;
type Route = RouteProp<StuCuriosityAssessmentStackParamList, 'Assessment'>;

const fmtClock = (totalSec: number): string =>
  `${String(Math.floor(totalSec / 60)).padStart(2, '0')}:${String(totalSec % 60).padStart(2, '0')}`;

// Already-scored cards (from a resumed session, or a just-graded question) carry
// no coaching fields yet — those are results-only.
const cardToQuestion = (c: CuriosityLiveCard): CuriosityQuestionResult => ({
  id: c.question_number,
  text: c.question_text,
  score: c.score,
  verdict: c.verdict,
  relevance: c.relevance_score,
  depth: c.depth_score,
  bloom: c.blooms_score,
  nudge: '',
  stronger: '',
});

const cardsToQuestions = (cards: CuriosityLiveCard[]): CuriosityQuestionResult[] =>
  cards.map(cardToQuestion);

export const AssessmentScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const { data, isError, error } = useCuriosityAttemptLive(params.assessmentId);
  const gradeQuestion = useGradeQuestion();
  const submitCuriosity = useSubmitCuriosity();

  const [tab, setTab] = useState<'reading' | 'questions'>('reading');
  const [asked, setAsked] = useState<CuriosityQuestionResult[]>([]);
  const [openId, setOpenId] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [pendingText, setPendingText] = useState('');
  const [questionError, setQuestionError] = useState<string | null>(null);
  // 409 — question limit reached / assessment closed / already submitted:
  // "stop input" per FRONTEND_HANDOFF_FINAL.md §2.2.
  const [closed, setClosed] = useState(false);
  const [sec, setSec] = useState<number | null>(null);
  const [showTimeWarning, setShowTimeWarning] = useState(false);
  const finishedRef = useRef(false);
  const timeWarnedRef = useRef(false);
  const scrollRef = useRef<ScrollView>(null);
  const initialSecRef = useRef<number | null>(null);
  const cardsInitRef = useRef(false);
  const redirectedRef = useRef(false);

  // mode=live can't be entered (403 not assigned; 409 already submitted / assessment
  // closed / not open / reading still preparing) — block the screen and leave the
  // whole assessment flow instead of the global error popup (see
  // useCuriosityAttemptLive). `getParent()?.goBack()` (not `popToTop()`) so this
  // returns to wherever the student entered from — the module's own list screen,
  // or Activity Wall when opened directly at Intro/Assessment.
  useEffect(() => {
    if (isError && !redirectedRef.current) {
      redirectedRef.current = true;
      showToast(typeof error.details === 'string' ? error.details : 'Something went wrong.');
      navigation.getParent()?.goBack();
    }
  }, [isError, error, navigation]);

  // Anchor the countdown to the server's remaining time once the attempt loads.
  useEffect(() => {
    if (data && sec === null) {
      setSec(data.seconds_remaining);
      initialSecRef.current = data.seconds_remaining;
    }
  }, [data, sec]);

  // Resume any already-scored questions from a previous session (mode=live's
  // `cards`) — once, so re-renders don't stomp on newly-asked questions.
  useEffect(() => {
    if (data && data.cards.length > 0 && !cardsInitRef.current) {
      cardsInitRef.current = true;
      setAsked(cardsToQuestions(data.cards));
    }
  }, [data]);

  // Keep the newest item in view: scroll down when grading starts (the
  // GradingCard mounts as the last item) and again once it's replaced by the
  // scored QCard. Scoped to these two triggers (not a generic content-size
  // listener) so expanding an EARLIER question's own breakdown doesn't yank
  // the scroll position away from what the student is reviewing.
  useEffect(() => {
    if (gradeQuestion.isPending) {
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    }
  }, [gradeQuestion.isPending]);
  useEffect(() => {
    if (asked.length > 0) {
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    }
  }, [asked.length]);

  const finish = (reason: 'time' | 'ended'): void => {
    if (finishedRef.current || !data) return;
    finishedRef.current = true;
    const timeUsed = (initialSecRef.current ?? 0) - (sec ?? 0);
    const best = asked.length ? Math.max(...asked.map((q) => q.score)) : 0;
    // Global blocking loader for the duration of the mutating call (CLAUDE.md
    // "shared global overlays" rule) — it's a full-screen overlay, so it also
    // stops a stray tap from reaching whatever renders next while this is in flight.
    showLoader('Submitting…');
    submitCuriosity.mutate(
      { id: data.id, reason: reason === 'time' ? 'timer' : 'button' },
      {
        onSuccess: (result) => {
          navigation.replace('Submitted', {
            assessmentId: String(data.id),
            asked:
              typeof result.questions_submitted === 'number'
                ? result.questions_submitted
                : asked.length,
            best,
            timeUsed,
            reason,
          });
        },
        // A real submit can genuinely fail (network/server) — let the student retry
        // instead of getting stuck (finishedRef would otherwise block every retry).
        // The global error popup shows the server message (no meta:silent here).
        onError: () => {
          finishedRef.current = false;
        },
        onSettled: () => {
          hideLoader();
        },
      },
    );
  };

  // Whole-attempt timer — counts down to 0, then auto-submits (no confirmation).
  useEffect(() => {
    if (sec === null) return;
    if (sec <= 0) {
      finish('time');
      return;
    }
    const t = setTimeout(() => setSec((s) => (s ?? 1) - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sec]);

  // One-time "1 minute left" notice — fires the instant the countdown crosses
  // under 60s, not on every tick while it stays there.
  useEffect(() => {
    if (sec !== null && sec <= 60 && !timeWarnedRef.current) {
      timeWarnedRef.current = true;
      setShowTimeWarning(true);
    }
  }, [sec]);

  if (isError || !data || sec === null) {
    return (
      <View style={styles.screen}>
        <Loader
          label="Loading assessment…"
          color={PRIMARY.solid}
          labelStyle={{ fontFamily: FONTS.serif }}
        />
      </View>
    );
  }

  const target = data.question_count;
  const reachedTarget = asked.length >= target;
  const lowTime = sec <= 60;

  const confirmEnd = (): void => {
    if (asked.length === 0) {
      showConfirm({
        title: 'Leave the assessment?',
        message: 'You haven’t asked anything yet — nothing will be submitted.',
        confirmText: 'Leave assessment',
        cancelText: 'Keep going',
        destructive: true,
        onConfirm: () => navigation.goBack(),
      });
      return;
    }
    const atTarget = asked.length >= target;
    showConfirm({
      title: atTarget ? 'Submit the assessment?' : 'Are you sure you want to end?',
      message: atTarget
        ? `Your ${asked.length} response${asked.length !== 1 ? 's' : ''} will be submitted for evaluation and can’t be changed. Results are released once grading is complete.`
        : `Your ${asked.length} response${asked.length !== 1 ? 's' : ''} will be submitted for evaluation and can’t be changed. Any remaining questions will be left unanswered. Results are released once grading is complete.`,
      confirmText: atTarget ? 'Yes, submit' : 'Yes, end the assessment',
      cancelText: 'Keep going',
      destructive: true,
      onConfirm: () => finish('ended'),
    });
  };

  const submitQuestion = (): void => {
    if (gradeQuestion.isPending || reachedTarget || closed || !draft.trim()) return;
    const text = draft.trim();
    setQuestionError(null);
    setPendingText(text);
    setDraft('');
    gradeQuestion.mutate(
      { id: data.id, question: text },
      {
        onSuccess: (card) => {
          setAsked((prev) => [...prev, cardToQuestion(card)]);
          setOpenId(card.question_number);
        },
        onError: (error) => {
          const message = typeof error.details === 'string' ? error.details : null;
          if (error.status === 409) {
            // Question limit reached / assessment closed / already submitted — stop input.
            setClosed(true);
            setQuestionError(message ?? 'This assessment is closed.');
          } else {
            // 422 (guard-rejected, no slot consumed) / 503 (temporary) / anything
            // unexpected — restore the draft so they can edit and retry.
            setQuestionError(message ?? 'Something went wrong. Please try again.');
            setDraft(text);
          }
        },
      },
    );
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding" keyboardVerticalOffset={0}>
      <TimeWarningToast
        visible={showTimeWarning}
        message="Only 1 minute left — wrap up your question."
        topInset={insets.top}
        onDismiss={() => setShowTimeWarning(false)}
      />
      <View style={[styles.topBar, { paddingTop: insets.top + 10 }]}>
        <View style={styles.topBarRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.topTitle} numberOfLines={1}>
              {data.name}
            </Text>
            {/* Not returned by the live endpoint yet — blank until it is. */}
            <Text style={styles.topSub}>{''}</Text>
          </View>
          <View style={[styles.clockPill, lowTime && { backgroundColor: ST.dangerSoft }]}>
            <Icon.clock size={13} color={lowTime ? ST.danger : T.muted} />
            <Text style={[styles.clockText, lowTime && { color: ST.danger }]}>{fmtClock(sec)}</Text>
          </View>
          <Touchable accessibilityLabel="End assessment" onPress={confirmEnd} style={styles.endBtn}>
            <Icon.flag size={13} color={T.muted} />
            <Text style={styles.endBtnText}>End</Text>
          </Touchable>
        </View>
        <View style={styles.progressRow}>
          <Text style={styles.progressLabel}>
            Asked {asked.length} / {target}
          </Text>
          <View style={{ flex: 1 }}>
            <Bar
              value={(asked.length / target) * 100}
              color={PRIMARY.solid}
              height={5}
              track={T.surfaceAlt}
            />
          </View>
        </View>
      </View>

      <View style={styles.tabsRow}>
        {(
          [
            ['reading', 'Reading'],
            ['questions', `Questions · ${asked.length}/${target}`],
          ] as const
        ).map(([id, label]) => (
          <Touchable
            key={id}
            onPress={() => setTab(id)}
            style={[styles.tabBtn, tab === id && styles.tabBtnActive]}
          >
            <Text style={[styles.tabLabel, tab === id && styles.tabLabelActive]}>{label}</Text>
          </Touchable>
        ))}
      </View>
      <View style={styles.tabsDivider} />

      {tab === 'reading' ? (
        // Its own fixed-size pane, NOT inside the questions ScrollView below —
        // react-native-pdf needs an explicit width/height and manages its own
        // multi-page scrolling; nesting it in another ScrollView breaks paging.
        <View style={styles.readingPane}>
          <PdfReading url={data.reading_url} />
          <View style={[styles.readingFooter, { paddingBottom: insets.bottom + 12 }]}>
            <Touchable onPress={() => setTab('questions')} style={styles.readingCta}>
              <Text style={styles.readingCtaText}>Back to your questions</Text>
              <Icon.arrowRight size={15} color="#fff" />
            </Touchable>
          </View>
        </View>
      ) : (
        <ScrollView
          ref={scrollRef}
          style={styles.flex1}
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
        >
          <View style={{ gap: 13 }}>
            {asked.length === 0 && !gradeQuestion.isPending ? (
              <View style={styles.emptyCard}>
                <HexIcon size={52} colors={[PRIMARY.solid, PRIMARY.ink]}>
                  <Icon.sparkles size={22} color="#fff" />
                </HexIcon>
                <Text style={styles.emptyTitle}>
                  Read it through, then <Text style={styles.emptyTitleItalic}>ask</Text>.
                </Text>
                <Text style={styles.emptyBody}>
                  Ask up to {target} question{target !== 1 ? 's' : ''}. Strong ones compare ideas or
                  stress-test a defense.
                </Text>
                <View style={styles.emptyChipsRow}>
                  {['mechanism', 'comparison', 'defense'].map((word) => (
                    <Chip key={word} bg={PRIMARY.soft} color={PRIMARY.ink}>
                      + {word}
                    </Chip>
                  ))}
                </View>
              </View>
            ) : null}
            {asked.map((q, i) => (
              <QCard
                key={q.id}
                q={q}
                n={i + 1}
                coaching={false}
                open={openId === q.id}
                onToggle={() => setOpenId((o) => (o === q.id ? null : q.id))}
              />
            ))}
            {gradeQuestion.isPending ? <GradingCard text={pendingText} /> : null}
          </View>
        </ScrollView>
      )}

      {tab === 'questions' ? (
        <View style={[styles.composer, { paddingBottom: insets.bottom + 12 }]}>
          {closed ? (
            <View style={styles.closedBanner}>
              <Icon.flag size={14} color={ST.danger} />
              <Text style={styles.closedBannerText}>{questionError}</Text>
            </View>
          ) : reachedTarget ? (
            <Touchable onPress={confirmEnd} style={styles.submitBtn}>
              <Icon.check size={15} color="#fff" />
              <Text style={styles.submitBtnText}>Submit assessment</Text>
            </Touchable>
          ) : (
            <>
              <View style={styles.composerRow}>
                <TextInput
                  value={gradeQuestion.isPending ? pendingText : draft}
                  onChangeText={setDraft}
                  editable={!gradeQuestion.isPending}
                  multiline
                  numberOfLines={2}
                  placeholder={
                    asked.length === 0 ? 'Ask your first question…' : 'Ask your next question…'
                  }
                  placeholderTextColor={T.mutedSoft}
                  style={[
                    styles.composerInput,
                    gradeQuestion.isPending && styles.composerInputGrading,
                  ]}
                />
                <Touchable
                  accessibilityLabel="Ask"
                  onPress={submitQuestion}
                  disabled={gradeQuestion.isPending || !draft.trim()}
                  style={[
                    styles.composerSend,
                    gradeQuestion.isPending && { backgroundColor: T.line },
                    !gradeQuestion.isPending && !draft.trim() && styles.composerSendDisabled,
                  ]}
                >
                  {gradeQuestion.isPending ? (
                    <Spinner size={16} color="#fff" />
                  ) : (
                    <Icon.arrowUp size={18} color="#fff" />
                  )}
                </Touchable>
              </View>
              {questionError ? (
                <Text style={styles.composerError}>{questionError}</Text>
              ) : (
                <Text style={styles.composerHint}>
                  {asked.length === 0
                    ? 'SCORING STARTS ON Q1'
                    : `BEST ${Math.max(...asked.map((q) => q.score)).toFixed(2)} · ${target - asked.length} LEFT`}
                </Text>
              )}
            </>
          )}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  flex1: { flex: 1 },
  topBar: {
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  topBarRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  topTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  topSub: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  clockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: 999,
    backgroundColor: T.surfaceAlt,
  },
  clockText: { fontFamily: FONTS.monoBold, fontSize: 14, color: T.ink },
  endBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 34,
    paddingHorizontal: 13,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
  },
  endBtnText: { fontFamily: FONTS.sansBold, fontSize: 12.5, color: T.ink },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 10 },
  progressLabel: { fontSize: 11, fontFamily: FONTS.monoBold, color: T.muted },
  tabsRow: { flexDirection: 'row', gap: 3, paddingHorizontal: 16, paddingTop: 8 },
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
  tabsDivider: { height: 1, backgroundColor: T.line },
  body: { padding: 16, paddingBottom: 24 },
  readingPane: { flex: 1 },
  readingFooter: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  readingCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 46,
    borderRadius: 9,
    backgroundColor: PRIMARY.solid,
  },
  readingCtaText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: '#fff' },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 18,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
  },
  emptyTitle: {
    fontFamily: FONTS.serif,
    fontSize: 18,
    color: T.ink,
    marginTop: 13,
    letterSpacing: -0.2,
  },
  emptyTitleItalic: { fontFamily: FONTS.serifItalic, letterSpacing: 0.3 },
  emptyBody: { fontSize: 13, color: T.muted, lineHeight: 20, marginTop: 7, textAlign: 'center' },
  emptyChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 14,
  },
  composer: {
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
    paddingHorizontal: 14,
    paddingTop: 10,
  },
  composerRow: { flexDirection: 'row', gap: 9, alignItems: 'flex-end' },
  composerInput: {
    flex: 1,
    minHeight: 46,
    maxHeight: 110,
    borderWidth: 1.5,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: T.ink,
    backgroundColor: T.bg,
  },
  // While grading, the composer shows the just-submitted (locked) question —
  // tint it so it visibly reads as "sent, awaiting score" rather than editable.
  composerInputGrading: { backgroundColor: PRIMARY.soft, borderColor: `${PRIMARY.solid}40` },
  composerSend: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: PRIMARY.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerSendDisabled: { opacity: 0.45 },
  composerHint: {
    fontSize: 11,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    letterSpacing: 0.3,
    marginTop: 9,
  },
  composerError: {
    fontSize: 11.5,
    fontFamily: FONTS.sansMedium,
    color: ST.danger,
    marginTop: 9,
  },
  closedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    height: 48,
    paddingHorizontal: 13,
    borderRadius: 12,
    backgroundColor: ST.dangerSoft,
  },
  closedBannerText: { flex: 1, fontSize: 12.5, fontFamily: FONTS.sansMedium, color: ST.danger },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 48,
    borderRadius: 12,
    backgroundColor: PRIMARY.solid,
  },
  submitBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 15, color: '#fff' },
});
