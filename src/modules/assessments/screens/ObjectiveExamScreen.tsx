// Objective exam runner — 1:1 with the prototype's ObjectiveExam. Timed, sectioned
// MCQ with a question palette, mark-for-review, and submit/exit confirm sheets.
// Separate screen from the adaptive runner (by design).
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Bar, PrimaryButton } from '../components';
import { OBJ } from '../data/assessments';
import { Icon } from '../Icons';
import type { AssessmentsStackParamList } from '../types';
import { clockOf, FONTS, inkOn, ORANGE, REVIEW, ST, T } from '../theme';

type PalKey = 'answered' | 'marked' | 'markans' | 'seen' | 'unseen';
const PAL: Record<PalKey, { bg: string; fg: string; ring?: string; l: string }> = {
  answered: { bg: ST.success, fg: '#fff', l: 'Answered' },
  marked: { bg: REVIEW, fg: '#fff', l: 'Marked for review' },
  markans: { bg: REVIEW, fg: '#fff', ring: ST.success, l: 'Answered & marked' },
  seen: { bg: ST.dangerSoft, fg: ST.danger, l: 'Not answered' },
  unseen: { bg: T.surface, fg: T.muted, l: 'Not visited' },
};

export const ObjectiveExamScreen = (): JSX.Element => {
  const navigation = useNavigation<NativeStackNavigationProp<AssessmentsStackParamList>>();
  const insets = useSafeAreaInsets();
  const A = OBJ;
  const tone = ORANGE;
  const N = A.questions.length;

  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>(Array(N).fill(null));
  const [marked, setMarked] = useState<boolean[]>(Array(N).fill(false));
  const [visited, setVisited] = useState<boolean[]>(() => {
    const v = Array(N).fill(false);
    v[0] = true;
    return v;
  });
  const [secs, setSecs] = useState(A.durationMin * 60);
  const [sheet, setSheet] = useState<'palette' | 'submit' | 'exit' | null>(null);
  const doneRef = useRef(false);
  const ansRef = useRef(answers);
  ansRef.current = answers;

  const finish = (): void => {
    if (doneRef.current) return;
    doneRef.current = true;
    const answered = ansRef.current.filter((a) => a != null).length;
    navigation.replace('AssessmentsSubmitted', { kind: 'obj', answered });
  };

  useEffect(() => {
    if (secs <= 0) {
      finish();
      return undefined;
    }
    const t = setTimeout(() => setSecs((s) => s - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mirror the prototype's per-tick effect
  }, [secs]);
  useEffect(() => {
    setVisited((v) => {
      if (v[idx]) return v;
      const n = [...v];
      n[idx] = true;
      return n;
    });
  }, [idx]);

  const lowTime = secs <= 30;
  const answeredCount = answers.filter((a) => a != null).length;
  const markedCount = marked.filter(Boolean).length;
  const notAnswered = N - answeredCount;
  const pick = (oi: number): void =>
    setAnswers((a) => {
      const n = [...a];
      n[idx] = oi;
      return n;
    });
  const clearResp = (): void =>
    setAnswers((a) => {
      const n = [...a];
      n[idx] = null;
      return n;
    });
  const toggleMark = (): void =>
    setMarked((m) => {
      const n = [...m];
      n[idx] = !n[idx];
      return n;
    });
  const goq = (i: number): void => {
    setIdx(Math.max(0, Math.min(N - 1, i)));
    setSheet(null);
  };

  const q = A.questions[idx]!;
  const sec = A.sections.find((s) => idx >= s.from && idx <= s.to);
  const palState = (i: number): PalKey => {
    if (marked[i] && answers[i] != null) return 'markans';
    if (marked[i]) return 'marked';
    if (answers[i] != null) return 'answered';
    if (visited[i]) return 'seen';
    return 'unseen';
  };

  return (
    <View style={styles.screen}>
      {/* top bar */}
      <View style={[styles.topBar, { paddingTop: insets.top + 12 }]}>
        <View style={styles.topRow}>
          <Touchable
            accessibilityLabel="Exit"
            onPress={() => setSheet('exit')}
            style={styles.iconBtn}
          >
            <Icon.chevronLeft size={16} color={T.muted} />
          </Touchable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.topTitle} numberOfLines={1}>
              {A.title}
            </Text>
            <Text style={styles.topSub}>
              {sec ? sec.name : ''} · Q{idx + 1}/{N}
            </Text>
          </View>
          <View style={[styles.timer, lowTime ? { backgroundColor: ST.dangerSoft } : null]}>
            <Icon.clock size={12} color={lowTime ? ST.danger : T.muted} />
            <Text style={[styles.timerText, { color: lowTime ? ST.danger : T.ink }]}>
              {clockOf(secs)}
            </Text>
          </View>
          <Touchable
            accessibilityLabel="Palette"
            onPress={() => setSheet('palette')}
            style={styles.iconBtn}
          >
            <Icon.grid size={15} color={T.muted} />
          </Touchable>
        </View>
        <View style={styles.progRow}>
          <Text style={styles.progText}>
            {answeredCount}/{N} ANSWERED
          </Text>
          <View style={{ flex: 1 }}>
            <Bar
              value={(answeredCount / N) * 100}
              color={tone.solid}
              height={5}
              track={T.surfaceAlt}
            />
          </View>
        </View>
      </View>

      {/* question */}
      <ScrollView contentContainerStyle={styles.qBody} showsVerticalScrollIndicator={false}>
        <View style={styles.qHead}>
          <View style={[styles.qNum, { backgroundColor: tone.soft }]}>
            <Text style={[styles.qNumText, { color: tone.ink }]}>{idx + 1}</Text>
          </View>
          <Text style={styles.qMeta}>
            {q.topic} · +{A.marksPerQ} / −{A.negativeMark}
          </Text>
          {marked[idx] ? (
            <View style={styles.markedPill}>
              <Icon.flag size={11} color={REVIEW} />
              <Text style={styles.markedPillText}>Marked</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.qText}>{q.q}</Text>
        <View style={{ gap: 10 }}>
          {q.options.map((opt, k) => {
            const on = answers[idx] === k;
            return (
              <Touchable
                key={k}
                accessibilityLabel={opt}
                onPress={() => pick(k)}
                style={[
                  styles.opt,
                  {
                    borderColor: on ? tone.solid : T.line,
                    backgroundColor: on ? tone.soft : T.surface,
                  },
                ]}
              >
                <View
                  style={[styles.optLetter, { backgroundColor: on ? tone.solid : T.surfaceAlt }]}
                >
                  <Text style={[styles.optLetterText, { color: on ? inkOn(tone.solid) : T.muted }]}>
                    {String.fromCharCode(65 + k)}
                  </Text>
                </View>
                <Text style={styles.optText}>{opt}</Text>
              </Touchable>
            );
          })}
        </View>
        <View style={styles.qActions}>
          <Touchable
            accessibilityLabel="Mark for review"
            onPress={toggleMark}
            style={[
              styles.qActionBtn,
              {
                borderColor: marked[idx] ? REVIEW : T.line,
                backgroundColor: marked[idx] ? `${REVIEW}14` : T.surface,
              },
            ]}
          >
            <Icon.flag size={13} color={marked[idx] ? REVIEW : T.muted} />
            <Text style={[styles.qActionText, { color: marked[idx] ? REVIEW : T.muted }]}>
              {marked[idx] ? 'Unmark' : 'Mark for review'}
            </Text>
          </Touchable>
          <Touchable
            accessibilityLabel="Clear response"
            onPress={() => {
              if (answers[idx] != null) clearResp();
            }}
            style={[
              styles.qActionBtn,
              {
                borderColor: T.line,
                backgroundColor: T.surface,
                opacity: answers[idx] == null ? 0.5 : 1,
              },
            ]}
          >
            <Text style={[styles.qActionText, { color: T.muted }]}>Clear response</Text>
          </Touchable>
        </View>
      </ScrollView>

      {/* nav bar */}
      <View style={[styles.navBar, { paddingBottom: insets.bottom + 12 }]}>
        <Touchable
          accessibilityLabel="Previous"
          onPress={() => {
            if (idx > 0) goq(idx - 1);
          }}
          style={[styles.prevBtn, { opacity: idx === 0 ? 0.4 : 1 }]}
        >
          <Icon.chevronLeft size={15} color={T.ink} />
          <Text style={styles.prevText}>Prev</Text>
        </Touchable>
        {idx < N - 1 ? (
          <PrimaryButton
            label="Save & Next"
            bg={tone.solid}
            height={46}
            fontSize={14.5}
            style={{ flex: 1 }}
            trailing={<Icon.chevronRight size={15} color={inkOn(tone.solid)} />}
            onPress={() => goq(idx + 1)}
          />
        ) : (
          <PrimaryButton
            label="Submit test"
            bg={tone.solid}
            height={46}
            fontSize={14.5}
            style={{ flex: 1 }}
            trailing={<Icon.check size={14} color={inkOn(tone.solid)} />}
            onPress={() => setSheet('submit')}
          />
        )}
      </View>

      {/* ── palette sheet ── */}
      {sheet === 'palette' ? (
        <>
          <Touchable
            accessibilityLabel="Close"
            onPress={() => setSheet(null)}
            style={styles.backdrop}
          >
            <View />
          </Touchable>
          <View style={[styles.sheet, { maxHeight: '82%' }]}>
            <View style={styles.grabber} />
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>Question palette</Text>
              <Touchable
                accessibilityLabel="Close"
                onPress={() => setSheet(null)}
                style={styles.iconBtn}
              >
                <Icon.x size={15} color={T.muted} />
              </Touchable>
            </View>
            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: ST.success }]} />
                <Text style={styles.legendText}>{answeredCount}</Text>
              </View>
              <View style={styles.legendItem}>
                <View
                  style={[
                    styles.legendDot,
                    {
                      backgroundColor: ST.dangerSoft,
                      borderWidth: 1,
                      borderColor: `${ST.danger}55`,
                    },
                  ]}
                />
                <Text style={styles.legendText}>{notAnswered}</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: REVIEW }]} />
                <Text style={styles.legendText}>{markedCount}</Text>
              </View>
            </View>
            <ScrollView
              contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 18 }}
            >
              {A.sections.map((s) => {
                const total = s.to - s.from + 1;
                const ans = A.questions
                  .slice(s.from, s.to + 1)
                  .filter((_, j) => answers[s.from + j] != null).length;
                return (
                  <View key={s.name} style={{ marginBottom: 16 }}>
                    <View style={styles.palSecHead}>
                      <Text style={styles.palSecName}>{s.name}</Text>
                      <Text
                        style={[
                          styles.palSecCount,
                          { color: ans === total ? ST.success : T.mutedSoft },
                        ]}
                      >
                        {ans}/{total}
                      </Text>
                    </View>
                    <View style={styles.palGrid}>
                      {A.questions.slice(s.from, s.to + 1).map((_, j) => {
                        const i = s.from + j;
                        const st = palState(i);
                        const p = PAL[st];
                        const cur = i === idx;
                        return (
                          <Touchable
                            key={i}
                            accessibilityLabel={`Question ${i + 1}`}
                            onPress={() => goq(i)}
                            style={[
                              styles.palCell,
                              {
                                backgroundColor: p.bg,
                                borderWidth: cur || st === 'unseen' ? (cur ? 2 : 1) : 0,
                                borderColor: cur ? tone.solid : T.line,
                              },
                              p.ring ? { borderBottomWidth: 3, borderBottomColor: p.ring } : null,
                            ]}
                          >
                            <Text style={[styles.palCellText, { color: p.fg }]}>{i + 1}</Text>
                          </Touchable>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
              <View style={styles.legendList}>
                {(['answered', 'seen', 'marked', 'markans', 'unseen'] as PalKey[]).map((k) => (
                  <View key={k} style={styles.legendRowItem}>
                    <View
                      style={[
                        styles.legendSwatch,
                        {
                          backgroundColor: PAL[k].bg,
                          borderWidth: k === 'unseen' || k === 'seen' ? 1 : 0,
                          borderColor: k === 'seen' ? `${ST.danger}55` : T.line,
                        },
                        PAL[k].ring
                          ? { borderBottomWidth: 3, borderBottomColor: PAL[k].ring }
                          : null,
                      ]}
                    />
                    <Text style={styles.legendItemText}>{PAL[k].l}</Text>
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>
        </>
      ) : null}

      {/* ── submit confirm ── */}
      {sheet === 'submit' ? (
        <>
          <Touchable
            accessibilityLabel="Close"
            onPress={() => setSheet(null)}
            style={styles.backdrop}
          >
            <View />
          </Touchable>
          <View
            style={[styles.sheet, { paddingHorizontal: 20, paddingBottom: insets.bottom + 22 }]}
          >
            <View style={[styles.grabber, { marginBottom: 14 }]} />
            <Text style={styles.confirmTitle}>Submit your test?</Text>
            <Text style={styles.confirmSub}>You can&apos;t change answers after submitting.</Text>
            <View style={styles.statGrid}>
              {[
                { v: answeredCount, l: 'answered', c: ST.success },
                { v: notAnswered, l: 'unanswered', c: ST.danger },
                { v: markedCount, l: 'marked', c: REVIEW },
              ].map((s) => (
                <View key={s.l} style={styles.statCell}>
                  <Text style={[styles.statVal, { color: s.c }]}>{s.v}</Text>
                  <Text style={styles.statLabel}>{s.l}</Text>
                </View>
              ))}
            </View>
            {notAnswered > 0 ? (
              <View style={styles.warnRow}>
                <Icon.bell size={14} color={ST.warning} />
                <Text style={styles.warnText}>
                  {notAnswered} unanswered {notAnswered === 1 ? 'question' : 'questions'}.
                </Text>
              </View>
            ) : null}
            <View style={styles.confirmActions}>
              <Touchable
                accessibilityLabel="Keep working"
                onPress={() => setSheet(null)}
                style={styles.ghostBtn}
              >
                <Text style={styles.ghostText}>Keep working</Text>
              </Touchable>
              <PrimaryButton
                label="Submit now"
                bg={tone.solid}
                height={46}
                fontSize={13.5}
                style={{ flex: 1 }}
                onPress={finish}
              />
            </View>
          </View>
        </>
      ) : null}

      {/* ── exit confirm ── */}
      {sheet === 'exit' ? (
        <>
          <Touchable
            accessibilityLabel="Close"
            onPress={() => setSheet(null)}
            style={styles.backdrop}
          >
            <View />
          </Touchable>
          <View
            style={[styles.sheet, { paddingHorizontal: 20, paddingBottom: insets.bottom + 22 }]}
          >
            <View style={[styles.grabber, { marginBottom: 14 }]} />
            <View style={[styles.exitIcon, { backgroundColor: ST.dangerSoft }]}>
              <Icon.x size={20} color={ST.danger} />
            </View>
            <Text style={styles.confirmTitle}>Leave the test?</Text>
            <Text style={styles.confirmSub}>
              The timer keeps running while you&apos;re away. You can come back and continue until
              it ends.
            </Text>
            <View style={{ gap: 9, marginTop: 18 }}>
              <Touchable
                accessibilityLabel="Leave test"
                onPress={() => navigation.goBack()}
                style={styles.leaveBtn}
              >
                <Text style={styles.leaveText}>Leave test</Text>
              </Touchable>
              <Touchable
                accessibilityLabel="Keep working"
                onPress={() => setSheet(null)}
                style={styles.keepBtn}
              >
                <Text style={styles.keepText}>Keep working</Text>
              </Touchable>
            </View>
          </View>
        </>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg, position: 'relative' },
  topBar: {
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink },
  topSub: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
  timer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  timerText: { fontFamily: FONTS.monoBold, fontSize: 13.5 },
  progRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 9 },
  progText: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: T.muted },
  qBody: { paddingTop: 16, paddingHorizontal: 16, paddingBottom: 18 },
  qHead: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 12, flexWrap: 'wrap' },
  qNum: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  qNumText: { fontFamily: FONTS.monoBold, fontSize: 13 },
  qMeta: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  markedPill: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: `${REVIEW}14`,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 5,
  },
  markedPillText: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: REVIEW,
    textTransform: 'uppercase',
  },
  qText: {
    fontSize: 16,
    color: T.ink,
    lineHeight: 24,
    marginBottom: 18,
    fontFamily: FONTS.sansMedium,
  },
  opt: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  optLetter: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optLetterText: { fontFamily: FONTS.monoBold, fontSize: 12.5 },
  optText: { flex: 1, fontSize: 14.5, color: T.ink, lineHeight: 21, paddingTop: 2 },
  qActions: { flexDirection: 'row', gap: 9, marginTop: 18 },
  qActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
  },
  qActionText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5 },
  navBar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  prevBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 46,
    paddingHorizontal: 16,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  prevText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
  // sheets
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(18,16,14,0.5)',
    zIndex: 60,
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 70,
    backgroundColor: T.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  grabber: {
    width: 40,
    height: 5,
    borderRadius: 5,
    backgroundColor: T.line,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 4,
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  sheetTitle: { fontFamily: FONTS.serif, fontSize: 18, color: T.ink },
  legendRow: {
    flexDirection: 'row',
    gap: 13,
    paddingHorizontal: 18,
    paddingBottom: 10,
    flexWrap: 'wrap',
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 12, height: 12, borderRadius: 4 },
  legendText: { fontSize: 11, color: T.muted },
  palSecHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 8,
  },
  palSecName: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: T.mutedSoft },
  palSecCount: { fontSize: 10, fontFamily: FONTS.monoBold },
  palGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  palCell: {
    width: '14.2%',
    height: 40,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  palCellText: { fontFamily: FONTS.monoBold, fontSize: 13.5 },
  legendList: { paddingTop: 12, borderTopWidth: 1, borderTopColor: T.line, gap: 8 },
  legendRowItem: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  legendSwatch: { width: 16, height: 16, borderRadius: 5 },
  legendItemText: { fontSize: 11.5, color: T.muted },
  confirmTitle: { fontFamily: FONTS.serif, fontSize: 21, color: T.ink },
  confirmSub: { fontSize: 13, color: T.muted, marginTop: 6, lineHeight: 19 },
  statGrid: { flexDirection: 'row', gap: 9, marginVertical: 16 },
  statCell: {
    flex: 1,
    backgroundColor: T.surfaceAlt,
    borderRadius: 11,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  statVal: { fontSize: 20, fontFamily: FONTS.monoBold, color: T.ink },
  statLabel: {
    fontSize: 9,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    marginTop: 2,
  },
  warnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: `${ST.warning}12`,
    borderRadius: 9,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  warnText: { fontSize: 12, color: ST.warning },
  confirmActions: { flexDirection: 'row', gap: 9 },
  ghostBtn: {
    flex: 1,
    height: 46,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostText: { fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: T.ink },
  exitIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  leaveBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: ST.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  leaveText: { fontFamily: FONTS.sansBold, fontSize: 14.5, color: '#fff' },
  keepBtn: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keepText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
});
