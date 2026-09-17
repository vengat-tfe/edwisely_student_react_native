// Exam phase of the runner — prototype AdaptiveExam: top bar (exit, subject, clock),
// progress row, question + options, End / Next footer. Extends the prototype's
// single-choice UI to the API's field_type 2 (multi) and 3 (numeric input).
//
// While the student is answering, this is a full-screen immersive view: the status bar and
// (Android) navigation bar are hidden via <SystemBars/>. It's mounted ONLY in the exam phase,
// so leaving to results/boot/close pops the stack entry and restores the bars automatically.
import { useEffect, useRef, useState } from 'react';
import { Image, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SystemBars } from 'react-native-edge-to-edge';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isRichContent, RichText } from '@modules/assessments';
import { Skeleton, Touchable } from '@core/components';
import { useNetwork } from '@core/hooks';

import { Bar, PrimaryButton } from '../components';
import { QuestionContent } from '../components/QuestionContent';
import { Icon } from '../Icons';
import { DIFF_META, fmtElapsed, FONTS, inkOn, ST, T, type Tone } from '../theme';
import { DIFF_BY_LEVEL, type Question, type TopicObj } from '../types';
import type { TestRunner } from '../hooks/useTestRunner';

/** The value logResponse expects for the current selection (undefined = nothing yet). */
const buildSelection = (
  q: Question,
  selIds: number[],
  numText: string,
): string | number | undefined => {
  if (q.field_type === 3) {
    const v = numText.trim();
    return v.length > 0 ? v : undefined;
  }
  if (q.field_type === 2) {
    return selIds.length > 0 ? JSON.stringify([...selIds].sort((a, b) => a - b)) : undefined;
  }
  return selIds[0];
};

/** Question-shaped shimmer shown in place of the question + options while an answer is being
 *  submitted and the next question is loading — replaces the global blocking loader so the
 *  transition reads as the screen refreshing in place (eyebrow line, ~3 question lines, options). */
const QuestionShimmer = (): JSX.Element => (
  <View>
    <Skeleton width="42%" height={11} radius={5} style={{ marginBottom: 14 }} />
    <Skeleton width="100%" height={18} radius={6} style={{ marginBottom: 9 }} />
    <Skeleton width="94%" height={18} radius={6} style={{ marginBottom: 9 }} />
    <Skeleton width="68%" height={18} radius={6} style={{ marginBottom: 24 }} />
    {[0, 1, 2, 3].map((i) => (
      <Skeleton key={i} width="100%" height={54} radius={12} style={{ marginBottom: 10 }} />
    ))}
  </View>
);

export const ExamPhase = ({
  runner,
  subjectName,
  scopeLabel,
  topics,
  tone,
  onExit,
  onEnd,
}: {
  runner: TestRunner;
  subjectName: string;
  scopeLabel: string;
  topics: TopicObj[];
  tone: Tone;
  onExit: () => void;
  onEnd: () => void;
}): JSX.Element => {
  const insets = useSafeAreaInsets();
  // Reactive, so the footer re-enables itself when the connection comes back.
  const offline = !useNetwork().isConnected;
  const q = runner.question;
  const [selIds, setSelIds] = useState<number[]>([]);
  const [numText, setNumText] = useState('');

  const scrollRef = useRef<ScrollView>(null);

  // Fresh question → clear the selection AND jump back to the top. Without the scroll reset the
  // ScrollView keeps the previous question's offset, so after a long question the next one opens
  // mid-way down and the student has to scroll up to read it.
  useEffect(() => {
    setSelIds([]);
    setNumText('');
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [q?.question_id]);

  // Mirror the current (unsubmitted) selection into the runner so a manual End / auto-submit
  // logs the live question with whatever the student had picked (or unanswered if nothing).
  const { setPendingSelection } = runner;
  useEffect(() => {
    setPendingSelection(q ? buildSelection(q, selIds, numText) : undefined);
  }, [q, selIds, numText, setPendingSelection]);

  if (!q) return <View style={styles.flex} />;

  const total = runner.totalQuestions || 1;
  const pct = Math.round(((runner.questionNumber - 1) / total) * 100);
  // difficulty_level should be 1/2/3, but the bank can serve an out-of-range/absent value —
  // fall back to Medium so the difficulty chip never crashes on an unknown level.
  const diff = DIFF_META[DIFF_BY_LEVEL[q.difficulty_level]] ?? DIFF_META.Medium;
  const topicName = topics.find((t) => t.topic_id === q.topic_id)?.topic_name ?? subjectName;
  const selection = buildSelection(q, selIds, numText);
  const isLast = runner.questionNumber >= total;

  const pickSingle = (id: number): void => setSelIds([id]);
  const toggleMulti = (id: number): void =>
    setSelIds((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <View style={styles.flex}>
      {/* Immersive: hide the status bar + Android nav bar for the duration of the question view. */}
      <SystemBars hidden={{ statusBar: true, navigationBar: true }} />
      {/* top bar: exit · subject · elapsed stopwatch, then progress row. The clock counts UP
          (time spent) — there is no time limit. */}
      <View style={[styles.topBar, { paddingTop: insets.top + 12 }]}>
        <View style={styles.topRow}>
          <Touchable accessibilityLabel="Leave test" onPress={onExit} style={styles.exitBtn}>
            <Icon.chevronLeft size={16} color={T.muted} />
          </Touchable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.topTitle} numberOfLines={1}>
              {subjectName}
            </Text>
            <Text style={styles.topSub} numberOfLines={1}>
              {scopeLabel} · adaptive
            </Text>
          </View>
          <View style={styles.clockPill}>
            <Icon.clock size={13} color={T.muted} />
            <Text style={styles.clockText}>{fmtElapsed(runner.elapsedSecs)}</Text>
          </View>
        </View>
        <View style={styles.progressRow}>
          <Text style={styles.progressLabel}>
            Q {runner.questionNumber} / {total}
          </Text>
          <View style={{ flex: 1 }}>
            <Bar value={pct} color={tone.solid} height={5} track={T.surfaceAlt} />
          </View>
          <View style={[styles.diffChip, { backgroundColor: diff.tone.soft }]}>
            <Text style={[styles.diffChipText, { color: diff.tone.ink }]}>
              {diff.label.toUpperCase()}
            </Text>
          </View>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* While an answer is submitting + the next question loads, swap the whole question/
            options body for a shimmer (no global loader) so it reads as an in-place refresh. */}
        {runner.busy ? (
          <QuestionShimmer />
        ) : (
          <>
            <Text style={[styles.topicEyebrow, { color: tone.ink }]} numberOfLines={1}>
              {topicName.toUpperCase()}
            </Text>
            <View style={{ marginBottom: 18 }}>
              {/* Keyed by question: both renderers hold a measured height in state (the RichText
                WebView, and CodeBlock's measuring pass), so a reused instance would keep the
                PREVIOUS question's height until the new content re-measures. Remounting resets it. */}
              <QuestionContent
                key={q.question_id}
                value={q.question_text}
                color={T.ink}
                fontSize={17}
                textStyle={styles.questionTextInline}
                showLoadingPlaceholder
              />
            </View>
            {q.question_img ? (
              <Image
                source={{ uri: q.question_img }}
                style={styles.questionImg}
                resizeMode="contain"
              />
            ) : null}

            {q.field_type === 3 ? (
              <View>
                <Text style={styles.numLabel}>YOUR ANSWER</Text>
                <TextInput
                  value={numText}
                  onChangeText={setNumText}
                  placeholder="Type the numeric answer"
                  placeholderTextColor={T.mutedSoft}
                  // ⚠️ PLATFORM: iOS `numeric` pad has no minus/decimal for negatives —
                  // use numbers-and-punctuation there; Android numeric already has both.
                  keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric'}
                  style={[styles.numInput, { borderColor: numText ? tone.solid : T.line }]}
                />
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                {q.field_type === 2 ? (
                  <Text style={styles.multiHint}>Select all that apply</Text>
                ) : null}
                {(q.options ?? []).map((opt, oi) => {
                  const on = selIds.includes(opt.option_id);
                  return (
                    <Touchable
                      // Question id in the key so a new question always gets FRESH option rows —
                      // otherwise a reused RichText keeps the previous option's measured height and
                      // the text sits at the top of an over-tall row. Also guards against the bank
                      // reusing the same option_id across questions.
                      key={`${q.question_id}-${opt.option_id}`}
                      accessibilityLabel={`Option ${String.fromCharCode(65 + oi)}`}
                      onPress={() =>
                        q.field_type === 2 ? toggleMulti(opt.option_id) : pickSingle(opt.option_id)
                      }
                      style={[
                        styles.optionRow,
                        {
                          borderColor: on ? tone.solid : T.line,
                          backgroundColor: on ? tone.soft : T.surface,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.optionLetter,
                          on
                            ? { backgroundColor: tone.solid }
                            : { borderWidth: 1.5, borderColor: T.line },
                        ]}
                      >
                        <Text
                          style={[
                            styles.optionLetterText,
                            { color: on ? inkOn(tone.solid) : T.muted },
                          ]}
                        >
                          {String.fromCharCode(65 + oi)}
                        </Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        {isRichContent(opt.option_text) ? (
                          <RichText value={opt.option_text} color={T.ink} fontSize={14.5} />
                        ) : (
                          <Text style={styles.optionText}>{opt.option_text}</Text>
                        )}
                        {opt.option_img ? (
                          <Image
                            source={{ uri: opt.option_img }}
                            style={styles.optionImg}
                            resizeMode="contain"
                          />
                        ) : null}
                      </View>
                    </Touchable>
                  );
                })}
              </View>
            )}
          </>
        )}

        {runner.nextFailed ? (
          <View style={styles.nextFailedBox}>
            <Text style={styles.nextFailedText}>
              Answer saved — the next question couldn’t load.
            </Text>
            <PrimaryButton
              label="Retry"
              onPress={runner.retryNext}
              tone={tone}
              height={36}
              fontSize={12.5}
              style={{ paddingHorizontal: 14, alignSelf: 'flex-start' }}
            />
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
        <Touchable accessibilityLabel="End test" onPress={onEnd} style={styles.endBtn}>
          <Text style={styles.endBtnText}>End</Text>
        </Touchable>
        {/* Advancing POSTs the answer, so it can't work offline — disable rather than let
            the tap fail. `useNetwork` is reactive (and delays "offline" through a
            transport switch), so the button comes back on its own the moment the
            connection returns; nothing to retry by hand. */}
        <PrimaryButton
          label={offline ? 'Waiting for network…' : isLast ? 'Finish' : 'Next question'}
          onPress={() => runner.advance(selection)}
          disabled={offline || selection === undefined || runner.busy || runner.nextFailed}
          tone={tone}
          trail={Icon.arrowRight}
          height={48}
          fontSize={15}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topBar: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 9 },
  exitBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
  clockText: { fontFamily: FONTS.monoExtraBold, fontSize: 14, color: T.ink },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  progressLabel: { fontSize: 11, fontFamily: FONTS.monoBold, color: T.muted },
  diffChip: { paddingVertical: 2, paddingHorizontal: 9, borderRadius: 999 },
  diffChipText: { fontSize: 9.5, fontFamily: FONTS.monoBold, letterSpacing: 0.4 },
  body: { paddingTop: 18, paddingHorizontal: 16, paddingBottom: 24 },
  topicEyebrow: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    letterSpacing: 0.4,
    marginBottom: 9,
  },
  // No marginBottom — QuestionContent's wrapper View owns the spacing below the question.
  questionTextInline: {
    fontSize: 17,
    fontFamily: FONTS.sansSemibold,
    color: T.ink,
    lineHeight: 26,
  },
  questionImg: {
    width: '100%',
    height: 180,
    borderRadius: 12,
    backgroundColor: T.surfaceAlt,
    marginBottom: 14,
  },
  multiHint: { fontSize: 11.5, fontFamily: FONTS.mono, color: T.muted, marginBottom: 2 },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 15,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  optionLetter: {
    width: 28,
    height: 28,
    borderRadius: 8,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionLetterText: { fontFamily: FONTS.monoBold, fontSize: 13 },
  optionText: { fontSize: 14.5, color: T.ink, fontFamily: FONTS.sansMedium, lineHeight: 21 },
  optionImg: {
    width: '100%',
    height: 120,
    borderRadius: 8,
    marginTop: 8,
    backgroundColor: T.surfaceAlt,
  },
  numLabel: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    letterSpacing: 0.3,
    marginBottom: 6,
  },
  numInput: {
    height: 48,
    borderWidth: 1.5,
    borderRadius: 11,
    paddingHorizontal: 14,
    fontSize: 15,
    fontFamily: FONTS.mono,
    color: T.ink,
    backgroundColor: T.surface,
  },
  nextFailedBox: {
    marginTop: 16,
    backgroundColor: ST.warningSoft,
    borderRadius: 10,
    padding: 12,
    gap: 10,
  },
  nextFailedText: { fontSize: 12.5, color: '#8A5C08', lineHeight: 18 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  // SC-047: give "End" a clear, filled secondary-button treatment so it reads as tappable
  // (was low-contrast grey text on a hairline white pill — looked disabled next to the
  // vibrant primary). Filled chip bg + stronger border + ink text = obviously a button.
  endBtn: {
    height: 48,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#D6CFC3',
    backgroundColor: T.chip,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  endBtnText: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
});
