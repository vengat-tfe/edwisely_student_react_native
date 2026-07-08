// Live graded lesson (assessment) — lobby / "wait" screen. Listens to the Firestore control
// doc and auto-advances to the live runner when the faculty starts (current_question > 0). The
// student just waits here; there's no manual "Enter" — advancing early only lands on the live
// screen's identical waiting state, so it's driven entirely by the faculty. (Reveal mode is
// faculty-controlled via Firestore auto_result, not chosen here.) Back exits the module.
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { LobbyBadge, PageHeader, Pill, PulseDot, ScreenWash } from '../components';
import { decideEntry, docId, liveApi } from '../services/liveAssessmentApi';
import type { LiveMetaInfo, LiveQuestionDoc } from '../services/liveTypes';
import { Icon } from '../Icons';
import { FONTS, ORANGE, T, TEAL } from '../theme';
import type { LiveInteractiveTeachingStackParamList } from '../types';

type Nav = NativeStackNavigationProp<LiveInteractiveTeachingStackParamList>;
type Rt = RouteProp<LiveInteractiveTeachingStackParamList, 'LessonLobby'>;

type WaitReason = 'start' | 'answered' | 'timeout';
const WAIT_COPY: Record<WaitReason, string> = {
  start: 'Waiting for your faculty to start…',
  answered: 'Answer locked in — waiting for your faculty…',
  timeout: 'Waiting for your faculty to load the next question…',
};

export const LessonLobbyScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Rt>();
  const tone = TEAL;
  const id = docId(params.testId, params.code);
  const started = useRef(false);

  const [bank, setBank] = useState<LiveQuestionDoc[]>([]);
  const [waitReason, setWaitReason] = useState<WaitReason>('start');
  const bankRef = useRef<LiveQuestionDoc[]>([]);
  bankRef.current = bank;
  const lastInfoRef = useRef<LiveMetaInfo | null>(null);

  const goHome = useCallback((): void => {
    (navigation.getParent() as { goBack: () => void } | undefined)?.goBack();
  }, [navigation]);

  const begin = useCallback((): void => {
    if (started.current) return;
    started.current = true;
    navigation.replace('LessonLive', params);
  }, [navigation, params]);

  // The gate: keep the student on this lobby until there's an actionable question for THEM —
  // enter the runner only when the current question is unanswered & still timed, or when its
  // answer has been published (reveal). Otherwise stay here with a reason-specific message.
  const evaluate = useCallback(
    async (info: LiveMetaInfo | null): Promise<void> => {
      if (!info) return;
      if (info.status === 'completed') {
        begin();
        return;
      }
      const n = info.current_question ?? 0;
      const q = n > 0 ? bankRef.current[n - 1] : undefined;
      // Bank not loaded yet / not started → hold; the bank-ready effect re-runs this.
      if (n <= 0 || !q || q.id == null) {
        setWaitReason('start');
        return;
      }
      const ans = await liveApi.readAnswer(id, q.id, params.studentId).catch(() => null);
      // A real selection = answered; an empty timeout doc (selected_option null) is NOT.
      const gate = decideEntry(info, bankRef.current, ans?.selected_option != null);
      if (gate.enter) begin();
      else setWaitReason(gate.reason);
    },
    [id, params.studentId, begin],
  );

  // Read the ordered question bank once (needed to map current_question → the question/timer).
  useEffect(() => {
    let alive = true;
    void (async () => {
      const qs = await liveApi.readQuestions(id).catch(() => []);
      if (alive) setBank(qs);
    })();
    return () => {
      alive = false;
    };
  }, [id]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      goHome();
      return true;
    });
    return () => sub.remove();
  }, [goHome]);

  // Master listener → re-run the gate on every faculty update.
  useEffect(() => {
    const unsub = liveApi.listenMeta(id, (info) => {
      lastInfoRef.current = info;
      void evaluate(info);
    });
    return () => unsub();
  }, [id, evaluate]);

  // When the bank finishes loading, replay the latest metadata through the gate (the first
  // snapshot can beat the async bank read on a mid-session join).
  useEffect(() => {
    if (bank.length) void evaluate(lastInfoRef.current);
  }, [bank, evaluate]);

  return (
    <View style={styles.flex}>
      <ScreenWash soft={tone.soft} />
      <PageHeader title="Live class" subtitle="Graded concept check" onBack={goHome} tone={tone} />
      <ScrollView contentContainerStyle={styles.lobbyScroll} showsVerticalScrollIndicator={false}>
        <LobbyBadge tone={tone} icon="bulb" />
        <Text style={styles.lobbyTitle}>{params.title}</Text>
        <Text style={styles.lobbyDesc}>
          A graded concept check. Answer fast — each question is timed and scored.
        </Text>
        <View style={styles.pillRow}>
          <Pill
            bg={ORANGE.soft}
            color={ORANGE.ink}
            icon={<Icon.target size={12} color={ORANGE.solid} />}
          >
            Graded
          </Pill>
        </View>
        <View style={styles.waitRow}>
          <PulseDot size={7} color={tone.solid} />
          <Text style={styles.waitText}>{WAIT_COPY[waitReason]}</Text>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  lobbyScroll: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 24,
  },
  lobbyTitle: {
    fontFamily: FONTS.serif,
    fontSize: 26,
    color: T.ink,
    letterSpacing: -0.3,
    marginTop: 18,
    textAlign: 'center',
  },
  lobbyDesc: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.muted,
    marginTop: 6,
    lineHeight: 19.5,
    maxWidth: 290,
    textAlign: 'center',
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 16,
    justifyContent: 'center',
  },
  waitRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 22 },
  waitText: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted },
});
