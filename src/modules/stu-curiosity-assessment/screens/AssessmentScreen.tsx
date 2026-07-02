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
import { showConfirm } from '@core/utils';

import {
  Bar,
  GradingCard,
  HexIcon,
  Passage,
  QCard,
  Spinner,
  TimeWarningToast,
} from '../components';
import {
  useAskQuestion,
  useCuriosityAssessment,
  useSubmitAttempt,
} from '../hooks/useStuCuriosityAssessment';
import { Icon } from '../Icons';
import { SCRIPTED_QUESTION_COUNT } from '../services/stuCuriosityAssessmentApi';
import { FONTS, PRIMARY, ST, T } from '../theme';
import type { CuriosityQuestionResult, StuCuriosityAssessmentStackParamList } from '../types';

type Nav = NativeStackNavigationProp<StuCuriosityAssessmentStackParamList, 'Assessment'>;
type Route = RouteProp<StuCuriosityAssessmentStackParamList, 'Assessment'>;

const fmtClock = (totalSec: number): string =>
  `${String(Math.floor(totalSec / 60)).padStart(2, '0')}:${String(totalSec % 60).padStart(2, '0')}`;

export const AssessmentScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const { data } = useCuriosityAssessment(params.assessmentId);
  const askQuestion = useAskQuestion();
  const submitAttempt = useSubmitAttempt();

  const [tab, setTab] = useState<'reading' | 'questions'>('reading');
  const [asked, setAsked] = useState<CuriosityQuestionResult[]>([]);
  const [openId, setOpenId] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [pendingText, setPendingText] = useState('');
  const [sec, setSec] = useState<number | null>(null);
  const [showTimeWarning, setShowTimeWarning] = useState(false);
  const finishedRef = useRef(false);
  const timeWarnedRef = useRef(false);
  const scrollRef = useRef<ScrollView>(null);

  // Start the countdown once the assessment (and its duration) is loaded.
  useEffect(() => {
    if (data && sec === null) setSec(data.estMin * 60);
  }, [data, sec]);

  // Keep the newest item in view: scroll down when grading starts (the
  // GradingCard mounts as the last item) and again once it's replaced by the
  // scored QCard. Scoped to these two triggers (not a generic content-size
  // listener) so expanding an EARLIER question's own breakdown doesn't yank
  // the scroll position away from what the student is reviewing.
  useEffect(() => {
    if (askQuestion.isPending) {
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    }
  }, [askQuestion.isPending]);
  useEffect(() => {
    if (asked.length > 0) {
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    }
  }, [asked.length]);

  const finish = (reason: 'time' | 'ended'): void => {
    if (finishedRef.current || !data) return;
    finishedRef.current = true;
    const timeUsed = data.estMin * 60 - (sec ?? 0);
    submitAttempt.mutate(
      { assessmentId: data.id, asked: asked.length, timeUsed, reason },
      {
        onSuccess: (attempt) => {
          navigation.replace('Submitted', {
            assessmentId: data.id,
            asked: attempt.asked,
            best: attempt.best,
            timeUsed: attempt.timeUsed,
            reason: attempt.reason,
          });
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

  if (!data || sec === null) {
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

  const target = data.questionsTarget;
  const scriptDone = asked.length >= SCRIPTED_QUESTION_COUNT;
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
    if (askQuestion.isPending || scriptDone || !draft.trim()) return;
    const text = draft.trim();
    setPendingText(text);
    setDraft('');
    askQuestion.mutate(
      { assessmentId: data.id, index: asked.length, text },
      {
        onSuccess: (result) => {
          setAsked((prev) => [...prev, result]);
          setOpenId(result.id);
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
              {data.title}
            </Text>
            <Text style={styles.topSub}>
              {data.course} · {data.chapter}
            </Text>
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

      <ScrollView
        ref={scrollRef}
        style={styles.flex1}
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
      >
        {tab === 'reading' ? (
          <>
            <Passage blocks={data.passage} />
            <Touchable onPress={() => setTab('questions')} style={styles.readingCta}>
              <Text style={styles.readingCtaText}>
                {asked.length > 0 ? 'Back to your questions' : 'Back to your questions'}
              </Text>
              <Icon.arrowRight size={15} color="#fff" />
            </Touchable>
          </>
        ) : (
          <View style={{ gap: 13 }}>
            {asked.length === 0 && !askQuestion.isPending ? (
              <View style={styles.emptyCard}>
                <HexIcon size={52} colors={[PRIMARY.solid, PRIMARY.ink]}>
                  <Icon.sparkles size={22} color="#fff" />
                </HexIcon>
                <Text style={styles.emptyTitle}>
                  Read it through, then <Text style={styles.emptyTitleItalic}>ask</Text>.
                </Text>
                <Text style={styles.emptyBody}>
                  Ask up to five questions. Strong ones compare ideas or stress-test a defense.
                </Text>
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
            {askQuestion.isPending ? <GradingCard text={pendingText} /> : null}
          </View>
        )}
      </ScrollView>

      {tab === 'questions' ? (
        <View style={[styles.composer, { paddingBottom: insets.bottom + 12 }]}>
          {scriptDone ? (
            <Touchable onPress={confirmEnd} style={styles.submitBtn}>
              <Icon.check size={15} color="#fff" />
              <Text style={styles.submitBtnText}>Submit assessment</Text>
            </Touchable>
          ) : (
            <>
              <View style={styles.composerRow}>
                <TextInput
                  value={askQuestion.isPending ? pendingText : draft}
                  onChangeText={setDraft}
                  editable={!askQuestion.isPending}
                  multiline
                  numberOfLines={2}
                  placeholder={
                    asked.length === 0 ? 'Ask your first question…' : 'Ask your next question…'
                  }
                  placeholderTextColor={T.mutedSoft}
                  style={[
                    styles.composerInput,
                    askQuestion.isPending && styles.composerInputGrading,
                  ]}
                />
                <Touchable
                  accessibilityLabel="Ask"
                  onPress={submitQuestion}
                  disabled={askQuestion.isPending || !draft.trim()}
                  style={[
                    styles.composerSend,
                    askQuestion.isPending && { backgroundColor: T.line },
                  ]}
                >
                  {askQuestion.isPending ? (
                    <Spinner size={16} color="#fff" />
                  ) : (
                    <Icon.arrowUp size={18} color="#fff" />
                  )}
                </Touchable>
              </View>
              <Text style={styles.composerHint}>
                {asked.length === 0
                  ? 'SCORING STARTS ON Q1'
                  : `BEST ${Math.max(...asked.map((q) => q.score)).toFixed(2)} · ${target - asked.length} LEFT`}
              </Text>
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
  readingCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 46,
    borderRadius: 9,
    backgroundColor: PRIMARY.solid,
    marginTop: 18,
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
  composerHint: {
    fontSize: 11,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    letterSpacing: 0.3,
    marginTop: 9,
  },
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
