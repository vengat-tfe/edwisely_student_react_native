// Adaptive exam runner — 1:1 with the prototype's AdaptiveExam. No fixed total;
// difficulty adapts to performance, no going back. Separate screen from the
// objective runner (by design).
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';
import { useKeepScreenAwake } from '@core/hooks';

import { Bar, PrimaryButton } from '../components';
import { ADP, bloomFromDiff } from '../data/assessments';
import { Icon } from '../Icons';
import type {
  AdaptiveHistoryEntry,
  AdaptiveQuestion,
  AssessmentsStackParamList,
  Difficulty,
} from '../types';
import { clockOf, DIFF_C, FONTS, inkOn, ST, T, TEAL } from '../theme';

const drawQ = (diff: Difficulty, seenList: AdaptiveHistoryEntry[]): AdaptiveQuestion => {
  const seen = seenList.map((h) => h.q.q);
  const pool = ADP.pool.filter((p) => p.d === diff && !seen.includes(p.q));
  const any = ADP.pool.filter((p) => !seen.includes(p.q));
  const src = pool.length ? pool : any.length ? any : ADP.pool;
  return src[Math.floor(Math.random() * src.length)]!;
};

export const AdaptiveExamScreen = (): JSX.Element => {
  const navigation = useNavigation<NativeStackNavigationProp<AssessmentsStackParamList>>();
  const { params } = useRoute<RouteProp<AssessmentsStackParamList, 'AdaptiveExam'>>();
  const insets = useSafeAreaInsets();
  const A = ADP;
  const tone = TEAL;

  // Screen stays ON for the whole exam — the display must never dim/lock mid-question.
  // Released on unmount (submit / exit) → normal auto-lock returns.
  useKeepScreenAwake(true, 'adaptive-exam');

  const [secs, setSecs] = useState(A.durationMin * 60);
  const [history, setHistory] = useState<AdaptiveHistoryEntry[]>([]);
  const [difficulty, setDifficulty] = useState<Difficulty>(A.startDifficulty);
  const [current, setCurrent] = useState<AdaptiveQuestion>(() => drawQ(A.startDifficulty, []));
  const [num, setNum] = useState(1);
  const [sel, setSel] = useState<number | null>(null);
  const [sheet, setSheet] = useState<'end' | null>(null);
  const doneRef = useRef(false);
  const histRef = useRef(history);
  histRef.current = history;
  const qStart = useRef(Date.now());

  const finish = (): void => {
    if (doneRef.current) return;
    doneRef.current = true;
    navigation.replace('AssessmentsSubmitted', {
      kind: 'adp',
      answered: histRef.current.length,
      origin: params?.origin,
    });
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

  const lowTime = secs <= 30;
  const correctSoFar = history.filter((h) => h.correct).length;
  const dColor = DIFF_C[difficulty] ?? ST.warning;

  const submitAnswer = (): void => {
    if (sel == null) return;
    const correct = sel === current.answer;
    const timeMs = Date.now() - qStart.current;
    const nextDiff: Difficulty = correct
      ? difficulty === 'Easy'
        ? 'Medium'
        : 'Hard'
      : difficulty === 'Hard'
        ? 'Medium'
        : 'Easy';
    const entry: AdaptiveHistoryEntry = {
      q: current,
      picked: sel,
      correct,
      d: difficulty,
      topic: current.topic || 'General',
      bloom: bloomFromDiff(difficulty),
      timeMs,
    };
    const newHist = [...history, entry];
    setHistory(newHist);
    setDifficulty(nextDiff);
    setSel(null);
    setCurrent(drawQ(nextDiff, newHist));
    setNum((n) => n + 1);
    qStart.current = Date.now();
  };

  return (
    <View style={styles.screen}>
      {/* top bar */}
      <View style={[styles.topBar, { paddingTop: insets.top + 12 }]}>
        <View style={styles.topRow}>
          <Touchable
            accessibilityLabel="End"
            onPress={() => setSheet('end')}
            style={styles.iconBtn}
          >
            <Icon.chevronLeft size={16} color={T.muted} />
          </Touchable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.topTitle} numberOfLines={1}>
              {A.title}
            </Text>
            <Text style={styles.topSub}>
              Question {num} · {correctSoFar} correct
            </Text>
          </View>
          <View style={[styles.timer, lowTime ? { backgroundColor: ST.dangerSoft } : null]}>
            <Icon.clock size={12} color={lowTime ? ST.danger : T.muted} />
            <Text style={[styles.timerText, { color: lowTime ? ST.danger : T.ink }]}>
              {clockOf(secs)}
            </Text>
          </View>
        </View>
        <View style={styles.progRow}>
          <Text style={styles.progLabel}>TIME</Text>
          <View style={{ flex: 1 }}>
            <Bar
              value={((A.durationMin * 60 - secs) / (A.durationMin * 60)) * 100}
              color={lowTime ? ST.danger : tone.solid}
              height={5}
              track={T.surfaceAlt}
            />
          </View>
          <Text style={styles.progNote}>NO FIXED TOTAL</Text>
        </View>
      </View>

      {/* question */}
      <ScrollView contentContainerStyle={styles.qBody} showsVerticalScrollIndicator={false}>
        <View style={styles.qHead}>
          <View style={[styles.qNum, { backgroundColor: tone.soft }]}>
            <Text style={[styles.qNumText, { color: tone.ink }]}>{num}</Text>
          </View>
          <View style={{ minWidth: 0 }}>
            <Text style={styles.qHeadTitle}>Question {num}</Text>
            <Text style={styles.qHeadTopic}>{current.topic}</Text>
          </View>
          <View style={[styles.diffPill, { backgroundColor: `${dColor}1A` }]}>
            <View style={[styles.diffDot, { backgroundColor: dColor }]} />
            <Text style={[styles.diffText, { color: dColor }]}>{difficulty}</Text>
          </View>
        </View>
        <Text style={styles.qText}>{current.q}</Text>
        <View style={{ gap: 10 }}>
          {current.options.map((opt, k) => {
            const on = sel === k;
            return (
              <Touchable
                key={k}
                accessibilityLabel={opt}
                onPress={() => setSel(k)}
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
        <View style={styles.hintRow}>
          <Icon.info size={13} color={T.mutedSoft} />
          <Text style={styles.hintText}>
            Submit to get the next question — you can&apos;t go back.
          </Text>
        </View>
      </ScrollView>

      {/* footer */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <PrimaryButton
          label="Submit & next"
          bg={tone.solid}
          height={48}
          fontSize={14.5}
          full
          disabled={sel == null}
          trailing={<Icon.arrowRight size={15} color={inkOn(tone.solid)} />}
          onPress={submitAnswer}
        />
      </View>

      {/* ── end confirm ── */}
      {sheet === 'end' ? (
        <>
          <Touchable
            accessibilityLabel="Close"
            onPress={() => setSheet(null)}
            style={styles.backdrop}
          >
            <View />
          </Touchable>
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 22 }]}>
            <View style={styles.grabber} />
            <View style={[styles.endIcon, { backgroundColor: tone.soft }]}>
              <Icon.flag size={19} color={tone.solid} />
            </View>
            <Text style={styles.confirmTitle}>Are you sure you want to end?</Text>
            <Text style={styles.confirmSub}>
              {history.length === 0
                ? 'You haven’t answered anything yet — nothing will be submitted.'
                : `Your ${history.length} answered question${history.length !== 1 ? 's' : ''} will be submitted for evaluation. You can't go back to add more.`}
            </Text>
            <View style={{ gap: 9, marginTop: 18 }}>
              <Touchable
                accessibilityLabel={history.length === 0 ? 'Leave test' : 'End test'}
                onPress={history.length === 0 ? () => navigation.goBack() : finish}
                style={styles.leaveBtn}
              >
                <Text style={styles.leaveText}>
                  {history.length === 0 ? 'Leave test' : 'Yes, end the test'}
                </Text>
              </Touchable>
              <Touchable
                accessibilityLabel="Keep going"
                onPress={() => setSheet(null)}
                style={styles.keepBtn}
              >
                <Text style={styles.keepText}>Keep going</Text>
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
  progLabel: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: T.muted },
  progNote: { fontSize: 9.5, fontFamily: FONTS.mono, color: T.mutedSoft, letterSpacing: 0.3 },
  qBody: { paddingTop: 16, paddingHorizontal: 16, paddingBottom: 18 },
  qHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
    flexWrap: 'wrap',
  },
  qNum: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  qNumText: { fontFamily: FONTS.monoBold, fontSize: 13 },
  qHeadTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink, lineHeight: 15 },
  qHeadTopic: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginTop: 2,
  },
  diffPill: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 8,
  },
  diffDot: { width: 8, height: 8, borderRadius: 4 },
  diffText: { fontSize: 11, fontFamily: FONTS.monoBold },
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
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18 },
  hintText: { fontSize: 11, color: T.mutedSoft, fontFamily: FONTS.mono },
  footer: {
    paddingHorizontal: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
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
    paddingHorizontal: 20,
  },
  grabber: {
    width: 40,
    height: 5,
    borderRadius: 5,
    backgroundColor: T.line,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 14,
  },
  endIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  confirmTitle: { fontFamily: FONTS.serif, fontSize: 21, color: T.ink },
  confirmSub: { fontSize: 13, color: T.muted, marginTop: 6, lineHeight: 20 },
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
