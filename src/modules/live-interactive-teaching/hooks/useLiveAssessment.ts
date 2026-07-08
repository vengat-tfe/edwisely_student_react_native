// Orchestration for the faculty-paced, Firestore-driven live flow. Screens consume this and
// just render — all real-time logic (question delivery, timer from ques_published_time + live
// extensions, submit to Firestore + REST, score chips, completion, end) lives here. Mirrors the
// native LVTakeTestViewController (STUDENT_LIVE_ASSESSMENT_FLOW.md §6). See
// LIVE_ASSESSMENT_IMPLEMENTATION.md.
import { useCallback, useEffect, useRef, useState } from 'react';

import { liveApi, docId, remainingSecFor } from '../services/liveAssessmentApi';
import type {
  LiveMetaInfo,
  LiveOption,
  LiveQuestionDoc,
  LiveStudentDoc,
} from '../services/liveTypes';

export interface LiveSessionInput {
  testId: number;
  code: string;
  studentId: number;
  /** profile fields for the join / status writes (from validateCode). */
  student: LiveStudentDoc;
}

export type LivePhase = 'waiting' | 'live' | 'timeout' | 'reveal' | 'completed';

export interface LiveState {
  phase: LivePhase;
  currentIndex: number; // 1-based current_question (0 = not started)
  total: number;
  question: LiveQuestionDoc | null;
  options: LiveOption[];
  remainingSec: number | null; // null = untimed / not started
  autoResult: number; // 1 reveal correct/wrong · 0 attempted/unattempted
  isSubmitted: boolean;
  isReveal: boolean; // faculty published the answer for this question
  selectedId: number | null; // selected option id (null = none)
  chips: { correct: number; wrong: number; correctLabel: string; wrongLabel: string };
}

const emptyChips = (): LiveState['chips'] => ({
  correct: 0,
  wrong: 0,
  correctLabel: 'Correct',
  wrongLabel: 'Wrong',
});

export const useLiveAssessment = (input: LiveSessionInput) => {
  const id = docId(input.testId, input.code);
  const uid = input.studentId;

  const [bank, setBank] = useState<LiveQuestionDoc[]>([]);
  const [info, setInfo] = useState<LiveMetaInfo | null>(null);
  const [liveQ, setLiveQ] = useState<LiveQuestionDoc | null>(null); // enriched by the question listener
  const [remainingSec, setRemainingSec] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isReveal, setIsReveal] = useState(false);
  const [chips, setChips] = useState<LiveState['chips']>(emptyChips());
  const [completed, setCompleted] = useState(false);

  const bankRef = useRef<LiveQuestionDoc[]>([]);
  bankRef.current = bank;
  const startRef = useRef<number>(Date.now()); // for time_spent
  const submittedRef = useRef(false);
  submittedRef.current = isSubmitted;
  const selectedRef = useRef<number | null>(null);
  selectedRef.current = selectedId;
  const seenSentRef = useRef(false);
  const publishRef = useRef(-1);
  const curIdxRef = useRef(0);
  const qUnsubRef = useRef<(() => void) | null>(null);
  const endedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const currentIndex = info?.current_question ?? 0;
  const autoResult = info?.auto_result ?? 0;
  const question = liveQ;
  const options = question?.questions_options ?? question?.options ?? [];

  // ── Read the ordered question bank (participation was seeded at Join) ───────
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

  // ── Recompute the live score chips from Firestore answer docs ──────────────
  const refreshChips = useCallback(
    async (upTo: number) => {
      const qs = bankRef.current;
      let correct = 0;
      let wrong = 0;
      for (const q of qs) {
        if (q.id == null) continue;
        const ans = await liveApi.readAnswer(id, q.id, uid).catch(() => null);
        if (ans && ans.selected_option != null) {
          if (autoResult === 1) {
            if (ans.is_correct) correct += 1;
            else wrong += 1;
          } else {
            correct += 1; // "attempted"
          }
        }
      }
      if (autoResult === 1) {
        setChips({ correct, wrong, correctLabel: 'Correct', wrongLabel: 'Wrong' });
      } else {
        const attemptedWrong = Math.max(0, upTo - 1 - correct);
        setChips({
          correct,
          wrong: attemptedWrong,
          correctLabel: 'Attempted',
          wrongLabel: 'Unattempted',
        });
      }
    },
    [id, uid, autoResult],
  );

  // ── Compute remaining time from timelimit − (now − ques_published_time) ────
  const computeRemaining = useCallback(
    (q: LiveQuestionDoc | null): number | null => remainingSecFor(q),
    [],
  );

  // ── Load a question into the live slot (reset per-question state + listen) ──
  const loadQuestion = useCallback(
    (q: LiveQuestionDoc) => {
      setSelectedId(null);
      setIsSubmitted(false);
      setIsReveal(false);
      startRef.current = Date.now();
      setLiveQ(q);
      setRemainingSec(computeRemaining(q));
      // Per-question listener for live timelimit extensions.
      qUnsubRef.current?.();
      if (q.id != null) {
        qUnsubRef.current = liveApi.listenQuestion(id, q.id, (fresh) => {
          if (!fresh) return;
          setLiveQ((prev) => ({ ...prev, ...fresh }));
          setRemainingSec(computeRemaining(fresh));
        });
        // Restore a prior answer (re-entry / rejoin) so an already-answered question isn't served
        // blank and can't be answered twice. (The lobby gate normally only lets an UNanswered
        // question through, so this is a safety net + the reveal-on-rejoin path.)
        void liveApi
          .readAnswer(id, q.id, uid)
          .then((ans) => {
            // Only a REAL prior selection counts as "answered" — an empty timeout doc
            // (selected_option null) must not lock the question as submitted.
            if (ans?.selected_option == null) return;
            setIsSubmitted(true);
            submittedRef.current = true;
            setSelectedId(ans.selected_option);
            selectedRef.current = ans.selected_option;
          })
          .catch(() => undefined);
      }
    },
    [id, uid, computeRemaining],
  );

  // ── Submit (manual or auto — same write path either way) ───────────────────
  const doSubmit = useCallback(
    (_auto: boolean) => {
      const q = liveQ;
      if (!q || q.id == null || submittedRef.current) return;
      const opts = q.questions_options ?? q.options ?? [];
      const sel = selectedRef.current;
      const chosen = sel != null ? opts.find((o) => o.id === sel) : undefined;
      const answerId = chosen?.id ?? 0;
      const isCorrect = chosen?.is_answer === 1;
      const timeSpent = Math.max(0, Math.floor((Date.now() - startRef.current) / 1000));
      setIsSubmitted(true);
      submittedRef.current = true;
      // Only persist a REAL selection. An empty auto-submit (timed out with nothing picked) is
      // left as no answer doc — that's the natural "unattempted" state, and it guarantees a blank
      // submit can never overwrite a real answer written on an earlier visit (rejoin / reveal).
      if (answerId !== 0) {
        void liveApi
          .writeAnswer(id, q.id, uid, { isCorrect, selectedOption: answerId, timeSpent })
          .catch(() => undefined);
        // Canonical REST copy (fire-and-forget).
        liveApi.submitLiveQuestion({
          testId: input.testId,
          questionId: q.id,
          questionType: q.question_type ?? '2',
          answer: answerId,
          timetaken: timeSpent,
        });
      }
      void refreshChips(curIdxRef.current);
    },
    [id, uid, liveQ, input.testId, refreshChips],
  );
  const submitRef = useRef(doSubmit);
  submitRef.current = doSubmit;

  // ── Timeout with NO selection ──────────────────────────────────────────────
  // Record a "seen but unanswered" (empty answer) on the two submit sinks — faithful to the
  // spec (Doc-2 §10 #5: auto-submit writes an empty answer). BUT does NOT flip `isSubmitted`, so
  // the runner keeps showing the question in its blocked "time's up" state rather than the
  // "Answer locked in" placeholder. Only ever fires from the countdown for the active question
  // the student didn't answer, so the empty write can't overwrite a real answer.
  const doTimeout = useCallback(() => {
    const q = liveQ;
    if (!q || q.id == null || submittedRef.current) return;
    const timeSpent = Math.max(0, Math.floor((Date.now() - startRef.current) / 1000));
    void liveApi
      .writeAnswer(id, q.id, uid, { isCorrect: false, selectedOption: null, timeSpent })
      .catch(() => undefined);
    liveApi.submitLiveQuestion({
      testId: input.testId,
      questionId: q.id,
      questionType: q.question_type ?? '2',
      answer: 0,
      timetaken: timeSpent,
    });
    void refreshChips(curIdxRef.current);
  }, [id, uid, liveQ, input.testId, refreshChips]);
  const timeoutRef = useRef(doTimeout);
  timeoutRef.current = doTimeout;

  // ── Master listener: metadata/info drives everything ───────────────────────
  useEffect(() => {
    const unsub = liveApi.listenMeta(id, (data) => {
      if (!data) return;
      setInfo(data);
      curIdxRef.current = data.current_question ?? 0;

      if (data.status === 'completed') {
        setCompleted(true);
        return;
      }

      // Auto-result reveal: faculty published an answer for the current question.
      if (
        (data.auto_result ?? 0) === 1 &&
        (data.publish_answer ?? -1) >= 0 &&
        publishRef.current < (data.publish_answer ?? -1)
      ) {
        const pubIdx = data.publish_answer ?? 0;
        if (!submittedRef.current) submitRef.current(true);
        publishRef.current = pubIdx;
        const q = bankRef.current[pubIdx - 1];
        if (q) {
          setLiveQ(q);
          setIsReveal(true);
        }
        void refreshChips(data.current_question ?? 0);
        return;
      }

      // Question advance.
      const idx = data.current_question ?? 0;
      if (idx > 0 && idx <= bankRef.current.length) {
        const q = bankRef.current[idx - 1]!;
        // A new question arrived while the previous was unsubmitted → auto-submit it first.
        if (liveQ && liveQ.id !== q.id && !submittedRef.current) submitRef.current(true);
        loadQuestion(q);
        if (!seenSentRef.current) {
          seenSentRef.current = true;
          liveApi.updateSeenStatus(input.testId);
        }
      }
      void refreshChips(idx);
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // ── Catch-up (mid-session entry race) ──────────────────────────────────────
  // On a rejoin / already-started join the FIRST metadata snapshot can arrive before the async
  // question-bank read resolves, so the master listener above can't place the current question
  // (bank still empty) and the screen would be stuck on "waiting". Replay the latest metadata
  // ONCE when the bank arrives — placing the live question (or, if its answer was published, the
  // reveal). Guarded so it never duplicates work the master listener already did.
  const infoRef = useRef<LiveMetaInfo | null>(null);
  infoRef.current = info;
  const caughtUpRef = useRef(false);
  useEffect(() => {
    if (caughtUpRef.current || bank.length === 0) return;
    caughtUpRef.current = true;
    const data = infoRef.current;
    if (!data || data.status === 'completed') return;
    const n = data.current_question ?? 0;
    if (n <= 0 || n > bank.length) return;
    const q = bank[n - 1];
    if (!q || q.id == null || liveQ?.id === q.id) return; // already placed by the master listener
    const published = (data.auto_result ?? 0) === 1 && (data.publish_answer ?? -1) === n;
    if (published) {
      publishRef.current = data.publish_answer ?? -1;
      setLiveQ(q);
      setIsReveal(true);
      void liveApi
        .readAnswer(id, q.id, uid)
        .then((ans) => {
          if (ans?.selected_option != null) {
            setSelectedId(ans.selected_option);
            selectedRef.current = ans.selected_option;
          }
        })
        .catch(() => undefined);
    } else {
      loadQuestion(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bank]);

  // ── Client-side countdown. Keeps running AFTER submit — the question stays timed until it
  // ends or the faculty advances; answering only LOCKS the choice, it doesn't stop the clock
  // (matches the prototype: the ring keeps ticking and goes red near 0). Restarts per question
  // (keyed on the question id); stops only on reveal / completion. Auto-submit at 0 is guarded
  // so an already-submitted question isn't re-submitted. Faculty time extensions reset
  // remainingSec via the question listener and this same interval carries on. ──
  useEffect(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (remainingSec == null || remainingSec <= 0 || isReveal || completed) return undefined;
    timerRef.current = setInterval(() => {
      setRemainingSec((s) => {
        if (s == null) return s;
        if (s <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          if (!submittedRef.current) {
            if (selectedRef.current != null) {
              // Picked an option → LOCK it (submit + "Answer locked in" placeholder).
              submitRef.current(true);
            } else {
              // Nothing picked → RECORD the timeout on the backend (empty answer) but keep the
              // question on screen in its blocked state (no "Answer locked in").
              timeoutRef.current();
            }
          }
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveQ?.id, isReveal, completed]);

  // ── auto_result 1: reveal the correct answer the moment the question TIMER ENDS ─────────────
  // Client-side, matching the prototype ("the correct answer appears when the timer ends") — no
  // dependence on a faculty "publish". Fires whether the student answered, answered wrong, or
  // didn't answer at all. The reveal then STAYS (isReveal stops the timer) until the faculty
  // advances (current_question changes → loadQuestion clears it) or ends the test. For
  // auto_result 0 this never fires, so a timed-out question shows the blocked "time's up" state
  // and correctness is only revealed on the final results page.
  useEffect(() => {
    if (autoResult === 1 && remainingSec === 0 && !isReveal && !completed && liveQ != null) {
      publishRef.current = curIdxRef.current;
      setIsReveal(true);
    }
  }, [autoResult, remainingSec, isReveal, completed, liveQ]);

  // Cleanup all listeners on unmount.
  useEffect(
    () => () => {
      qUnsubRef.current?.();
      if (timerRef.current) clearInterval(timerRef.current);
    },
    [],
  );

  // ── Actions exposed to the screen ──────────────────────────────────────────
  const select = useCallback(
    (optionId: number) => {
      if (isSubmitted || isReveal) return;
      setSelectedId(optionId);
    },
    [isSubmitted, isReveal],
  );

  const submit = useCallback(() => submitRef.current(false), []);

  const end = useCallback(
    async (isExit: boolean, autoSubmitted = false): Promise<void> => {
      if (endedRef.current) return;
      endedRef.current = true;
      await liveApi.endStudentTest(input.testId).catch(() => undefined);
      await liveApi
        .setStudentStatus(id, uid, input.student, autoSubmitted ? 'auto_submitted' : 'completed')
        .catch(() => undefined);
    },
    [id, uid, input.testId, input.student],
  );

  const phase: LivePhase = completed
    ? 'completed'
    : isReveal
      ? 'reveal'
      : currentIndex <= 0
        ? 'waiting'
        : remainingSec === 0 && !isSubmitted
          ? 'timeout'
          : 'live';

  const state: LiveState = {
    phase,
    currentIndex,
    total: bank.length,
    question,
    options,
    remainingSec,
    autoResult,
    isSubmitted,
    isReveal,
    selectedId,
    chips,
  };

  return { ...state, select, submit, end, completed };
};
