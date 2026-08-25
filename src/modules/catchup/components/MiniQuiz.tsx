// MiniQuiz — one-question-at-a-time quiz (1:1 with the prototype MiniQuiz). Each
// answer is COMMITTED and LOCKED on the server the moment the student checks it
// (POST /submitAnswer): the correct option is revealed from THAT response, never
// from the payload (the answer key is gated — unanswered questions don't carry it).
// A question, once committed, is immutable. The finalize CTA hands control back to
// the runner (answers are already saved, so no responses are needed there).
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { Bar, PrimaryButton, Ring } from '../components';
import { Icon } from '../Icons';
import { FONTS, ST, T, type Tone } from '../theme';

export interface QuizOption {
  id: number;
  text: string;
  /** Present only on ANSWERED questions (gated key) — used to prefill review mode. */
  correct?: boolean;
}
export interface QuizItem {
  refId: number;
  refTable: string;
  text: string;
  options: QuizOption[];
  /** Saved pick from a previous submit — prefills review mode on a done step. */
  chosenOptionId?: number | null;
}

/** What the server told us about ONE committed question. */
interface Committed {
  chosenIdx: number;
  correctIdx: number | null;
  correct: boolean;
}

/** A previously-committed answer restored from local storage (keyed by ref_id). */
export interface SavedAnswer {
  optionId: number;
  correctOptionId: number | null;
  correct: boolean;
}

export const MiniQuiz = ({
  questions,
  tone,
  ctaLabel,
  readOnly,
  savedAnswers,
  onCommit,
  onComplete,
}: {
  questions: QuizItem[];
  tone: Tone;
  ctaLabel: string;
  /** A reopened, already-scored step — everything is pre-revealed, no commits. */
  readOnly?: boolean;
  /**
   * Answers committed in an earlier (unfinalized) visit, restored from local storage
   * keyed by ref_id. The server locks each answer on submit but getTrack doesn't echo
   * it back until the whole step is finalized, so without this a re-entry would restart
   * at Q1 and re-submitting a locked ref returns a 409 (QA BUG_010/011). Seeding from
   * here resumes at the first unanswered question and never re-submits a locked answer.
   */
  savedAnswers?: Record<number, SavedAnswer>;
  /**
   * Commit one answer (POST /submitAnswer). Resolves with the revealed key for THAT
   * question. Rejects on network/other errors (the option stays unlocked to retry).
   */
  onCommit: (
    item: QuizItem,
    optionId: number,
  ) => Promise<{ correctOptionId: number | null; correct: boolean }>;
  onComplete: (score: number, total: number) => void;
}): JSX.Element => {
  const idxOfOption = (q: QuizItem, optionId: number | null | undefined): number =>
    optionId == null ? -1 : q.options.findIndex((o) => o.id === optionId);
  const answeredCorrectIdx = (q: QuizItem): number => q.options.findIndex((o) => o.correct);

  // Committed results, prefilled for questions already answered — either the payload
  // marks them answered (a done step reopened in review) or we saved the pick locally
  // in an earlier unfinalized visit (BUG_010/011).
  const [committed] = useState<Record<number, Committed>>(() => {
    const init: Record<number, Committed> = {};
    questions.forEach((q, i) => {
      const sa = savedAnswers?.[q.refId];
      if (sa != null) {
        const chosenIdx = idxOfOption(q, sa.optionId);
        const correctIdx = idxOfOption(q, sa.correctOptionId);
        init[i] = {
          chosenIdx,
          correctIdx: correctIdx > -1 ? correctIdx : null,
          correct: sa.correct,
        };
      } else if (q.chosenOptionId != null) {
        const chosenIdx = idxOfOption(q, q.chosenOptionId);
        const correctIdx = answeredCorrectIdx(q);
        init[i] = {
          chosenIdx,
          correctIdx: correctIdx > -1 ? correctIdx : null,
          correct: correctIdx > -1 && chosenIdx === correctIdx,
        };
      } else if (readOnly) {
        // A view-only step the student never attempted (e.g. a past-due track opened
        // for review). If the payload carries the answer key, pre-reveal the correct
        // option so they can still see the Q&A. chosenIdx -1 = "not attempted".
        const correctIdx = answeredCorrectIdx(q);
        if (correctIdx > -1) init[i] = { chosenIdx: -1, correctIdx, correct: false };
      }
    });
    return init;
  });
  const [live, setLive] = useState<Record<number, Committed>>({});
  const committedAll = { ...committed, ...live };
  // The (uncommitted) selection for the current question.
  const [sel, setSel] = useState<Record<number, number>>({});
  const [committing, setCommitting] = useState(false);
  // Resume at the first question that isn't already answered (BUG_010).
  const [qi, setQi] = useState(() => {
    const firstOpen = questions.findIndex((_, i) => committed[i] == null);
    return firstOpen === -1 ? Math.max(0, questions.length - 1) : firstOpen;
  });
  const [finished, setFinished] = useState(
    () => questions.length > 0 && questions.every((_, i) => committed[i] != null),
  );

  const total = questions.length;
  const score = Object.values(committedAll).filter((c) => c.correct).length;
  const qq = questions[qi]!;
  const done = committedAll[qi]; // committed → revealed + locked
  const chosen = done ? done.chosenIdx : sel[qi];
  const isRevealed = done != null;
  // A view-only set nobody answered has no score, so there is no results screen worth
  // showing — the last question leads straight out of the step. A step the student DID
  // complete still ends on its result card, since that's their score to review.
  const noScore = !!readOnly && !Object.values(committedAll).some((c) => c.chosenIdx > -1);

  // Commit the chosen answer → reveal from the server response → lock the question.
  const check = (): void => {
    if (chosen == null || committing || done) return;
    const optionId = qq.options[chosen]!.id;
    setCommitting(true);
    onCommit(qq, optionId)
      .then((r) => {
        setLive((c) => ({
          ...c,
          [qi]: {
            chosenIdx: chosen,
            correctIdx:
              idxOfOption(qq, r.correctOptionId) > -1 ? idxOfOption(qq, r.correctOptionId) : null,
            correct: r.correct,
          },
        }));
      })
      .finally(() => setCommitting(false));
  };
  const next = (): void => {
    if (qi < total - 1) setQi(qi + 1);
    else setFinished(true);
  };
  // Step back to re-read an earlier question (web parity). Committed answers stay
  // locked and pre-revealed, so this is a read-back — it can never re-submit one.
  const prev = (): void => {
    if (qi > 0 && !committing) setQi(qi - 1);
  };
  const complete = (): void => onComplete(score, total);

  // ── RESULT ──
  if (finished) {
    const perfect = score === total;
    // Reached only when the payload pre-revealed an answer key, which marks every question
    // committed and lands here on mount. Walking the questions never gets here — the last one
    // exits the step. Falling through to the ring would claim "0 of N correct" and cross off
    // every question, reading as a failed attempt rather than a set never opened in time.
    if (noScore) {
      return (
        <View style={{ gap: 13 }}>
          <View style={[styles.resultCard, { backgroundColor: T.surfaceAlt, borderColor: T.line }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.resultTitle}>Not attempted</Text>
              <Text style={styles.resultSub}>
                {total} question{total === 1 ? '' : 's'} — this set was never taken, so there is no
                score to show.
              </Text>
            </View>
          </View>
          <PrimaryButton label={ctaLabel} leftIcon="check" tone={tone} onPress={complete} />
        </View>
      );
    }
    return (
      <View style={{ gap: 13 }}>
        <View
          style={[
            styles.resultCard,
            {
              backgroundColor: perfect ? ST.successSoft : T.surfaceAlt,
              borderColor: perfect ? `${ST.success}55` : T.line,
            },
          ]}
        >
          <Ring
            value={total > 0 ? Math.round((score / total) * 100) : 0}
            size={56}
            stroke={6}
            color={perfect ? ST.success : tone.solid}
            track={T.surface}
          >
            <Text style={styles.ringScore}>
              {score}/{total}
            </Text>
          </Ring>
          <View style={{ flex: 1 }}>
            <Text style={styles.resultTitle}>
              {perfect
                ? 'Perfect score!'
                : score >= Math.ceil(total / 2)
                  ? 'Nicely done'
                  : 'Keep practising'}
            </Text>
            <Text style={styles.resultSub}>
              {score} of {total} correct
            </Text>
          </View>
        </View>
        <View style={{ gap: 7 }}>
          {questions.map((q, i) => {
            const c = committedAll[i];
            const ok = !!c?.correct;
            const chosenText =
              c != null && c.chosenIdx > -1 ? q.options[c.chosenIdx]?.text : undefined;
            const correctText = c?.correctIdx != null ? q.options[c.correctIdx]?.text : undefined;
            return (
              <View key={q.refId} style={styles.reviewRow}>
                <View style={[styles.reviewMark, { backgroundColor: ok ? ST.success : ST.danger }]}>
                  {ok ? <Icon.check size={12} color="#fff" /> : <Icon.x size={11} color="#fff" />}
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={styles.reviewQ} numberOfLines={2}>
                    Q{i + 1} · {q.text}
                  </Text>
                  {/* Show what the student picked when wrong, plus the answer. */}
                  {ok ? (
                    correctText ? (
                      <Text style={styles.reviewCorrect} numberOfLines={2}>
                        {correctText}
                      </Text>
                    ) : null
                  ) : (
                    <>
                      <Text style={styles.reviewWrong} numberOfLines={2}>
                        Your answer: {chosenText ?? '—'}
                      </Text>
                      {correctText ? (
                        <Text style={styles.reviewCorrect} numberOfLines={2}>
                          Correct: {correctText}
                        </Text>
                      ) : null}
                    </>
                  )}
                </View>
              </View>
            );
          })}
        </View>
        <PrimaryButton label={ctaLabel} leftIcon="check" tone={tone} onPress={complete} />
      </View>
    );
  }

  // ── ONE QUESTION AT A TIME ──
  const correctIdx = done?.correctIdx ?? null;
  return (
    <View style={{ gap: 14 }}>
      <View style={styles.progRow}>
        <Text style={[styles.progLabel, { color: tone.ink }]}>
          Question {qi + 1} of {total}
        </Text>
        <View style={{ flex: 1 }}>
          <Bar
            value={Math.round(((qi + (isRevealed ? 1 : 0)) / total) * 100)}
            color={tone.solid}
            height={5}
          />
        </View>
      </View>
      <View style={styles.qCard}>
        <Text style={styles.qText}>{qq.text}</Text>
        <View style={{ gap: 9 }}>
          {qq.options.map((opt, oi) => {
            const isChosen = chosen === oi;
            const isAns = isRevealed && oi === correctIdx;
            let bg: string = T.surface;
            let bd: string = T.line;
            if (isRevealed) {
              if (isAns) {
                bg = ST.successSoft;
                bd = ST.success;
              } else if (isChosen) {
                bg = `${ST.danger}10`;
                bd = ST.danger;
              }
            } else if (isChosen) {
              bd = tone.solid;
              bg = tone.soft;
            }
            const markBg = isAns ? ST.success : isChosen ? tone.solid : 'transparent';
            const markBorder = isChosen || isAns ? 'transparent' : T.line;
            const markColor = isChosen || isAns ? '#fff' : T.muted;
            return (
              <Touchable
                key={opt.id}
                accessibilityLabel={opt.text}
                // Locked once revealed/committing (answers are immutable), and throughout a
                // view-only step — there's nothing to submit, so an option that highlights on
                // tap would imply otherwise.
                disabled={isRevealed || committing || !!readOnly}
                onPress={() => setSel((sm) => ({ ...sm, [qi]: oi }))}
                style={[styles.opt, { borderColor: bd, backgroundColor: bg }]}
              >
                <View
                  style={[styles.optMark, { backgroundColor: markBg, borderColor: markBorder }]}
                >
                  {isAns ? (
                    <Icon.check size={14} color="#fff" />
                  ) : (
                    <Text style={[styles.optMarkText, { color: markColor }]}>
                      {String.fromCharCode(65 + oi)}
                    </Text>
                  )}
                </View>
                <Text style={styles.optText}>{opt.text}</Text>
              </Touchable>
            );
          })}
        </View>
        {isRevealed && done ? (
          <View
            style={[
              styles.expBox,
              {
                // "Not attempted" (chosenIdx -1) is a neutral answer-key reveal, shown
                // in green like a correct answer rather than the red "Not quite".
                backgroundColor:
                  done.correct || done.chosenIdx === -1 ? ST.successSoft : `${ST.warning}14`,
                borderColor: `${done.correct || done.chosenIdx === -1 ? ST.success : ST.warning}55`,
              },
            ]}
          >
            <View style={styles.expHead}>
              {done.correct ? (
                <>
                  <Icon.check size={14} color={ST.success} />
                  <Text style={[styles.expLabel, { color: ST.success }]}>Correct</Text>
                </>
              ) : done.chosenIdx === -1 ? (
                <>
                  <Icon.check size={14} color={ST.success} />
                  <Text style={[styles.expLabel, { color: ST.success }]}>Correct answer</Text>
                </>
              ) : (
                <>
                  <Icon.x size={13} color={ST.warning} />
                  <Text style={[styles.expLabel, { color: ST.warning }]}>Not quite</Text>
                </>
              )}
            </View>
            {correctIdx != null && (!done.correct || done.chosenIdx === -1) ? (
              <Text style={styles.expText}>The highlighted option is the right answer.</Text>
            ) : null}
          </View>
        ) : null}
      </View>
      <View style={styles.navRow}>
        {qi > 0 ? (
          <Touchable
            accessibilityLabel="Previous question"
            disabled={committing}
            onPress={prev}
            style={[styles.prevBtn, committing ? { opacity: 0.5 } : null]}
          >
            <Icon.chevronLeft size={14} color={T.muted} />
            <Text style={styles.prevText}>Previous</Text>
          </Touchable>
        ) : null}
        <View style={{ flex: 1 }}>
          {/* A view-only step goes straight to plain forward navigation. It used to fall into
              the "Check answer" branch, and since answering is disabled that button could never
              enable — the student reached the question and had no way onward. */}
          {!isRevealed && !readOnly ? (
            <PrimaryButton
              label={committing ? 'Saving…' : 'Check answer'}
              tone={tone}
              onPress={check}
              loading={committing}
              disabled={chosen == null}
            />
          ) : (
            <PrimaryButton
              label={qi < total - 1 ? 'Next question' : noScore ? ctaLabel : 'See results'}
              rightIcon="arrowRight"
              tone={tone}
              onPress={qi < total - 1 || !noScore ? next : complete}
            />
          )}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  resultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
  },
  ringScore: { fontSize: 13, fontFamily: FONTS.monoBold, color: T.ink },
  resultTitle: { fontSize: 15, fontFamily: FONTS.sansBold, color: T.ink },
  resultSub: { fontSize: 12.5, color: T.muted, marginTop: 2 },
  reviewRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  reviewMark: {
    width: 20,
    height: 20,
    borderRadius: 6,
    marginTop: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewQ: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: T.ink, lineHeight: 17 },
  reviewWrong: { fontSize: 11.5, color: ST.danger, lineHeight: 16 },
  reviewCorrect: { fontSize: 11.5, color: ST.success, lineHeight: 16 },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  prevBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 46,
    paddingHorizontal: 14,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  prevText: { fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.muted },
  progRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  progLabel: { fontSize: 11, fontFamily: FONTS.monoBold },
  qCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 18,
  },
  qText: {
    fontSize: 16,
    fontFamily: FONTS.sansSemibold,
    color: T.ink,
    lineHeight: 24,
    marginBottom: 14,
  },
  opt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 11,
    borderWidth: 1.5,
  },
  optMark: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optMarkText: { fontFamily: FONTS.monoBold, fontSize: 12.5 },
  optText: { flex: 1, fontSize: 14, color: T.ink, fontFamily: FONTS.sansMedium },
  expBox: {
    marginTop: 13,
    borderWidth: 1,
    borderRadius: 11,
    paddingVertical: 12,
    paddingHorizontal: 13,
  },
  expHead: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  expLabel: { fontSize: 12.5, fontFamily: FONTS.sansBold },
  expText: { fontSize: 12.5, color: T.ink, lineHeight: 19, marginTop: 5 },
});
