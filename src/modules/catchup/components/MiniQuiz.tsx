// MiniQuiz — one-question-at-a-time practice with reveal + result summary (1:1 with
// the prototype MiniQuiz), driven by the server's step questions. Correctness comes
// from `is_answer` on each option (like the web app's "Check answer"), and the CTA
// hands back the {ref_id, option_id} responses for submitPractice/submitCheckpoint.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { Bar, PrimaryButton, Ring } from '../components';
import { Icon } from '../Icons';
import { FONTS, ST, T, type Tone } from '../theme';
import type { QuestionResponse } from '../apiTypes';

export interface QuizOption {
  id: number;
  text: string;
  correct: boolean;
}
export interface QuizItem {
  refId: number;
  text: string;
  options: QuizOption[];
  /** Saved pick from a previous submit — prefills review mode on a done step. */
  chosenOptionId?: number | null;
}

export const MiniQuiz = ({
  questions,
  tone,
  ctaLabel,
  onComplete,
}: {
  questions: QuizItem[];
  tone: Tone;
  ctaLabel: string;
  onComplete: (responses: QuestionResponse[], score: number) => void;
}): JSX.Element => {
  // Prefill from saved picks (reopening an already-submitted step = review mode).
  const [sel, setSel] = useState<Record<number, number>>(() => {
    const init: Record<number, number> = {};
    questions.forEach((q, i) => {
      if (q.chosenOptionId != null) {
        const oi = q.options.findIndex((o) => o.id === q.chosenOptionId);
        if (oi > -1) init[i] = oi;
      }
    });
    return init;
  });
  const [revealed, setRevealed] = useState<Record<number, boolean>>(() => {
    const init: Record<number, boolean> = {};
    questions.forEach((q, i) => {
      if (q.chosenOptionId != null) init[i] = true;
    });
    return init;
  });
  const [qi, setQi] = useState(0);
  const [finished, setFinished] = useState(
    () => questions.length > 0 && questions.every((q) => q.chosenOptionId != null),
  );

  const total = questions.length;
  const answerIdx = (q: QuizItem): number => q.options.findIndex((o) => o.correct);
  const score = questions.filter((q, i) => sel[i] != null && sel[i] === answerIdx(q)).length;
  const qq = questions[qi]!;
  const chosen = sel[qi];
  const isRevealed = !!revealed[qi];
  const qAnswer = answerIdx(qq);

  const check = (): void => {
    if (chosen == null) return;
    setRevealed((r) => ({ ...r, [qi]: true }));
  };
  const next = (): void => {
    if (qi < total - 1) setQi(qi + 1);
    else setFinished(true);
  };
  const complete = (): void => {
    const responses: QuestionResponse[] = questions.map((q, i) => ({
      ref_id: q.refId,
      option_id: q.options[sel[i] ?? 0]!.id,
    }));
    onComplete(responses, score);
  };

  // ── RESULT ──
  if (finished) {
    const perfect = score === total;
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
            const ok = sel[i] === answerIdx(q);
            const chosen = sel[i] != null ? q.options[sel[i]!]?.text : undefined;
            const correct = q.options[answerIdx(q)]?.text;
            return (
              <View key={q.refId} style={styles.reviewRow}>
                <View style={[styles.reviewMark, { backgroundColor: ok ? ST.success : ST.danger }]}>
                  {ok ? <Icon.check size={12} color="#fff" /> : <Icon.x size={11} color="#fff" />}
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={styles.reviewQ} numberOfLines={2}>
                    Q{i + 1} · {q.text}
                  </Text>
                  {/* QA: show what the student picked when it was wrong, plus the answer. */}
                  {ok ? (
                    <Text style={styles.reviewCorrect} numberOfLines={2}>
                      {correct}
                    </Text>
                  ) : (
                    <>
                      <Text style={styles.reviewWrong} numberOfLines={2}>
                        Your answer: {chosen ?? '—'}
                      </Text>
                      <Text style={styles.reviewCorrect} numberOfLines={2}>
                        Correct: {correct}
                      </Text>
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
            const isAns = oi === qAnswer;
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
            const markBg = isRevealed && isAns ? ST.success : isChosen ? tone.solid : 'transparent';
            const markBorder = isChosen || (isRevealed && isAns) ? 'transparent' : T.line;
            const markColor = isChosen || (isRevealed && isAns) ? '#fff' : T.muted;
            return (
              <Touchable
                key={opt.id}
                accessibilityLabel={opt.text}
                disabled={isRevealed}
                onPress={() => setSel((sm) => ({ ...sm, [qi]: oi }))}
                style={[styles.opt, { borderColor: bd, backgroundColor: bg }]}
              >
                <View
                  style={[styles.optMark, { backgroundColor: markBg, borderColor: markBorder }]}
                >
                  {isRevealed && isAns ? (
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
        {isRevealed ? (
          <View
            style={[
              styles.expBox,
              {
                backgroundColor: chosen === qAnswer ? ST.successSoft : `${ST.warning}14`,
                borderColor: `${chosen === qAnswer ? ST.success : ST.warning}55`,
              },
            ]}
          >
            <View style={styles.expHead}>
              {chosen === qAnswer ? (
                <>
                  <Icon.check size={14} color={ST.success} />
                  <Text style={[styles.expLabel, { color: ST.success }]}>Correct</Text>
                </>
              ) : (
                <>
                  <Icon.x size={13} color={ST.warning} />
                  <Text style={[styles.expLabel, { color: ST.warning }]}>Not quite</Text>
                </>
              )}
            </View>
            {chosen !== qAnswer ? (
              <Text style={styles.expText}>The highlighted option is the right answer.</Text>
            ) : null}
          </View>
        ) : null}
      </View>
      {!isRevealed ? (
        <PrimaryButton label="Check answer" tone={tone} onPress={check} disabled={chosen == null} />
      ) : (
        <PrimaryButton
          label={qi < total - 1 ? 'Next question' : 'See results'}
          rightIcon="arrowRight"
          tone={tone}
          onPress={next}
        />
      )}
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
