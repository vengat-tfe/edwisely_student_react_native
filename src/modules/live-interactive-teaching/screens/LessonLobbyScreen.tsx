// Live graded lesson (assessment) — lobby / "wait" screen. Listens to the Firestore control
// doc and auto-advances to the live runner when the faculty starts (current_question > 0). The
// student just waits here; there's no manual "Enter" — advancing early only lands on the live
// screen's identical waiting state, so it's driven entirely by the faculty. (Reveal mode is
// faculty-controlled via Firestore auto_result, not chosen here.) Back exits the module.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { showConfirm } from '@core/utils';

import { LobbyBadge, PageHeader, Pill, PulseDot, ScreenWash } from '../components';
import { Icon } from '../Icons';
import { decideEntry, docId, isAutoPaced, liveApi } from '../services/liveAssessmentApi';
import type { LiveMetaInfo, LiveQuestionDoc } from '../services/liveTypes';
import { FONTS, ST, T, TEAL } from '../theme';
import type { LiveInteractiveTeachingStackParamList } from '../types';

type Nav = NativeStackNavigationProp<LiveInteractiveTeachingStackParamList>;
type Rt = RouteProp<LiveInteractiveTeachingStackParamList, 'LessonLobby'>;

type WaitReason = 'start' | 'answered' | 'timeout';
// Faculty-paced: a human advances → "waiting for your faculty". Auto-paced (pacing_mode
// 'auto-paced'): questions advance automatically, so the between-questions copy drops "faculty".
// ('start' is unchanged — the faculty still opens the session in both modes.)
const WAIT_COPY: Record<WaitReason, string> = {
  start: 'Waiting for your faculty to start…',
  answered: 'Answer locked in — waiting for your faculty…',
  timeout: 'Waiting for your faculty to load the next question…',
};
const WAIT_COPY_AUTO: Record<WaitReason, string> = {
  start: 'Waiting for your faculty to start…',
  answered: 'Answer locked in — loading the next question…',
  timeout: 'Loading the next question…',
};

export const LessonLobbyScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Rt>();
  const tone = TEAL;
  const id = docId(params.testId, params.code);
  const started = useRef(false);
  const navigatingRef = useRef(false); // set when WE navigate (begin → runner / goHome → Dashboard)
  const confirmingRef = useRef(false); // a leave confirm is already open

  const [bank, setBank] = useState<LiveQuestionDoc[]>([]);
  const [joined, setJoined] = useState(0); // live count of joined students (lobby roster badge)
  const [waitReason, setWaitReason] = useState<WaitReason>('start');
  const bankRef = useRef<LiveQuestionDoc[]>([]);
  bankRef.current = bank;
  const lastInfoRef = useRef<LiveMetaInfo | null>(null);

  const goHome = useCallback((): void => {
    navigatingRef.current = true;
    (navigation.getParent() as { goBack: () => void } | undefined)?.goBack();
  }, [navigation]);

  const begin = useCallback((): void => {
    if (started.current) return;
    started.current = true;
    navigatingRef.current = true;
    navigation.replace('LessonLive', params);
  }, [navigation, params]);

  // ANY back (header or hardware) → confirm before leaving, pre-start included. Leaving keeps it
  // joinable (no endStudentTest) — the copy differs for pre-start (nothing missed yet) vs live.
  const requestExit = useCallback((): void => {
    if (confirmingRef.current) return;
    confirmingRef.current = true;
    const preStart = waitReason === 'start';
    showConfirm({
      title: 'Leave the live class?',
      message: preStart
        ? "You've joined but it hasn't started. You can rejoin with the same code once it's live."
        : "The class is still live. You can rejoin while it's running, but you'll miss any questions asked in the meantime.",
      confirmText: 'Leave',
      cancelText: 'Stay',
      destructive: true,
      onConfirm: () => {
        confirmingRef.current = false;
        goHome();
      },
      onCancel: () => {
        confirmingRef.current = false;
      },
    });
  }, [waitReason, goHome]);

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

  // Live roster count for the "N joined" badge (matches the faculty/web lobby).
  useEffect(() => {
    const unsub = liveApi.listenStudents(id, (rows) => setJoined(rows.length));
    return () => unsub();
  }, [id]);

  // Reliably intercept back on native-stack (the JS BackHandler doesn't win). Our own begin/goHome
  // set navigatingRef so the auto-advance to the runner and the exit itself aren't re-intercepted.
  useEffect(() => {
    const unsub = navigation.addListener('beforeRemove', (e) => {
      if (navigatingRef.current) return;
      e.preventDefault();
      requestExit();
    });
    return unsub;
  }, [navigation, requestExit]);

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

  // 'start' = the faculty hasn't begun yet → show the pre-test intro. Once it's live (answered /
  // timeout wait), drop the "answer fast" pitch + Graded pill for a neutral "in progress" state so
  // the screen never reads like the pre-start lobby while the assessment is already running.
  const isLive = waitReason !== 'start';
  const autoPaced = isAutoPaced(params.pacingMode);
  // Show the "N joined" count in EVERY audience mode, including open (LIT-S-004, web parity). The
  // count only ever includes real joins now (listenStudents filters on status joined/completed/
  // auto_submitted), so the roster over-report that first hid it in open mode (LIT-M-S-02) is gone.
  const showJoined = true;
  // Faculty-authored session description (LIT-S-006). Shown when the backend returns it on
  // validateCode; falls back to the canned copy otherwise.
  const description = params.description?.trim();

  return (
    <View style={styles.flex}>
      <ScreenWash soft={tone.soft} />
      <PageHeader
        title="Live Interactive Teaching"
        subtitle="Graded concept check"
        onBack={requestExit}
        tone={tone}
      />
      <ScrollView contentContainerStyle={styles.lobbyScroll} showsVerticalScrollIndicator={false}>
        <LobbyBadge tone={tone} icon="bulb" />
        {/* LI-MOB-004: match the web lobby copy — heading "You're in!" with the test name in the
            sub-line, not the test name as the heading. */}
        <Text style={styles.lobbyTitle}>You&apos;re in!</Text>
        <Text style={styles.lobbyDesc}>
          {isLive
            ? `${params.title} · in progress.`
            : `${params.title} · started by your faculty. It'll begin the moment your faculty starts.`}
        </Text>
        {description ? <Text style={styles.lobbyDescription}>{description}</Text> : null}
        <View style={styles.pillRow}>
          {isLive ? (
            <Pill
              bg={ST.dangerSoft}
              color={ST.danger}
              icon={<PulseDot size={7} color={ST.danger} />}
            >
              Live
            </Pill>
          ) : (
            <Pill bg={T.surfaceAlt} color={T.muted} icon={<View style={styles.idleDot} />}>
              Not started
            </Pill>
          )}
        </View>
        {bank.length > 0 ? (
          <View style={styles.metaRow}>
            <View style={styles.metaItem}>
              <Icon.list size={13} color={T.mutedSoft} />
              <Text style={styles.metaText}>
                {bank.length} {bank.length === 1 ? 'question' : 'questions'}
              </Text>
            </View>
            {showJoined ? (
              <View style={styles.metaItem}>
                <Icon.users size={13} color={T.mutedSoft} />
                <Text style={styles.metaText}>{joined} joined</Text>
              </View>
            ) : null}
          </View>
        ) : null}
        <View style={styles.waitRow}>
          <PulseDot size={7} color={tone.solid} />
          <Text style={styles.waitText}>
            {(autoPaced ? WAIT_COPY_AUTO : WAIT_COPY)[waitReason]}
          </Text>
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
  // Faculty-authored session description (LIT-S-006) — sits under the canned copy in a soft card.
  lobbyDescription: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    color: T.muted,
    marginTop: 12,
    lineHeight: 19,
    maxWidth: 300,
    textAlign: 'center',
    backgroundColor: T.surfaceAlt,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    overflow: 'hidden',
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 16,
    justifyContent: 'center',
  },
  idleDot: { width: 7, height: 7, borderRadius: 7, backgroundColor: T.mutedSoft },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    marginTop: 14,
  },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { fontFamily: FONTS.sansMedium, fontSize: 13, color: T.muted },
  waitRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 22 },
  waitText: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted },
});
