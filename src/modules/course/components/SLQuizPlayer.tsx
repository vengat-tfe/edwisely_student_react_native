// Self-learning objective player, full screen — the prototype's SLMQuizPlayer chrome around a
// REAL attempt (useSLAttempt): POST /pl/startAttempt on open, autosaved answers, heartbeat,
// countdown, proctoring and submit (handoff §10–§12).
//   fixed    → free navigation (palette, Previous / Next), Mark for review, submit dialog with
//              answered / not answered / marked counts. Practice sets use this too (answers are
//              revealed on the result, not per question).
//   adaptive → one question at a time, no going back; "End test" ends early.
// After a submit the screen routes to the result.
import { memo, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { useSLAttempt } from '../hooks/useSLAttempt';
import { fmtClock, plain } from '../selflearn/flow';
import type { SLOption, SLQuestion, SLResponse } from '../selflearn/types';
import { FONTS, ORANGE, ST, T, type Tone } from '../theme';
import {
  mBody,
  mk,
  SLButton,
  SLGhost,
  SLOfflineBanner,
  SLSheet,
  slStyles,
  SLTimerChip,
} from './SLAtoms';
import { SLRich } from './SLRich';

// One option row. memo — the runner re-renders on every tap and timer tick.
const Option = memo(
  ({
    k,
    opt,
    chosen,
    multi,
    showCorrect,
    showWrong,
    locked,
    tone,
    onPick,
  }: {
    k: number;
    opt: SLOption;
    chosen: boolean;
    multi: boolean;
    showCorrect: boolean;
    showWrong: boolean;
    locked: boolean;
    tone: Tone;
    onPick: (id: number) => void;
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
        disabled={locked}
        onPress={() => onPick(opt.id)}
        style={[styles.opt, { borderColor: bd, backgroundColor: bg }]}
      >
        <View style={[styles.optBadge, { backgroundColor: badge, borderRadius: multi ? 5 : 7 }]}>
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
        <View style={{ flex: 1, minWidth: 0 }}>
          <SLRich html={opt.text} style={styles.optText} background={bg} />
        </View>
      </Touchable>
    );
  },
);
Option.displayName = 'Option';

const QuestionBody = memo(
  ({
    q,
    response,
    onChange,
    locked,
    tone,
    noCopy,
    reveal,
  }: {
    q: SLQuestion;
    response: SLResponse | null;
    onChange: (r: SLResponse) => void;
    locked: boolean;
    tone: Tone;
    noCopy: boolean;
    reveal?: { correctIds: number[] } | null;
  }): JSX.Element => {
    const multi = q.kind === 'mcq_multi';
    const chosen = response?.option_ids ?? [];
    // No topic line above the question — the web doesn't show one (ISS_057).
    return (
      <View>
        <View style={{ marginBottom: 14 }}>
          <SLRich html={q.text} style={styles.q} background={T.bg} />
        </View>
        {q.kind === 'numeric' ? (
          <TextInput
            value={response?.value ?? ''}
            editable={!locked}
            onChangeText={(v) => onChange({ value: v })}
            keyboardType="numbers-and-punctuation"
            placeholder="Your answer"
            placeholderTextColor={T.mutedSoft}
            // block_copy_paste: no paste menu in the answer field (both platforms).
            contextMenuHidden={noCopy}
            style={styles.numeric}
          />
        ) : (
          <View style={{ gap: 8 }}>
            {(q.options ?? []).map((opt, k) => {
              const on = chosen.includes(opt.id);
              const right = reveal?.correctIds.includes(opt.id) ?? false;
              return (
                <Option
                  key={opt.id}
                  k={k}
                  opt={opt}
                  chosen={on}
                  multi={multi}
                  showCorrect={!!reveal && right}
                  showWrong={!!reveal && on && !right}
                  locked={locked}
                  tone={tone}
                  onPick={(id) =>
                    onChange({
                      option_ids: multi
                        ? on
                          ? chosen.filter((x) => x !== id)
                          : [...chosen, id]
                        : [id],
                    })
                  }
                />
              );
            })}
          </View>
        )}
      </View>
    );
  },
);
QuestionBody.displayName = 'QuestionBody';

const answered = (r: SLResponse | null | undefined): boolean =>
  !!r && ((r.option_ids?.length ?? 0) > 0 || (r.value ?? '').trim() !== '');

const hintText = (q: SLQuestion | undefined): string | null => {
  const h = q?.hint;
  if (!h) return null;
  return typeof h === 'string' ? h : h.text;
};

export const SLQuizPlayer = ({
  blockId,
  graded,
  tone,
  insets,
  kicker,
  title,
  note,
  onSubmitted,
  onClose,
  onSkipped,
}: {
  blockId: number;
  graded: boolean;
  tone: Tone;
  insets: EdgeInsets;
  kicker: string;
  title: string;
  note?: string | null;
  onSubmitted: (attemptId: number) => void;
  onClose: () => void;
  /** Catch-up practice with no questions (`no_questions`): it counts as done — go on. */
  onSkipped?: () => void;
}): JSX.Element => {
  const A = useSLAttempt(blockId, onSubmitted);
  const p = A.payload;
  const adaptive = p?.block.delivery_mode === 'adaptive';
  const questions = p?.questions ?? [];
  const [i, setI] = useState(0);
  const [sheet, setSheet] = useState<'submit' | 'leave' | 'end' | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [pick, setPick] = useState<SLResponse | null>(null); // adaptive selection
  const scrollRef = useRef<ScrollView>(null);
  const n = questions.length;
  const q = questions[i];
  const pr = p?.proctoring;
  const proctored = !!pr?.enabled && (pr.tab_switch_limit > 0 || pr.block_copy_paste);
  const running = A.phase === 'running';
  const timed = !!p?.block.time_limit_sec;
  const showTimer = A.remaining != null && (timed || A.remaining <= 24 * 3600);

  // Tell the hook which question is on screen (per-question time).
  useEffect(() => {
    if (!running) return;
    if (adaptive) return;
    if (q) A.showQuestion(q.id);
    setShowHint(false);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q?.id, running, adaptive]);
  useEffect(() => {
    setPick(null);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [A.adaptive.question?.id]);

  const tryClose = (): void => {
    if (running && proctored) setSheet('leave');
    else onClose();
  };
  // ⚠️ PLATFORM: Android-only — hardware back closes a sheet, else asks before leaving.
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

  const nAnswered = questions.filter((x) => answered(A.answers[x.id]?.response)).length;
  const nMarked = questions.filter((x) => A.answers[x.id]?.marked).length;

  const header = (
    <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
      <View style={styles.headRow}>
        <Touchable accessibilityLabel="Back to module" onPress={tryClose} style={styles.close}>
          <Icon.x size={15} color={T.muted} />
        </Touchable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={mk(graded ? ORANGE.ink : tone.ink)} numberOfLines={1}>
            {adaptive ? 'Adaptive test · no going back' : kicker}
          </Text>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
        </View>
        {showTimer && A.remaining != null ? (
          <SLTimerChip sec={A.remaining} />
        ) : running && !adaptive && n ? (
          <Text style={styles.count}>
            {i + 1} / {n}
          </Text>
        ) : null}
      </View>
      {running && !adaptive && n ? (
        <View accessibilityRole="tablist" style={styles.tabs}>
          {questions.map((qq, k) => {
            const st = A.answers[qq.id];
            const has = answered(st?.response);
            const on = k === i;
            const bg: string = st?.marked ? ST.warning : has ? tone.solid : T.surfaceAlt;
            return (
              <Touchable
                key={qq.id}
                accessibilityLabel={`Question ${k + 1}${has ? ', answered' : ''}`}
                onPress={() => setI(k)}
                style={styles.tab}
              >
                <View style={on ? [styles.tabRing, { borderColor: tone.solid }] : null}>
                  <View style={[styles.tabBar, { height: on ? 6 : 4, backgroundColor: bg }]} />
                </View>
              </Touchable>
            );
          })}
        </View>
      ) : null}
      {running && !adaptive && n ? (
        // What the bar colours mean — yellow vs purple alone isn't clear (ISS_042).
        <View style={styles.legend}>
          {(
            [
              ['Answered', tone.solid],
              ['Marked for review', ST.warning],
              ['Not answered', T.line],
            ] as [string, string][]
          ).map(([label, col]) => (
            <View key={label} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: col }]} />
              <Text style={styles.legendText}>{label}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );

  const footer = (children: JSX.Element): JSX.Element => (
    <View style={[styles.footer, { paddingBottom: 16 + insets.bottom }]}>{children}</View>
  );

  let body: JSX.Element;
  let foot: JSX.Element | null = null;
  if (A.phase === 'starting' || A.phase === 'submitted' || (A.phase === 'submitting' && !p)) {
    body = (
      <View style={styles.center}>
        <ActivityIndicator color={tone.solid} />
        <Text style={[mBody(), { marginTop: 10 }]}>
          {A.phase === 'starting' ? 'Opening…' : 'Submitting…'}
        </Text>
      </View>
    );
  } else if (A.phase === 'elsewhere') {
    body = (
      <View style={[slStyles.card, { marginTop: 8 }]}>
        <Text style={styles.cardTitle}>Open on another device</Text>
        <Text style={[mBody(), { marginTop: 6 }]}>
          This activity is already in progress on another device or in the web app. Continue here
          instead? The other one will stop saving.
        </Text>
      </View>
    );
    foot = footer(
      <>
        <SLGhost label="Back" onPress={onClose} />
        <SLButton
          label="Continue here"
          color={tone.solid}
          onPress={A.continueHere}
          style={{ flex: 1 }}
        />
      </>,
    );
  } else if (A.phase === 'taken') {
    body = (
      <View style={[slStyles.card, { marginTop: 8 }]}>
        <Text style={styles.cardTitle}>Continued on another device</Text>
        <Text style={[mBody(), { marginTop: 6 }]}>
          You opened this activity somewhere else, so this device has stopped saving.
        </Text>
      </View>
    );
    foot = footer(
      <SLButton label="Back to module" color={tone.solid} onPress={onClose} style={{ flex: 1 }} />,
    );
  } else if (A.phase === 'empty') {
    body = (
      <View style={[slStyles.card, { marginTop: 8 }]}>
        <Text style={styles.cardTitle}>Nothing to practise here</Text>
        <Text style={[mBody(), { marginTop: 6 }]}>{A.error}</Text>
      </View>
    );
    foot = footer(
      <SLButton
        label="Next step"
        color={tone.solid}
        arrow
        onPress={onSkipped ?? onClose}
        style={{ flex: 1 }}
      />,
    );
  } else if (A.phase === 'error') {
    body = (
      <View style={[slStyles.card, { marginTop: 8 }]}>
        <Text style={styles.cardTitle}>Couldn’t open this activity</Text>
        <Text style={[mBody(), { marginTop: 6 }]}>{A.error}</Text>
      </View>
    );
    foot = footer(
      <>
        <SLGhost label="Back" onPress={onClose} />
        <SLButton
          label={A.retryIn ? `Try again in ${fmtClock(A.retryIn)}` : 'Try again'}
          color={tone.solid}
          disabled={!!A.retryIn}
          onPress={A.retryStart}
          style={{ flex: 1 }}
        />
      </>,
    );
  } else if (adaptive) {
    const aq = A.adaptive.question;
    const fb = A.adaptive.feedback;
    body = (
      <>
        {note ? (
          <View style={styles.note}>
            <Icon.target size={14} color={ST.warning} style={{ marginTop: 1 }} />
            <Text style={styles.noteText}>{note}</Text>
          </View>
        ) : null}
        {A.adaptive.done ? (
          <View style={slStyles.card}>
            <Text style={styles.cardTitle}>
              {A.adaptive.doneMessage ?? 'No more questions available'}
            </Text>
            <Text style={[mBody(), { marginTop: 6 }]}>Submit to see your result.</Text>
          </View>
        ) : aq ? (
          <>
            {/* "Question 3", like the web — no "of N" for an adaptive test (ISS_003). */}
            <Text style={[mk(T.muted), { marginBottom: 8 }]}>Question {A.adaptive.served}</Text>
            <QuestionBody
              q={aq}
              response={pick}
              onChange={setPick}
              locked={!!fb || A.adaptive.busy}
              tone={tone}
              noCopy={!!pr?.block_copy_paste}
              reveal={fb ? { correctIds: fb.correctIds } : null}
            />
            {fb ? (
              <View
                style={[
                  styles.explain,
                  { backgroundColor: fb.isCorrect ? ST.successSoft : T.surfaceAlt },
                ]}
              >
                <Text style={styles.explainText}>
                  <Text
                    style={{
                      fontFamily: FONTS.sansBold,
                      color: fb.isCorrect == null ? T.ink : fb.isCorrect ? ST.success : ST.danger,
                    }}
                  >
                    {fb.isCorrect == null
                      ? 'Answer recorded. '
                      : fb.isCorrect
                        ? 'Correct. '
                        : 'Not quite. '}
                  </Text>
                  {fb.solution ? plain(fb.solution) : ''}
                </Text>
              </View>
            ) : null}
          </>
        ) : (
          <View style={styles.center}>
            <ActivityIndicator color={tone.solid} />
          </View>
        )}
      </>
    );
    foot = footer(
      <>
        <SLGhost
          label="End test"
          onPress={() => setSheet('end')}
          disabled={A.phase !== 'running'}
        />
        {A.adaptive.done ? (
          <SLButton
            label="Submit"
            color={tone.solid}
            onPress={() => void A.submit()}
            disabled={A.phase !== 'running'}
            style={{ flex: 1 }}
          />
        ) : fb ? (
          <SLButton
            label="Next question"
            color={tone.solid}
            arrow
            onPress={A.adaptiveContinue}
            style={{ flex: 1 }}
          />
        ) : (
          <SLButton
            label={A.adaptive.busy ? 'Saving…' : 'Submit answer'}
            color={tone.solid}
            disabled={!answered(pick) || A.adaptive.busy || A.phase !== 'running'}
            onPress={() => pick && void A.adaptiveAnswer(pick)}
            style={{ flex: 1 }}
          />
        )}
      </>,
    );
  } else {
    const st = q ? A.answers[q.id] : undefined;
    const last = i === n - 1;
    const hint = hintText(q);
    body = (
      <>
        {note ? (
          <View style={styles.note}>
            <Icon.target size={14} color={ST.warning} style={{ marginTop: 1 }} />
            <Text style={styles.noteText}>{note}</Text>
          </View>
        ) : null}
        {q ? (
          <>
            <Text style={[mk(T.muted), { marginBottom: 8 }]}>
              Question {i + 1} of {n}
              {/* The marks this question is worth (ISS_076). */}
              {q.marks != null ? ` · ${q.marks} ${q.marks === 1 ? 'mark' : 'marks'}` : ''}
              {q.negative_marks ? ` · −${q.negative_marks} if wrong` : ''}
              {st?.marked ? ' · Marked for review' : ''}
            </Text>
            <QuestionBody
              q={q}
              response={st?.response ?? null}
              onChange={(r) => A.setResponse(q.id, r)}
              locked={!running}
              tone={tone}
              noCopy={!!pr?.block_copy_paste}
            />
            <View style={styles.qTools}>
              <SLGhost
                label={st?.marked ? 'Marked · tap to unmark' : 'Mark for review'}
                h={32}
                fs={12}
                leading={Icon.flag}
                leadingColor={st?.marked ? ST.warning : T.muted}
                onPress={() => A.toggleMark(q.id)}
              />
              {hint ? (
                <SLGhost
                  label={showHint ? 'Hide hint' : 'Show hint'}
                  h={32}
                  fs={12}
                  onPress={() => setShowHint((v) => !v)}
                />
              ) : null}
            </View>
            {showHint && hint ? (
              <View style={[styles.explain, { backgroundColor: T.surfaceAlt }]}>
                <SLRich html={hint} style={styles.explainText} background={T.surfaceAlt} />
              </View>
            ) : null}
          </>
        ) : (
          <View style={slStyles.card}>
            <Text style={styles.cardTitle}>No questions in this set.</Text>
          </View>
        )}
        {A.error ? (
          <Text style={[mBody(12), { color: ST.danger, marginTop: 12 }]}>{A.error}</Text>
        ) : null}
      </>
    );
    foot = footer(
      <>
        <SLGhost
          label="Previous"
          fs={14}
          leading={Icon.chevronLeft}
          leadingSize={15}
          disabled={i === 0}
          onPress={() => setI(Math.max(0, i - 1))}
        />
        {!last ? (
          <>
            {/* Submit from any question, like the web (ISS_007). */}
            <SLGhost
              label="Submit"
              fs={14}
              disabled={!running}
              onPress={() => setSheet('submit')}
            />
            <SLButton
              label="Next"
              color={tone.solid}
              arrow
              onPress={() => setI(i + 1)}
              style={{ flex: 1 }}
            />
          </>
        ) : (
          <SLButton
            label={A.phase === 'submitting' ? 'Submitting…' : `Submit · ${nAnswered}/${n}`}
            color={tone.solid}
            disabled={!running}
            onPress={() => setSheet('submit')}
            style={{ flex: 1 }}
          />
        )}
      </>,
    );
  }

  const timedLeave = timed;
  return (
    <View style={styles.root}>
      {header}
      {A.offline ? <SLOfflineBanner /> : null}
      {A.proctorAlert ? (
        <Touchable
          accessibilityLabel="Dismiss"
          onPress={A.dismissProctorAlert}
          style={styles.alert}
        >
          <Icon.info size={14} color={ST.danger} style={{ marginTop: 1 }} />
          <Text style={styles.alertText}>{A.proctorAlert}</Text>
        </Touchable>
      ) : null}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={0}>
        {!running && !adaptive && A.phase !== 'submitting' ? (
          <View style={{ flex: 1, paddingTop: 16, paddingHorizontal: 14 }}>{body}</View>
        ) : (
          <ScrollView
            ref={scrollRef}
            style={{ flex: 1 }}
            contentContainerStyle={styles.body}
            keyboardDismissMode="on-drag"
          >
            {body}
          </ScrollView>
        )}
        {foot}
      </KeyboardAvoidingView>

      {sheet === 'submit' ? (
        <SLSheet
          title={graded ? 'Submit your test?' : 'Submit your practice?'}
          sub="You won’t be able to change your answers after submitting."
          bottomInset={insets.bottom}
          onClose={() => setSheet(null)}
          footer={
            <>
              <SLGhost
                label="Keep going"
                h={44}
                style={{ flex: 1 }}
                onPress={() => setSheet(null)}
              />
              <SLButton
                label="Submit"
                color={tone.solid}
                h={44}
                fs={13.5}
                style={{ flex: 1 }}
                onPress={() => {
                  setSheet(null);
                  void A.submit();
                }}
              />
            </>
          }
        >
          <View style={styles.counts}>
            {[
              ['Answered', nAnswered],
              ['Not answered', n - nAnswered],
              ['Marked for review', nMarked],
            ].map(([k, v]) => (
              <View key={k as string} style={styles.countCell}>
                <Text style={mk(T.mutedSoft)}>{k}</Text>
                <Text style={styles.countVal}>{v}</Text>
              </View>
            ))}
          </View>
        </SLSheet>
      ) : null}
      {sheet === 'end' ? (
        <SLSheet
          title="End the test now?"
          sub="Your score is based on the questions you’ve answered so far."
          bottomInset={insets.bottom}
          onClose={() => setSheet(null)}
          footer={
            <>
              <SLGhost
                label="Keep going"
                h={44}
                style={{ flex: 1 }}
                onPress={() => setSheet(null)}
              />
              <SLButton
                label="End test"
                color={ST.danger}
                h={44}
                fs={13.5}
                style={{ flex: 1 }}
                onPress={() => {
                  setSheet(null);
                  void A.adaptiveEnd(pick);
                }}
              />
            </>
          }
        >
          <Text style={[mBody(), styles.sheetP]}>
            You can’t continue this attempt after ending it.
          </Text>
        </SLSheet>
      ) : null}
      {sheet === 'leave' ? (
        <SLSheet
          title="Leave this activity?"
          sub="It’s proctored and still in progress."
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
            {timedLeave
              ? 'Your answers are saved, but the timer keeps running and leaving is recorded. Come back and submit before time runs out.'
              : 'Your answers are saved and leaving is recorded. Come back to finish and submit.'}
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
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 10, height: 4, borderRadius: 2 },
  legendText: { fontSize: 10.5, fontFamily: FONTS.sans, color: T.muted },
  // body (padding 16/14/18)
  body: { paddingTop: 16, paddingHorizontal: 14, paddingBottom: 18 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 40 },
  cardTitle: { fontSize: 15, fontFamily: FONTS.sansBold, color: T.ink },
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
  alert: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    paddingVertical: 9,
    paddingHorizontal: 14,
    backgroundColor: ST.dangerSoft,
    borderBottomWidth: 1,
    borderBottomColor: `${ST.danger}33`,
  },
  alertText: { flex: 1, fontSize: 12, lineHeight: 17, fontFamily: FONTS.sans, color: T.ink },
  q: {
    fontSize: 15.5,
    fontFamily: FONTS.sansSemibold,
    color: T.ink,
    lineHeight: 22,
  },
  numeric: {
    height: 48,
    borderWidth: 1.5,
    borderColor: T.line,
    borderRadius: 12,
    paddingHorizontal: 13,
    fontSize: 15,
    fontFamily: FONTS.sans,
    color: T.ink,
    backgroundColor: T.surface,
  },
  qTools: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  optLetter: { fontFamily: FONTS.monoBold, fontSize: 11 },
  optText: { fontSize: 14, lineHeight: 20, fontFamily: FONTS.sans, color: T.ink },
  explain: { marginTop: 12, borderRadius: 11, paddingVertical: 11, paddingHorizontal: 12 },
  explainText: { fontSize: 12.5, lineHeight: 19, fontFamily: FONTS.sans, color: T.ink },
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
  counts: { flexDirection: 'row', gap: 8, paddingTop: 10, paddingBottom: 2 },
  countCell: {
    flex: 1,
    backgroundColor: T.surfaceAlt,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 11,
  },
  countVal: { fontSize: 15, fontFamily: FONTS.sansBold, color: T.ink, marginTop: 3 },
  sheetP: { paddingTop: 10, paddingBottom: 2 },
});
