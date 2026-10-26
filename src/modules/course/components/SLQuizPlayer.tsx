// Self-learning question runner, full screen — the prototype's SLMQuizPlayer.
//   Practice (graded=false): instant feedback per question, then a "how you did" summary.
//   Graded   (assessment / retest / reassessment / course-end): free navigation, submit at
//            the end; unanswered → a confirm sheet; leaving mid-way → a confirm sheet
//            ("no attempt is used").
// The question set is frozen at mount, so a parent re-render can never reshuffle a run.
import { memo, useEffect, useRef, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { pctCol, SL_RULES } from '../selflearn/engine';
import type { SLQuestion } from '../selflearn/types';
import { FONTS, ORANGE, ST, T, type Tone } from '../theme';
import { Ring } from './atoms';
import { mBody, mk, mTitle, SLButton, SLGhost, SLSheet, SLStepIcon, slStyles } from './SLAtoms';

type Answers = Record<number, number>;

// One option row. memo — the runner re-renders on every tap (CLAUDE.md rich-content rule 3).
const Option = memo(
  ({
    k,
    text,
    chosen,
    showCorrect,
    showWrong,
    revealed,
    tone,
    onPick,
  }: {
    k: number;
    text: string;
    chosen: boolean;
    showCorrect: boolean;
    showWrong: boolean;
    revealed: boolean;
    tone: Tone;
    onPick: (k: number) => void;
  }): JSX.Element => {
    const bd = showCorrect ? ST.success : showWrong ? ST.danger : chosen ? tone.solid : T.line;
    const bg = showCorrect
      ? ST.successSoft
      : showWrong
        ? `${ST.danger}10`
        : chosen
          ? tone.soft
          : T.surface;
    const badge = showCorrect
      ? ST.success
      : showWrong
        ? ST.danger
        : chosen
          ? tone.solid
          : T.surfaceAlt;
    return (
      <Touchable
        accessibilityLabel={`Option ${String.fromCharCode(65 + k)}`}
        disabled={revealed}
        onPress={() => onPick(k)}
        style={[styles.opt, { borderColor: bd, backgroundColor: bg }]}
      >
        <View style={[styles.optBadge, { backgroundColor: badge }]}>
          {showCorrect ? (
            <Icon.check size={13} color="#fff" />
          ) : showWrong ? (
            <Icon.x size={12} color="#fff" />
          ) : (
            <Text style={[styles.optLetter, { color: chosen ? '#fff' : T.muted }]}>
              {String.fromCharCode(65 + k)}
            </Text>
          )}
        </View>
        <Text style={styles.optText}>{text}</Text>
      </Touchable>
    );
  },
);
Option.displayName = 'Option';

export const SLQuizPlayer = ({
  questions: initial,
  graded,
  tone,
  insets,
  kicker,
  title,
  note,
  doneLabel,
  onSubmit,
  onDone,
  onClose,
}: {
  questions: SLQuestion[];
  graded: boolean;
  tone: Tone;
  insets: EdgeInsets;
  kicker: string;
  title: string;
  note?: string;
  doneLabel?: string;
  /** Graded runs. */
  onSubmit?: (questions: SLQuestion[], ans: Answers) => void;
  /** Practice runs — after the summary. */
  onDone?: () => void;
  onClose: () => void;
}): JSX.Element => {
  const [questions] = useState(initial);
  const [i, setI] = useState(0);
  const [ans, setAns] = useState<Answers>({});
  const [summary, setSummary] = useState(false);
  const [sheet, setSheet] = useState<'unanswered' | 'leave' | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const n = questions.length;
  const q = questions[i];
  const answered = Object.keys(ans).length;
  const revealed = !graded && ans[i] != null;
  const last = i === n - 1;
  const correct = questions.filter((qq, k) => ans[k] === qq.answer).length;

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [i, summary]);

  const submit = (): void => onSubmit?.(questions, ans);
  const trySubmit = (): void => (answered < n ? setSheet('unanswered') : submit());
  const tryClose = (): void => (graded && answered > 0 && !summary ? setSheet('leave') : onClose());
  // __DEV__ prototype control: fill answers so a ratio are right, then jump to the end.
  const demoFill = (ratio: number): void => {
    const k = Math.round(n * ratio);
    const o: Answers = {};
    questions.forEach((qq, j) => {
      o[j] = j < k ? qq.answer : (qq.answer + 1) % qq.options.length;
    });
    setAns(o);
    setI(n - 1);
  };

  // ⚠️ PLATFORM: Android-only — hardware back closes a sheet, else asks before leaving a
  // graded run (same as the ✕). Registered after the screen's own handler, so it wins.
  // iOS has no hardware back; the ✕ button covers it.
  const backRef = useRef<() => void>(() => undefined);
  backRef.current = () => (sheet ? setSheet(null) : tryClose());
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      backRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  const header = (
    <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
      <View style={styles.headRow}>
        <Touchable accessibilityLabel="Close" onPress={tryClose} style={styles.close}>
          <Icon.x size={15} color={T.muted} />
        </Touchable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={mk(graded ? ORANGE.ink : tone.ink)} numberOfLines={1}>
            {kicker}
          </Text>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
        </View>
        {!summary ? (
          <Text style={styles.count}>
            {i + 1} / {n}
          </Text>
        ) : null}
      </View>
      {!summary ? (
        <View accessibilityRole="tablist" style={styles.tabs}>
          {questions.map((qq, k) => {
            const has = ans[k] != null;
            const on = k === i;
            let bg: string = has ? tone.solid : T.surfaceAlt;
            if (!graded && has) bg = ans[k] === qq.answer ? ST.success : ST.danger;
            return (
              <Touchable
                key={qq.id}
                accessibilityLabel={`Question ${k + 1}${has ? ', answered' : ''}`}
                onPress={() => setI(k)}
                style={styles.tab}
              >
                {/* outline: 1.5px tone, offset 1 → a bordered wrapper around the 6px bar */}
                <View style={on ? [styles.tabRing, { borderColor: tone.solid }] : null}>
                  <View style={[styles.tabBar, { height: on ? 6 : 4, backgroundColor: bg }]} />
                </View>
              </Touchable>
            );
          })}
        </View>
      ) : null}
    </View>
  );

  const footer = (children: JSX.Element): JSX.Element => (
    <View style={[styles.footer, { paddingBottom: 16 + insets.bottom }]}>{children}</View>
  );

  let body: JSX.Element;
  let foot: JSX.Element;
  if (summary) {
    const pct = n ? Math.round((correct / n) * 100) : 0;
    body = (
      <>
        <View style={[slStyles.card, styles.sumHead]}>
          <Ring value={pct} size={64} stroke={6} color={pctCol(pct)} track={T.surfaceAlt}>
            <Text style={styles.sumRing}>
              {correct}/{n}
            </Text>
          </Ring>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={mk(tone.ink)}>Practice · not marked</Text>
            <Text style={[mTitle(17), { marginTop: 3 }]}>
              {correct === n ? 'All correct' : `${correct} of ${n} correct`}
            </Text>
            <Text style={[mBody(12), { marginTop: 3 }]}>
              {correct === n
                ? 'You’re ready for what comes next.'
                : 'Have a look at the ones you missed before moving on.'}
            </Text>
          </View>
        </View>
        <View style={[slStyles.card, styles.sumList]}>
          {questions.map((qq, k) => {
            const ok = ans[k] === qq.answer;
            return (
              <View key={qq.id} style={[styles.sumRow, k ? styles.sumRowLine : null]}>
                <SLStepIcon state={ok ? 'done' : 'fail'} tone={tone} size={18} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.sumQ}>{qq.q}</Text>
                  {!ok ? (
                    <Text style={styles.sumA}>
                      Answer: <Text style={styles.sumAnsBold}>{qq.options[qq.answer]}</Text>.{' '}
                      {qq.explain}
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      </>
    );
    foot = footer(
      <SLButton
        label={doneLabel || 'Continue'}
        color={tone.solid}
        onPress={() => onDone?.()}
        arrow
        style={{ flex: 1 }}
      />,
    );
  } else {
    const chosenNow = q ? ans[i] : undefined;
    body = (
      <>
        {note ? (
          <View style={styles.note}>
            <Icon.target size={14} color={ST.warning} style={{ marginTop: 1 }} />
            <Text style={styles.noteText}>{note}</Text>
          </View>
        ) : null}
        {q ? (
          <View>
            <Text style={[mk(T.mutedSoft), { marginBottom: 6 }]}>{q.topic}</Text>
            <Text style={styles.q}>{q.q}</Text>
            <View style={{ gap: 8 }}>
              {q.options.map((opt, k) => (
                <Option
                  key={k}
                  k={k}
                  text={opt}
                  chosen={chosenNow === k}
                  showCorrect={revealed && k === q.answer}
                  showWrong={revealed && chosenNow === k && k !== q.answer}
                  revealed={revealed}
                  tone={tone}
                  onPick={(kk) => setAns((a) => ({ ...a, [i]: kk }))}
                />
              ))}
            </View>
            {revealed ? (
              <View
                style={[
                  styles.explain,
                  { backgroundColor: chosenNow === q.answer ? ST.successSoft : T.surfaceAlt },
                ]}
              >
                <Text style={styles.explainText}>
                  <Text
                    style={{
                      fontFamily: FONTS.sansBold,
                      color: chosenNow === q.answer ? ST.success : ST.danger,
                    }}
                  >
                    {chosenNow === q.answer ? 'Correct. ' : 'Not quite. '}
                  </Text>
                  {q.explain}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
        {graded && __DEV__ ? (
          <View style={styles.demo}>
            <Text style={[mk(T.mutedSoft), { marginBottom: 7 }]}>
              Prototype · fill answers to try an outcome
            </Text>
            <View style={styles.demoRow}>
              <SLGhost
                label={`Clears (≥ ${SL_RULES.pass}%)`}
                h={30}
                fs={11.5}
                onPress={() => demoFill(0.84)}
              />
              <SLGhost label="Close miss (~50%)" h={30} fs={11.5} onPress={() => demoFill(0.55)} />
              <SLGhost
                label={`Well short (< ${SL_RULES.retestFloor}%)`}
                h={30}
                fs={11.5}
                onPress={() => demoFill(0.3)}
              />
            </View>
          </View>
        ) : null}
      </>
    );
    foot = footer(
      <>
        {graded ? (
          <SLGhost
            label="Previous"
            fs={14}
            leading={Icon.chevronLeft}
            leadingSize={15}
            disabled={i === 0}
            onPress={() => setI(Math.max(0, i - 1))}
          />
        ) : null}
        {!last ? (
          <SLButton
            label="Next question"
            color={tone.solid}
            arrow
            disabled={!graded && !revealed}
            onPress={() => setI(i + 1)}
            style={{ flex: 1 }}
          />
        ) : graded ? (
          <SLButton
            label={`Submit · ${answered}/${n}`}
            color={tone.solid}
            onPress={trySubmit}
            style={{ flex: 1 }}
          />
        ) : (
          <SLButton
            label="See how you did"
            color={tone.solid}
            disabled={!revealed}
            onPress={() => setSummary(true)}
            style={{ flex: 1 }}
          />
        )}
      </>,
    );
  }

  const unanswered = n - answered;
  return (
    <View style={styles.root}>
      {header}
      <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={styles.body}>
        {body}
      </ScrollView>
      {foot}

      {sheet === 'unanswered' ? (
        <SLSheet
          title={`${unanswered} question${unanswered > 1 ? 's' : ''} not answered`}
          sub="Unanswered questions count as wrong."
          bottomInset={insets.bottom}
          onClose={() => setSheet(null)}
          footer={
            <>
              <SLGhost
                label="Keep going"
                h={44}
                style={{ flex: 1 }}
                onPress={() => {
                  setSheet(null);
                  const k = questions.findIndex((_, j) => ans[j] == null);
                  if (k >= 0) setI(k);
                }}
              />
              <SLButton
                label="Submit anyway"
                color={tone.solid}
                h={44}
                fs={13.5}
                style={{ flex: 1 }}
                onPress={() => {
                  setSheet(null);
                  submit();
                }}
              />
            </>
          }
        >
          <Text style={[mBody(), styles.sheetP]}>
            You’ve answered {answered} of {n}. Going back costs nothing — there’s no timer.
          </Text>
        </SLSheet>
      ) : null}
      {sheet === 'leave' ? (
        <SLSheet
          title="Leave without submitting?"
          sub="Nothing is saved and no attempt is used."
          bottomInset={insets.bottom}
          onClose={() => setSheet(null)}
          footer={
            <>
              <SLGhost label="Stay" h={44} style={{ flex: 1 }} onPress={() => setSheet(null)} />
              <SLButton
                label="Leave"
                color={ST.danger}
                h={44}
                fs={13.5}
                style={{ flex: 1 }}
                onPress={() => {
                  setSheet(null);
                  onClose();
                }}
              />
            </>
          }
        >
          <Text style={[mBody(), styles.sheetP]}>
            You can start again later with the same number of attempts.
          </Text>
        </SLSheet>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, zIndex: 70, backgroundColor: T.bg },
  // header (surface, padding 12/14/12, bottom hairline)
  header: {
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    paddingHorizontal: 14,
    paddingBottom: 12,
  },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  close: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  count: { fontFamily: FONTS.mono, fontSize: 12.5, color: T.muted },
  tabs: { flexDirection: 'row', gap: 4, marginTop: 11 },
  tab: { flex: 1, height: 14, justifyContent: 'center' },
  tabRing: { borderWidth: 1.5, borderRadius: 4.5, padding: 1 },
  tabBar: { width: '100%', borderRadius: 3 },
  // body (padding 16/14/18)
  body: { paddingTop: 16, paddingHorizontal: 14, paddingBottom: 18 },
  note: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: `${ST.warning}33`,
    backgroundColor: ST.warningSoft,
    marginBottom: 12,
  },
  noteText: { flex: 1, fontSize: 12, lineHeight: 17, fontFamily: FONTS.sans, color: T.ink },
  q: {
    fontSize: 15.5,
    fontFamily: FONTS.sansSemibold,
    color: T.ink,
    lineHeight: 22,
    marginBottom: 14,
  },
  // option (padding 13, r12, 1.5 border, gap 11)
  opt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 13,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  optBadge: {
    width: 24,
    height: 24,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optLetter: { fontFamily: FONTS.monoBold, fontSize: 11 },
  optText: { flex: 1, fontSize: 14, lineHeight: 20, fontFamily: FONTS.sans, color: T.ink },
  explain: { marginTop: 12, borderRadius: 11, paddingVertical: 11, paddingHorizontal: 12 },
  explainText: { fontSize: 12.5, lineHeight: 19, fontFamily: FONTS.sans, color: T.ink },
  demo: {
    marginTop: 20,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: T.line,
    borderRadius: 11,
    paddingVertical: 9,
    paddingHorizontal: 10,
  },
  demoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  // summary
  sumHead: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  sumRing: { fontFamily: FONTS.monoBold, fontSize: 14, color: T.ink },
  sumList: { marginTop: 12, paddingVertical: 4 },
  sumRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingVertical: 11 },
  sumRowLine: { borderTopWidth: 1, borderTopColor: T.lineSoft },
  sumQ: { fontSize: 12.5, lineHeight: 18, fontFamily: FONTS.sansSemibold, color: T.ink },
  sumA: { fontSize: 11.5, lineHeight: 17, fontFamily: FONTS.sans, color: T.muted, marginTop: 3 },
  sumAnsBold: { fontFamily: FONTS.sansBold, color: T.ink },
  // footer (surface, padding 10/14/16, top hairline)
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingTop: 10,
    paddingHorizontal: 14,
    backgroundColor: T.surface,
    borderTopWidth: 1,
    borderTopColor: T.line,
  },
  sheetP: { paddingTop: 10, paddingBottom: 2 },
});
