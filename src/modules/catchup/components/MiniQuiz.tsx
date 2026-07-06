// MiniQuiz — one-question-at-a-time practice with reveal + explanation and a
// result summary (1:1 with the prototype MiniQuiz).
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { Bar, PrimaryButton, Ring } from '../components';
import { Icon } from '../Icons';
import { FONTS, ST, T, type Tone } from '../theme';
import type { QuizQuestion } from '../services/fakeData';

export const MiniQuiz = ({
  questions,
  tone,
  ctaLabel,
  onComplete,
}: {
  questions: QuizQuestion[];
  tone: Tone;
  ctaLabel: string;
  onComplete: (score: number) => void;
}): JSX.Element => {
  const [qi, setQi] = useState(0);
  const [sel, setSel] = useState<Record<number, number>>({});
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  const [finished, setFinished] = useState(false);

  const total = questions.length;
  const score = questions.filter((q, i) => sel[i] === q.answer).length;
  const qq = questions[qi]!;
  const chosen = sel[qi];
  const isRevealed = !!revealed[qi];

  const check = (): void => {
    if (chosen == null) return;
    setRevealed((r) => ({ ...r, [qi]: true }));
  };
  const next = (): void => {
    if (qi < total - 1) setQi(qi + 1);
    else setFinished(true);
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
            value={Math.round((score / total) * 100)}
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
            const ok = sel[i] === q.answer;
            return (
              <View key={i} style={styles.reviewRow}>
                <View style={[styles.reviewMark, { backgroundColor: ok ? ST.success : ST.danger }]}>
                  {ok ? <Icon.check size={12} color="#fff" /> : <Icon.x size={11} color="#fff" />}
                </View>
                <Text style={styles.reviewText} numberOfLines={1}>
                  Q{i + 1} · {q.options[q.answer]}
                </Text>
              </View>
            );
          })}
        </View>
        <PrimaryButton
          label={ctaLabel}
          leftIcon="check"
          tone={tone}
          onPress={() => onComplete(score)}
        />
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
        <Text style={styles.qText}>{qq.q}</Text>
        <View style={{ gap: 9 }}>
          {qq.options.map((opt, oi) => {
            const isChosen = chosen === oi;
            const isAns = oi === qq.answer;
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
                key={oi}
                accessibilityLabel={opt}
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
                <Text style={styles.optText}>{opt}</Text>
              </Touchable>
            );
          })}
        </View>
        {isRevealed ? (
          <View
            style={[
              styles.expBox,
              {
                backgroundColor: chosen === qq.answer ? ST.successSoft : `${ST.warning}14`,
                borderColor: `${chosen === qq.answer ? ST.success : ST.warning}55`,
              },
            ]}
          >
            <View style={styles.expHead}>
              {chosen === qq.answer ? (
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
            <Text style={styles.expText}>{qq.exp}</Text>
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
    alignItems: 'center',
    gap: 9,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  reviewMark: {
    width: 20,
    height: 20,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewText: { flex: 1, fontSize: 12, color: T.muted, lineHeight: 17 },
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
  expHead: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 5 },
  expLabel: { fontSize: 12.5, fontFamily: FONTS.sansBold },
  expText: { fontSize: 12.5, color: T.ink, lineHeight: 19 },
});
