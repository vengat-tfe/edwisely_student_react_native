// Orchestration for the faculty-paced, Firestore-driven live flow. Screens consume this and
// just render — all real-time logic (question delivery, timer from ques_published_time + live
// extensions, submit to Firestore + REST, score chips, completion, end) lives here. Mirrors the
// native LVTakeTestViewController (STUDENT_LIVE_ASSESSMENT_FLOW.md §6). See
// LIVE_ASSESSMENT_IMPLEMENTATION.md.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useNetwork } from '@core/hooks';

import {
  liveApi,
  clockLooksWrong,
  docId,
  isAutoPaced,
  remainingSecFor,
  tsToMillis,
} from '../services/liveAssessmentApi';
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
  /** `reveal_correct` from validateCode (informational; the timer-end reveal is gated on the
   *  metadata `auto_result === 1`). */
  revealCorrect: string;
  /** `pacing_mode` from validateCode ('faculty-paced' | 'auto-paced'). Only drives copy — 'auto-paced'
   *  means questions advance automatically, so the between-questions text drops "your faculty". */
  pacingMode: string;
  /** profile fields for the join / status writes (from validateCode). */
  student: LiveStudentDoc;
}

export type LivePhase = 'waiting' | 'getready' | 'live' | 'timeout' | 'reveal' | 'completed';

export interface LiveState {
  phase: LivePhase;
  currentIndex: number; // 1-based current_question (0 = not started)
  total: number;
  question: LiveQuestionDoc | null;
  options: LiveOption[];
  remainingSec: number | null; // answering seconds left (null = untimed / not started)
  getReadyLeft: number | null; // "starts in X" seconds during the get-ready lead-in (else null)
  pauseLeft: number | null; // "next question in X" seconds during the between-questions pause
  autoResult: number; // 1 reveal correct/wrong · 0 attempted/unattempted
  isSubmitted: boolean;
  isReveal: boolean; // the correct answer is revealed (answer timer ended, auto_result 1)
  timedOut: boolean; // this question's own answering timer reached 0 (vs closed early / untimed)
  autoSubmitted: boolean; // the answer was locked in by the timer (not a manual Submit)
  clockError: boolean; // device date moved to the PAST mid-assessment → block answering until fixed
  revealMode: boolean; // per-question reveal is on (auto_result === 1)
  neverGraded: boolean; // "Never Graded" method (reveal_correct 'never') — answers/scores never shown
  autoPaced: boolean; // pacing_mode 'auto-paced' — questions advance automatically (copy: no "faculty")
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
  // LI-MOB-003: did THIS question close because the student's OWN answering timer reached 0 (genuine
  // "Time's up"), or was it closed with time still on the clock (the faculty moved on / an untimed
  // question)? The no-answer reveal label reads this: timer ran out → "Time's up — no answer
  // submitted"; timer still pending → just "No answer submitted".
  const [timedOut, setTimedOut] = useState(false);
  // S_LI_002: the answer was LOCKED IN automatically by the timer (a selected option the student
  // never tapped Submit on), not by a manual Submit — so the runner can say so clearly.
  const [autoSubmitted, setAutoSubmitted] = useState(false);
  // True while the prior-answer restore (readAnswer) for the freshly-loaded question is in flight.
  // The timer-expiry effect WAITS on this: when a student rejoins a question whose time is already up,
  // the effect would otherwise fire before the async restore and record an EMPTY timeout — overwriting
  // the answer they really submitted, so it wrongly showed "Time's up — no answer submitted".
  const [restorePending, setRestorePending] = useState(false);
  // Mid-assessment clock guard: the device date was moved to the PAST after the join-time check passed,
  // so the live timer can't be trusted → block answering until it's corrected (the reported bug).
  const [clockError, setClockError] = useState(false);
  const [chips, setChips] = useState<LiveState['chips']>(emptyChips());
  const [pauseLeft, setPauseLeft] = useState<number | null>(null);
  const [completed, setCompleted] = useState(false);

  const bankRef = useRef<LiveQuestionDoc[]>([]);
  bankRef.current = bank;
  const liveQRef = useRef<LiveQuestionDoc | null>(null);
  liveQRef.current = liveQ;
  const startRef = useRef<number>(Date.now()); // for time_spent (device entering time)
  const submittedRef = useRef(false);
  submittedRef.current = isSubmitted;
  const selectedRef = useRef<number | null>(null);
  selectedRef.current = selectedId;
  const seenSentRef = useRef(false);
  const publishRef = useRef(-1); // highest publish_answer index already revealed (monotonic)
  const remainingSecRef = useRef<number | null>(null);
  remainingSecRef.current = remainingSec;
  const isRevealRef = useRef(false);
  isRevealRef.current = isReveal;
  const completedRef = useRef(false);
  completedRef.current = completed;
  const revealPendingRef = useRef<number | null>(null); // publish arrived while timer still running
  const curIdxRef = useRef(0);
  const qUnsubRef = useRef<(() => void) | null>(null);
  const endedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const expiredRef = useRef(false); // guards the timer-expiry auto-submit to fire once per question
  const clockErrorRef = useRef(false);
  clockErrorRef.current = clockError;
  // Device→server clock offset (ms), measured once on entry (LIT #2). All remaining-time math runs on
  // `Date.now() + offset` so devices with differing system clocks agree with the server.
  const clockOffsetRef = useRef(0);

  const currentIndex = info?.current_question ?? 0;
  const autoResult = info?.auto_result ?? 0;
  const question = liveQ;
  const options = question?.questions_options ?? question?.options ?? [];

  // Latest faculty metadata, read imperatively from callbacks/effects (rejoin reveal, catch-up).
  const infoRef = useRef<LiveMetaInfo | null>(null);
  infoRef.current = info;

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

  // ── Compute remaining time from timelimit − (serverNow − ques_published_time) ────
  // serverNow = device clock + measured offset (LIT #2) so the countdown matches the server / other
  // devices regardless of this device's system-clock skew.
  const computeRemaining = useCallback(
    (q: LiveQuestionDoc | null): number | null =>
      remainingSecFor(q, Date.now() + clockOffsetRef.current),
    [],
  );

  // ── Measure the server clock offset once on entry (LIT #2) ──────────────────
  // Sync this device to the Firestore server clock so the countdown doesn't drift by the device's
  // system-clock skew (the ~3s Android/iOS mismatch that let a device submit after time was really
  // up). Once measured, re-derive the current question's remaining time with the corrected clock.
  useEffect(() => {
    let alive = true;
    void liveApi.measureServerOffset(id, uid).then((offset) => {
      if (!alive || offset === 0) return;
      clockOffsetRef.current = offset;
      const q = liveQRef.current;
      if (q && !isRevealRef.current && !completedRef.current) setRemainingSec(computeRemaining(q));
    });
    return () => {
      alive = false;
    };
  }, [id, uid, computeRemaining]);

  // ── Load a question into the live slot (reset per-question state + listen) ──
  const loadQuestion = useCallback(
    (q: LiveQuestionDoc) => {
      setSelectedId(null);
      setIsSubmitted(false);
      setIsReveal(false);
      revealPendingRef.current = null;
      startRef.current = Date.now();
      setLiveQ(q);
      setAutoSubmitted(false);
      expiredRef.current = false;
      // Gate the timer-expiry effect until we've checked for a prior answer (below) — otherwise a
      // rejoin to an already-expired question races the restore and records an empty timeout over the
      // real answer. No id → nothing to restore, so no gate.
      setRestorePending(q.id != null);
      const r0 = computeRemaining(q);
      setRemainingSec(r0);
      // Fresh question → not timed-out yet, UNLESS it loads already-expired (joined after its time was
      // up — then the timer IS the reason it's closed). null (untimed) / >0 (pending) → not timed out.
      setTimedOut(r0 != null && r0 <= 0);
      // Per-question listener for live timelimit extensions.
      qUnsubRef.current?.();
      if (q.id != null) {
        qUnsubRef.current = liveApi.listenQuestion(id, q.id, (fresh) => {
          if (!fresh) return;
          setLiveQ((prev) => ({ ...prev, ...fresh }));
          const rf = computeRemaining(fresh);
          setRemainingSec(rf);
          // A faculty time-extension can put seconds back on the clock → no longer timed out.
          setTimedOut(rf != null && rf <= 0);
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
            // Rejoin reveal (LIT-S-002): if the faculty has ALREADY published this question's answer
            // (auto_result on), show the reveal right away on rejoin instead of a bare "answered"
            // state — matching web, which shows the correct-answer review for the submitted question
            // when the faculty moves on. Without this the reveal never fires on the restored question
            // (the master listener's publish handler already ran for it before we re-entered).
            const data = infoRef.current;
            if (data && (data.auto_result ?? 0) === 1) {
              const idx = bankRef.current.findIndex((b) => b.id === q.id) + 1;
              if (idx > 0 && (data.publish_answer ?? -1) >= idx) {
                publishRef.current = Math.max(publishRef.current, data.publish_answer ?? -1);
                setIsReveal(true);
              }
            }
          })
          .catch(() => undefined)
          .finally(() => setRestorePending(false)); // restore checked → the expiry effect may proceed
      } else {
        setRestorePending(false);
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

  // ── Process ONE metadata/info snapshot → advance / reveal / completion. Extracted so the live
  //    listener AND the reconnect re-read (below) drive the state machine through identical logic. ──
  const processMeta = useCallback(
    (data: LiveMetaInfo | null): void => {
      if (!data) return;
      setInfo(data);
      curIdxRef.current = data.current_question ?? 0;

      if (data.status === 'completed') {
        // Flush a picked-but-not-submitted answer on the CURRENT question before ending. If the
        // student selected an option on the last question but never tapped Submit and the faculty
        // ends the assessment, that selection would otherwise be lost / counted as unattempted on the
        // Results page (LIT-M-S-09). Same auto-submit the advance path does, but gated on a real
        // selection — nothing picked stays the natural "unattempted" state. doSubmit writes to
        // Firestore + REST and no-ops if already submitted.
        if (liveQRef.current && !submittedRef.current && selectedRef.current != null) {
          submitRef.current(true);
        }
        setCompleted(true);
        return;
      }

      const idx = data.current_question ?? 0;
      const curQ = idx > 0 && idx <= bankRef.current.length ? bankRef.current[idx - 1]! : null;

      // ADVANCE WINS: if current_question points to a NEW question, load it (resetting the
      // submitted / reveal state). This runs on EVERY real question change, so a pending reveal can
      // never freeze the flow — the next question loads even if publish_answer is set this snapshot.
      if (curQ && liveQRef.current?.id !== curQ.id) {
        // A new question arrived while the previous was still unsubmitted → auto-submit it first.
        if (liveQRef.current && !submittedRef.current) submitRef.current(true);
        loadQuestion(curQ);
        if (!seenSentRef.current) {
          seenSentRef.current = true;
          liveApi.updateSeenStatus(input.testId);
        }
        void refreshChips(idx);
        return;
      }

      // REVEAL: only when the faculty enabled it (metadata auto_result === 1 — this is what decides
      // "graded assessment that shows the answer" vs "poll", regardless of test_type). Triggered by
      // the faculty PUBLISHING the answer (publish_answer = that question's 1-based index, usually at
      // its timer-end). Show the correct answer; it holds until the faculty advances current_question
      // (handled above). publishRef is monotonic so the same publish never re-fires.
      const pub = data.publish_answer ?? -1;
      if (
        (data.auto_result ?? 0) === 1 &&
        pub > 0 &&
        pub <= bankRef.current.length &&
        publishRef.current < pub
      ) {
        publishRef.current = pub;
        const rq = bankRef.current[pub - 1]!;
        if (liveQRef.current?.id !== rq.id) setLiveQ(rq); // keep the enriched doc if already on it
        // Reveal ONLY once the student's OWN timer has ended. If the faculty published while it's
        // still running (clock skew / no timelimit-shrink, esp. the last question), HOLD it so the
        // correct answer never shows while the student can still answer — the countdown submits at
        // 0 and the deferred-reveal effect fires it then.
        if (remainingSecRef.current == null || remainingSecRef.current <= 0) {
          if (!submittedRef.current) submitRef.current(true); // lock/write before revealing
          setIsReveal(true);
        } else {
          revealPendingRef.current = pub;
        }
      }
      void refreshChips(idx);
    },
    [loadQuestion, refreshChips, input.testId],
  );
  // Called from the (stable, [id]-only) listener + reconnect effects via a ref, so neither
  // re-subscribes when processMeta's identity changes.
  const processMetaRef = useRef(processMeta);
  processMetaRef.current = processMeta;

  // ── Master listener: metadata/info drives everything ───────────────────────
  useEffect(() => {
    const unsub = liveApi.listenMeta(id, (data) => processMetaRef.current(data));
    return () => unsub();
  }, [id]);

  // ── Re-sync on network reconnect (LI-MOB-002) ───────────────────────────────
  // While offline the Firestore metadata stream goes IDLE and only wakes on the next WRITE — so a
  // student who reconnects mid-question used to advance only when their own timer-end write woke the
  // stream (i.e. "after completing the present question time"). On every offline→online transition,
  // force a one-shot metadata READ: it wakes the stream AND returns the faculty's current question,
  // driving the same advance/reveal logic immediately so the student catches up right away.
  const { isConnected } = useNetwork();
  const wasConnectedRef = useRef(isConnected);
  useEffect(() => {
    const was = wasConnectedRef.current;
    wasConnectedRef.current = isConnected;
    if (!isConnected || was || completed) return; // act only on a real reconnect, and not post-end
    void liveApi
      .readMeta(id)
      .then((data) => processMetaRef.current(data))
      .catch(() => undefined);
  }, [isConnected, id, completed]);

  // ── Catch-up (mid-session entry race) ──────────────────────────────────────
  // On a rejoin / already-started join the FIRST metadata snapshot can arrive before the async
  // question-bank read resolves, so the master listener above can't place the current question
  // (bank still empty) and the screen would be stuck on "waiting". Replay the latest metadata
  // ONCE when the bank arrives — placing the live question (or, if its answer was published, the
  // reveal). Guarded so it never duplicates work the master listener already did.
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
    // Late / rejoin entry just loads the current question; the faculty's next publish drives the
    // reveal from there (publish_answer points at the FINISHED question, current_question the next).
    loadQuestion(q);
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
    // clockError pauses the countdown — while the device clock is flagged wrong the question is blocked
    // behind the "fix your time" overlay, so it must not tick down or auto-submit at a bogus 0.
    if (remainingSec == null || remainingSec <= 0 || isReveal || completed || clockError)
      return undefined;
    // PURE tick — only decrement. The at-zero side effect (auto-submit) lives in its own effect
    // below, NOT inside this updater: a setState updater must be pure, and reading selectedRef from
    // inside it missed a selection tapped in the final second (setSelectedId hadn't committed yet),
    // which is the intermittent "answer not auto-submitted" (S_LI_002).
    timerRef.current = setInterval(() => {
      setRemainingSec((s) => (s == null ? s : Math.max(0, s - 1)));
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
    // `remainingSec === 0` re-arms the interval when the timer is EXTENDED after it already hit 0
    // (faculty +15/+30s with 1–2s left — LIT-S-008). Once the countdown reaches 0 the interval is
    // cleared; the extension pushes remainingSec back above 0 via the question listener, and keying
    // on this boundary boolean (not remainingSec itself) restarts the countdown without recreating
    // the interval on every per-second tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveQ?.id, isReveal, completed, clockError, remainingSec === 0]);

  // ── Timer-expiry auto-submit (S_LI_002) ─────────────────────────────────────
  // Runs as its OWN effect the moment remainingSec reaches 0 — i.e. AFTER the render that set it to
  // 0 has committed, so a selection tapped in the last second is already in selectedRef and gets
  // LOCKED IN (previously it was read too early and recorded as an empty timeout, so the answer
  // "sometimes" didn't submit). Guarded by expiredRef so it fires exactly once per question; a
  // faculty extension pushes remainingSec back above 0 and re-arms the guard.
  useEffect(() => {
    if (remainingSec == null || remainingSec > 0) {
      if (remainingSec != null && remainingSec > 0) expiredRef.current = false; // re-armed by an extension
      return;
    }
    // Rejoin fix: if a prior-answer restore is still in flight, WAIT — deciding submit/timeout now
    // would race it and record an empty timeout over the answer the student really submitted. The
    // restore's completion re-runs this effect (restorePending is a dep). loadQuestion already set
    // `timedOut` for an already-expired load, so the "Time's up" chip still shows meanwhile.
    if (restorePending) return;
    // While the clock is flagged wrong the question is blocked — don't auto-submit at a bogus 0.
    if (clockError) return;
    if (isReveal || completed || expiredRef.current) return;
    expiredRef.current = true;
    setTimedOut(true); // the student's OWN answering timer genuinely ran out (LI-MOB-003)
    if (submittedRef.current) return; // already locked (manual submit) — nothing to auto-submit
    if (selectedRef.current != null) {
      // A picked option → LOCK it in automatically, and flag it so the runner can say the answer
      // was auto-submitted (not manually) — the clear indication S_LI_002 asks for.
      setAutoSubmitted(true);
      submitRef.current(true);
    } else {
      // Nothing picked → RECORD the empty timeout on the backend but keep the question on screen in
      // its blocked "Time's up" state (no "Answer locked in").
      timeoutRef.current();
    }
  }, [remainingSec, isReveal, completed, restorePending, clockError]);

  // ── Mid-assessment clock guard (device date changed to the PAST after joining) ──────────────
  // Re-verify every second that the offset-corrected device clock still lines up with when the CURRENT
  // question was published. If the student moved their device date back, block answering (the runner
  // shows a "fix your time" overlay) and pause the countdown; it auto-recovers the instant the clock is
  // corrected. Local + cheap — no network per tick. `recheckClock` lets a button force an immediate
  // re-check. Cleared outright once the session completes.
  useEffect(() => {
    if (completed) {
      setClockError(false);
      return undefined;
    }
    // SET-ONLY: this fast local check can only RAISE the block (a same-session past-set clock the
    // offset doesn't hide). CLEARING is done exclusively by the HTTP re-verify (foreground handler /
    // recheckClock) — the offset feeding this heuristic can be masked (esp. on iOS after a relaunch),
    // and a masked offset must never be allowed to silently clear a block the reliable HTTP check set.
    const check = (): void => {
      if (
        !clockErrorRef.current &&
        clockLooksWrong(liveQRef.current, Date.now() + clockOffsetRef.current)
      ) {
        setClockError(true);
      }
    };
    check();
    const t = setInterval(check, 1000);
    return () => clearInterval(t);
  }, [completed]);

  // ── Deferred reveal ─────────────────────────────────────────────────────────
  // The faculty published this question's answer while the student's timer was still running, so
  // the master listener HELD the reveal (revealPendingRef). Fire it the instant the timer reaches
  // 0 — the countdown has just submitted/locked the answer — so the correct answer never appears
  // before the student's own timer ends (e.g. the last question at 0:02).
  useEffect(() => {
    if (revealPendingRef.current != null && remainingSec === 0 && !isReveal && !completed) {
      revealPendingRef.current = null;
      setIsReveal(true);
    }
  }, [remainingSec, isReveal, completed]);

  // ── Between-questions pause countdown ("Next question in Ns"). Driven by the SHARED
  // reveal_ends_at timestamp the faculty writes when a question locks — never computed locally, so
  // faculty and every student tick the same clock (same pattern as the get-ready timer). pauseLeft
  // is 0 when there's no active pause (reveal_ends_at absent / already elapsed); the screens show
  // the countdown only while it's > 0. ──
  const revealEndsAt = tsToMillis(info?.reveal_ends_at ?? null);
  useEffect(() => {
    if (revealEndsAt == null) {
      setPauseLeft(null);
      return undefined;
    }
    // Use the SERVER-synced clock (Date.now() + offset), same as the question timer — reveal_ends_at is
    // a server timestamp, so comparing it to the raw device clock made this countdown wrong by the
    // device↔server skew (visible on iOS as a bad "next question in Ns").
    const compute = (): number =>
      Math.max(0, Math.ceil((revealEndsAt - (Date.now() + clockOffsetRef.current)) / 1000));
    setPauseLeft(compute());
    const t = setInterval(() => {
      const left = compute();
      setPauseLeft(left);
      if (left <= 0) clearInterval(t);
    }, 1000);
    return () => clearInterval(t);
  }, [revealEndsAt]);

  // ── Re-sync + re-verify the clock on foreground (LIT-S-005 + clock guard) ────────────────────
  // JS timers pause while backgrounded, so on return the countdown must be recomputed from the shared
  // session clock (ques_published_time). CRUCIALLY this is also where we re-verify the device clock:
  // iOS changes the system time via Settings, which BACKGROUNDS the app, so the foreground event is
  // exactly when the clock may have changed. We check it over HTTP (checkJoinClock) rather than the
  // local Date heuristic — HTTP measures device↔server skew directly, so it can't be fooled by a stale
  // or re-measured clock offset (the reason the local per-second check missed it on iOS). Wrong clock →
  // block; correct clock → refresh the offset from the fresh reading and clear any block.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active' || completedRef.current) return;
      const q = liveQRef.current;
      if (q && !isRevealRef.current) setRemainingSec(computeRemaining(q));
      void liveApi.checkJoinClock(id, uid).then((clock) => {
        if (completedRef.current) return;
        if (!clock.ok) {
          setClockError(true);
          return;
        }
        // Correct clock → adopt the fresh server offset and clear any block, then resync the timer.
        if (clock.skewMs != null) clockOffsetRef.current = clock.skewMs;
        setClockError(false);
        const cur = liveQRef.current;
        if (cur && !isRevealRef.current) setRemainingSec(computeRemaining(cur));
      });
    });
    return () => sub.remove();
  }, [id, uid, computeRemaining]);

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

  // The "I've fixed the time" button on the block overlay: re-verify over HTTP (the reliable path, not
  // the offset-dependent local heuristic). Correct clock → adopt the fresh offset, clear the block and
  // resync the timer; still wrong → keep it blocked.
  const recheckClock = useCallback(() => {
    void liveApi.checkJoinClock(id, uid).then((clock) => {
      if (completedRef.current) return;
      if (!clock.ok) {
        setClockError(true);
        return;
      }
      if (clock.skewMs != null) clockOffsetRef.current = clock.skewMs;
      setClockError(false);
      const q = liveQRef.current;
      if (q && !isRevealRef.current) setRemainingSec(computeRemaining(q));
    });
  }, [id, uid, computeRemaining]);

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

  // Get-ready lead-in: the faculty publishes ques_published_time ~10s ahead, so remainingSec
  // (= timelimit − (now − ques_published_time)) stays ABOVE timelimit until the question actually
  // starts. That excess is the "starts in X" countdown; once it crosses into ≤ timelimit it's the
  // live answering timer. Late joiners (already ≤ timelimit) skip get-ready.
  const timelimit = question?.timelimit ?? null;
  const inGetReady = remainingSec != null && timelimit != null && remainingSec > timelimit;
  const getReadyLeft =
    inGetReady && remainingSec != null && timelimit != null ? remainingSec - timelimit : null;

  const phase: LivePhase = completed
    ? 'completed'
    : isReveal
      ? 'reveal'
      : currentIndex <= 0
        ? 'waiting'
        : inGetReady
          ? 'getready'
          : remainingSec === 0 && !isSubmitted
            ? 'timeout'
            : 'live';

  // Per-question reveal is on when the faculty toggled auto_result.
  const revealMode = autoResult === 1;
  // "Never Graded" grading method (reveal_correct === 'never'): answers/scores are NEVER shown —
  // distinct from "reveal at end" (auto_result 0 but reveal_correct 'on-end'), so the answered-
  // waiting card must not promise a reveal that never comes.
  const neverGraded = input.revealCorrect.trim().toLowerCase() === 'never';
  // Auto-advancing pace (auto-paced / auto-pilot / …): questions advance automatically (no human
  // faculty click), so the between-questions copy must not say "waiting for your faculty" (LI-MOB-009).
  // Matched loosely via isAutoPaced so any 'auto…' pacing_mode value counts. Advancement is still
  // Firestore-driven — this only swaps the wording.
  const autoPaced = isAutoPaced(input.pacingMode);

  const state: LiveState = {
    phase,
    currentIndex,
    total: bank.length,
    question,
    options,
    remainingSec,
    getReadyLeft,
    pauseLeft,
    autoResult,
    isSubmitted,
    isReveal,
    timedOut,
    autoSubmitted,
    clockError,
    revealMode,
    neverGraded,
    autoPaced,
    selectedId,
    chips,
  };

  return { ...state, select, submit, end, recheckClock, completed };
};
