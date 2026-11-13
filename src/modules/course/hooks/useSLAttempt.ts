// Self-learning attempt lifecycle for the objective player (handoff §10–§12):
//   start/resume (every open calls startAttempt — the server counts opens), the lease token on
//   every write, takeover (ATTEMPT_IN_PROGRESS_ELSEWHERE → "Continue here" / ATTEMPT_TAKEN_OVER),
//   autosave (600 ms debounce, 4 s retry), per-question time, heartbeat (30 s), the countdown
//   (auto-submit at 0), proctoring (app backgrounded = a tab switch), and submit.
// Adaptive tests add adaptiveNext / adaptiveAnswer with the local-bank fallback on network/5xx.
//
// ⚠️ PLATFORM: both — "tab switch" is the app leaving the foreground (AppState → background /
// inactive), counted once per away episode on iOS and Android. Browser full screen has no mobile
// equivalent and is ignored (handoff open question 5, decided: ignore).
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useNetwork } from '@core/hooks';

import type {
  SLAdaptiveStep,
  SLAttemptPayload,
  SLProctorEvent,
  SLQuestion,
  SLResponse,
} from '../selflearn/types';
import {
  selfLearnApi,
  slErrorCode,
  slErrorMessage,
  slIsTransient,
  slRetryAfter,
  type SLAttemptRef,
} from '../services/selfLearnApi';

const SAVE_DEBOUNCE_MS = 600;
const SAVE_RETRY_MS = 4_000;
const HEARTBEAT_MS = 30_000;
const PROCTOR_FLUSH_MS = 10_000;
const MAX_QUEUED_EVENTS = 500;
/** Longest a submit waits on the player's finalize step (e.g. saving a take being recorded). */
const FINALIZE_CAP_MS = 120_000;
/** Presigned links in the payload last 1 h — re-read the attempt a little before that. */
const LINK_REFRESH_MS = 50 * 60_000;
const clampSec = (s: number): number => Math.max(0, Math.min(3600, Math.round(s)));

export type SLAttemptPhase =
  | 'idle' // deferStart: nothing sent yet — no open counted (the video device check)
  | 'starting'
  | 'elsewhere' // open on another device — offer "Continue here"
  | 'taken' // this device lost the lease
  | 'running'
  | 'submitting'
  | 'submitted'
  | 'empty' // catch-up practice with no questions to give — it already counts as done
  | 'error';

export interface SLAnswerState {
  response: SLResponse | null;
  marked: boolean;
}

export interface SLAdaptiveView {
  question: SLQuestion | null;
  served: number;
  total: number | null;
  done: boolean;
  doneMessage: string | null;
  /** Shown after an answer when the block reveals per answer. */
  feedback: { isCorrect: boolean | null; solution: string | null; correctIds: number[] } | null;
  fromBank: boolean;
  busy: boolean;
}

export interface SLAttemptApi {
  /** The lease for a type-specific write (null once taken over / submitted). */
  getRef: () => SLAttemptRef | null;
  /** Handle a lease / submitted error from a type-specific write. true = handled (stop). */
  guard: (e: unknown) => boolean;
  takeTime: () => number;
  /** Put back seconds taken with takeTime() whose write failed, so the next write carries them. */
  giveBackTime: (secs: number) => void;
  pushEvent: (ev: Omit<SLProctorEvent, 'at'>) => void;
  beginTimer: () => Promise<void>;
  replacePayload: (p: SLAttemptPayload) => void;
  setRemaining: (sec: number | null) => void;
  /** Runs before a manual submit (e.g. save the current code). */
  setBeforeSubmit: (fn: (() => Promise<void>) | null) => void;
  /** Runs before EVERY submit — manual, time-up and proctoring auto-submit — and is awaited (up to
   *  2 min). For work that must not be lost, e.g. stopping and uploading a take being recorded. */
  setFinalize: (fn: (() => Promise<void>) | null) => void;
  setError: (msg: string | null) => void;
  /** Run something that shows a system screen of OUR making (a permission dialog, a file
   *  picker): the app going to the background meanwhile isn't the student leaving. */
  ignoreAway: <R>(fn: () => Promise<R>) => Promise<R>;
  phase: SLAttemptPhase;
  error: string | null;
  /** `cooldown` start error: seconds until "Try again" works; null otherwise. */
  retryIn: number | null;
  payload: SLAttemptPayload | null;
  answers: Record<number, SLAnswerState>;
  remaining: number | null;
  pendingSaves: number;
  proctorAlert: string | null;
  dismissProctorAlert: () => void;
  continueHere: () => void;
  retryStart: () => void;
  /** deferStart only: open the attempt now (this is what counts as an open). */
  begin: () => void;
  /** true while the device has no connection. */
  offline: boolean;
  setResponse: (qid: number, response: SLResponse | null, debounceMs?: number) => void;
  toggleMark: (qid: number) => void;
  showQuestion: (qid: number) => void;
  submit: (opts?: { proctor?: 'tab_limit' }) => Promise<boolean>;
  // adaptive
  adaptive: SLAdaptiveView;
  adaptiveAnswer: (response: SLResponse) => Promise<void>;
  adaptiveContinue: () => void;
  adaptiveEnd: (pending: SLResponse | null) => Promise<boolean>;
}

const EMPTY_ADAPTIVE: SLAdaptiveView = {
  question: null,
  served: 0,
  total: null,
  done: false,
  doneMessage: null,
  feedback: null,
  fromBank: false,
  busy: false,
};

const hasAnswer = (r: SLResponse | null | undefined): boolean =>
  !!r && ((r.option_ids?.length ?? 0) > 0 || (r.value ?? '').trim() !== '');

export const useSLAttempt = (
  blockId: number,
  onSubmitted: (attemptId: number) => void,
  opts?: { deferStart?: boolean },
): SLAttemptApi => {
  const [phase, setPhase] = useState<SLAttemptPhase>(opts?.deferStart ? 'idle' : 'starting');
  const offline = !useNetwork().isConnected;
  const [error, setError] = useState<string | null>(null);
  const [retryIn, setRetryIn] = useState<number | null>(null);
  const [payload, setPayload] = useState<SLAttemptPayload | null>(null);
  const [answers, setAnswers] = useState<Record<number, SLAnswerState>>({});
  const [remaining, setRemaining] = useState<number | null>(null);
  const [pendingSaves, setPendingSaves] = useState(0);
  const [proctorAlert, setProctorAlert] = useState<string | null>(null);
  const [adaptive, setAdaptive] = useState<SLAdaptiveView>(EMPTY_ADAPTIVE);

  const refRef = useRef<SLAttemptRef | null>(null);
  const deadRef = useRef(false); // lease lost / submitted → stop every write
  const onSubmittedRef = useRef(onSubmitted);
  onSubmittedRef.current = onSubmitted;
  const payloadRef = useRef<SLAttemptPayload | null>(null);

  // ── per-question time ──
  const curQRef = useRef<number | null>(null);
  const shownAtRef = useRef<number>(Date.now());
  // Time with no question open (curiosity reading and asking, case-study chat, the video's
  // questions between takes) banked while the app is away, sent with the next write that carries
  // time — exactly like the web, which always sends the open time with submit (ISS_025/033/062).
  const bankRef = useRef(0);
  const takeElapsed = (): number => {
    const s = (Date.now() - shownAtRef.current) / 1000 + bankRef.current;
    shownAtRef.current = Date.now();
    bankRef.current = 0;
    return clampSec(s);
  };

  // ── save queue: qid → latest unsent body ──
  const queueRef = useRef<
    Map<number, { response?: SLResponse; marked_for_review?: boolean; time_spent_sec: number }>
  >(new Map());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflightRef = useRef<Promise<void> | null>(null);

  const finish = useCallback((attemptId: number) => {
    deadRef.current = true;
    setPhase('submitted');
    onSubmittedRef.current(attemptId);
  }, []);

  /** Shared handling of a lease / state error on any write. true = handled (stop). */
  const handleWriteError = useCallback(
    (e: unknown): boolean => {
      const code = slErrorCode(e);
      if (code === 'ATTEMPT_TAKEN_OVER') {
        deadRef.current = true;
        setPhase('taken');
        return true;
      }
      if (code === 'submitted') {
        const id = refRef.current?.attempt_id;
        if (id) finish(id);
        return true;
      }
      return code === 'not_found';
    },
    [finish],
  );

  const flushSaves = useCallback(async (): Promise<void> => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    const ref = refRef.current;
    if (!ref || deadRef.current || queueRef.current.size === 0) return;
    const batch = [...queueRef.current.entries()];
    queueRef.current.clear();
    setPendingSaves(batch.length);
    const run = (async () => {
      const failed: typeof batch = [];
      for (const [qid, body] of batch) {
        if (deadRef.current) return;
        try {
          await selfLearnApi.saveAnswer(ref, { pl_question_id: qid, ...body });
        } catch (e) {
          if (handleWriteError(e)) return;
          failed.push([qid, body]);
        }
      }
      // Re-queue failures (a newer edit of the same question wins), retry in 4 s.
      failed.forEach(([qid, body]) => {
        const newer = queueRef.current.get(qid);
        queueRef.current.set(
          qid,
          newer
            ? { ...body, ...newer, time_spent_sec: body.time_spent_sec + newer.time_spent_sec }
            : body,
        );
      });
      setPendingSaves(queueRef.current.size);
      if (queueRef.current.size && !deadRef.current) {
        timerRef.current = setTimeout(() => void flushSaves(), SAVE_RETRY_MS);
      }
    })();
    inflightRef.current = run;
    await run;
    inflightRef.current = null;
  }, [handleWriteError]);

  const enqueue = useCallback(
    (
      qid: number,
      patch: { response?: SLResponse; marked_for_review?: boolean; time_spent_sec?: number },
      debounceMs = SAVE_DEBOUNCE_MS,
    ) => {
      const prev = queueRef.current.get(qid);
      queueRef.current.set(qid, {
        ...prev,
        ...patch,
        time_spent_sec: (prev?.time_spent_sec ?? 0) + (patch.time_spent_sec ?? 0),
      });
      setPendingSaves(queueRef.current.size);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => void flushSaves(), debounceMs);
    },
    [flushSaves],
  );

  // ── proctor events ──
  const eventsRef = useRef<SLProctorEvent[]>([]);
  const switchesRef = useRef(0);
  const flushEvents = useCallback(async (): Promise<void> => {
    const ref = refRef.current;
    if (!ref || deadRef.current || eventsRef.current.length === 0) return;
    const batch = eventsRef.current.splice(0, 50);
    try {
      await selfLearnApi.proctorEvents(ref, batch);
    } catch (e) {
      if (slIsTransient(e)) {
        // network / 5xx: keep (bounded) for the next flush
        eventsRef.current = [...batch, ...eventsRef.current].slice(-MAX_QUEUED_EVENTS);
        return;
      }
      // 409 (taken over / submitted) or a malformed 4xx batch: drop the queue.
      eventsRef.current = [];
      handleWriteError(e);
    }
  }, [handleWriteError]);

  // ── start / resume ──
  const applyPayload = useCallback(
    (p: SLAttemptPayload) => {
      payloadRef.current = p;
      setPayload(p);
      if (p.attempt.status === 'submitted' || !p.attempt.lease_token) {
        finish(p.attempt.id);
        return false;
      }
      refRef.current = { attempt_id: p.attempt.id, lease_token: p.attempt.lease_token };
      deadRef.current = false;
      const a: Record<number, SLAnswerState> = {};
      p.answers.forEach((x) => {
        a[x.pl_question_id] = { response: x.response, marked: x.marked_for_review };
      });
      setAnswers(a);
      setRemaining(p.attempt.timer_pending ? null : p.attempt.remaining_sec);
      switchesRef.current = p.proctor_counts?.tab_switch ?? 0;
      setPhase('running');
      return true;
    },
    [finish],
  );

  const loadAdaptiveStep = useCallback((step: SLAdaptiveStep, fromBank = false) => {
    shownAtRef.current = Date.now();
    curQRef.current = step.question?.id ?? null;
    setAdaptive((s) => ({
      ...s,
      question: step.done ? null : (step.question ?? null),
      served: step.served,
      total: step.total,
      done: step.done,
      doneMessage: step.done ? (step.message ?? 'No more questions available') : null,
      feedback: null,
      fromBank,
      busy: false,
    }));
  }, []);

  const start = useCallback(
    async (force: boolean) => {
      setPhase('starting');
      setError(null);
      setRetryIn(null);
      try {
        const p = await selfLearnApi.startAttempt(blockId, force);
        if (!applyPayload(p)) return;
        if (
          p.block.block_type === 'objective' &&
          p.block.delivery_mode === 'adaptive' &&
          refRef.current
        ) {
          setAdaptive({ ...EMPTY_ADAPTIVE, busy: true });
          try {
            loadAdaptiveStep(await selfLearnApi.adaptiveNext(refRef.current));
          } catch (e) {
            if (handleWriteError(e)) return;
            serveFromBankRef.current();
          }
        }
      } catch (e) {
        const code = slErrorCode(e);
        if (code === 'ATTEMPT_IN_PROGRESS_ELSEWHERE') {
          setPhase('elsewhere');
          return;
        }
        if (code === 'no_questions') {
          setError(
            'There are no new practice questions for these topics, so this step already counts as done.',
          );
          setPhase('empty');
          return;
        }
        if (code === 'cooldown') setRetryIn(slRetryAfter(e));
        setError(slErrorMessage(e, 'Couldn’t open this activity. Please try again.'));
        setPhase('error');
      }
    },
    [blockId, applyPayload, loadAdaptiveStep, handleWriteError],
  );

  useEffect(() => {
    if (opts?.deferStart) return;
    void start(false);
    // Opening counts as an open on the server — start once per mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blockId]);

  // Back online: drop a connection error by itself and send what's queued (ISS_040).
  const wasOfflineRef = useRef(offline);
  useEffect(() => {
    const was = wasOfflineRef.current;
    wasOfflineRef.current = offline;
    if (!was || offline) return;
    setError((e) => (e && /connection|internet|offline/i.test(e) ? null : e));
    void flushSaves();
    void flushEvents();
  }, [offline, flushSaves, flushEvents]);

  // ── heartbeat (lease check + deadline resync) ──
  useEffect(() => {
    if (phase !== 'running') return undefined;
    const id = setInterval(() => {
      const ref = refRef.current;
      if (!ref || deadRef.current) return;
      selfLearnApi
        .heartbeat(ref)
        .then((r) => {
          if (r.status === 'submitted') finish(ref.attempt_id);
          else if (r.remaining_sec != null) setRemaining(r.remaining_sec);
        })
        .catch((e) => void handleWriteError(e));
    }, HEARTBEAT_MS);
    return () => clearInterval(id);
  }, [phase, finish, handleWriteError]);

  // ── cooldown: count down to when "Try again" works ──
  useEffect(() => {
    if (retryIn == null || retryIn <= 0) return undefined;
    const id = setTimeout(() => setRetryIn((r) => (r == null ? r : r - 1)), 1000);
    return () => clearTimeout(id);
  }, [retryIn]);

  // ── fresh presigned links (question images, saved files) before they expire ──
  // Only the questions and saved answers' files are swapped in; everything else keeps its
  // identity so players don't re-initialise.
  useEffect(() => {
    if (phase !== 'running') return undefined;
    const id = setInterval(() => {
      const ref = refRef.current;
      if (!ref || deadRef.current) return;
      selfLearnApi
        .getAttempt(ref)
        .then((fresh) => {
          if (deadRef.current) return;
          if (fresh.attempt.status === 'submitted') return finish(ref.attempt_id);
          const cur = payloadRef.current;
          if (!cur) return;
          const filesOf = new Map(fresh.answers.map((a) => [a.pl_question_id, a.files]));
          const next: SLAttemptPayload = {
            ...cur,
            questions: fresh.questions,
            answers: cur.answers.map((a) => ({
              ...a,
              files: filesOf.get(a.pl_question_id) ?? a.files,
            })),
          };
          payloadRef.current = next;
          setPayload(next);
        })
        .catch(() => undefined);
    }, LINK_REFRESH_MS);
    return () => clearInterval(id);
  }, [phase, finish]);

  // ── proctor flush ──
  useEffect(() => {
    if (phase !== 'running') return undefined;
    const id = setInterval(() => void flushEvents(), PROCTOR_FLUSH_MS);
    return () => clearInterval(id);
  }, [phase, flushEvents]);

  // ── submit ──
  const submittingRef = useRef(false);
  const beforeSubmitRef = useRef<(() => Promise<void>) | null>(null);
  const finalizeRef = useRef<(() => Promise<void>) | null>(null);
  const submit = useCallback(
    async (opts?: { proctor?: 'tab_limit' }): Promise<boolean> => {
      const ref = refRef.current;
      if (!ref || submittingRef.current || deadRef.current) return false;
      submittingRef.current = true;
      setPhase('submitting');
      try {
        // Send the open question's time, flush pending saves and (≤ 4 s) proctor events.
        if (finalizeRef.current) {
          await Promise.race([
            finalizeRef.current().catch(() => undefined),
            new Promise((r) => setTimeout(r, FINALIZE_CAP_MS)),
          ]);
          if (deadRef.current) return true;
        }
        if (beforeSubmitRef.current && !opts?.proctor) await beforeSubmitRef.current();
        const qid = curQRef.current;
        const secs = takeElapsed();
        if (payloadRef.current?.block.delivery_mode !== 'adaptive') {
          await flushSaves();
          if (inflightRef.current) await inflightRef.current;
          if (queueRef.current.size) {
            setPhase('running');
            setError('Some answers haven’t saved yet. Check your connection and try again.');
            submittingRef.current = false;
            return false;
          }
        }
        if (opts?.proctor) {
          eventsRef.current.push({ type: 'auto_submit', at: new Date().toISOString() });
        }
        await Promise.race([flushEvents(), new Promise((r) => setTimeout(r, 4_000))]);
        await selfLearnApi.submitAttempt(ref, {
          ...(opts?.proctor ? { submit_type: 'proctor', reason: opts.proctor } : {}),
          // Always the time since the last report (web): with the open question if there is one,
          // else it's the attempt's own time (curiosity, case study).
          ...(secs > 0 ? { time_spent_sec: secs } : {}),
          ...(qid ? { pl_question_id: qid } : {}),
        });
        finish(ref.attempt_id);
        return true;
      } catch (e) {
        if (handleWriteError(e)) return true;
        setError(slErrorMessage(e, 'Couldn’t submit. Check your connection and try again.'));
        setPhase('running');
        return false;
      } finally {
        submittingRef.current = false;
      }
    },
    [flushSaves, flushEvents, finish, handleWriteError],
  );
  const submitRef = useRef(submit);
  submitRef.current = submit;

  // ── countdown: tick locally, submit at 0 ──
  const autoTriedRef = useRef(false);
  useEffect(() => {
    if (phase !== 'running' || remaining == null) return undefined;
    if (remaining <= 0) {
      // A failed submit returns to 'running' — retry every few seconds, not in a tight loop.
      const wait = autoTriedRef.current ? 5000 : 0;
      autoTriedRef.current = true;
      const retry = setTimeout(() => void submitRef.current(), wait);
      return () => clearTimeout(retry);
    }
    const id = setTimeout(() => setRemaining((r) => (r == null ? r : r - 1)), 1000);
    return () => clearTimeout(id);
  }, [phase, remaining]);

  // ── app background: flush time once, count a "tab switch" episode ──
  // ⚠️ PLATFORM: Android puts the app in the background for a runtime-permission dialog or a
  // picker, iOS only makes it `inactive` for an alert — ignoreAway() covers both, plus a short
  // grace after it ends because the `active` event can arrive after the request resolves.
  const ignoreAwayRef = useRef(0);
  const ignoreAway = useCallback(async <R>(fn: () => Promise<R>): Promise<R> => {
    ignoreAwayRef.current += 1;
    try {
      return await fn();
    } finally {
      setTimeout(() => {
        ignoreAwayRef.current -= 1;
      }, 1500);
    }
  }, []);
  useEffect(() => {
    if (phase !== 'running') return undefined;
    let away = false;
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') {
        if (away) shownAtRef.current = Date.now(); // pause the clock while away
        away = false;
        // Back in the app: check the lease now, not at the next 30 s heartbeat — "Continue here"
        // on the web must stop this device at once (ISS_051).
        const ref = refRef.current;
        if (ref && !deadRef.current)
          selfLearnApi
            .heartbeat(ref)
            .then((r) => {
              if (r.status === 'submitted') finish(ref.attempt_id);
              else if (r.remaining_sec != null) setRemaining(r.remaining_sec);
            })
            .catch((e) => void handleWriteError(e));
        return;
      }
      if (away || ignoreAwayRef.current > 0) return;
      away = true;
      const qid = curQRef.current;
      const secs = takeElapsed();
      if (qid && payloadRef.current?.block.delivery_mode !== 'adaptive')
        enqueue(qid, { time_spent_sec: secs });
      // No question open: keep it for the next ask / chat turn / submit instead.
      else bankRef.current += secs;
      void flushSaves();
      const pr = payloadRef.current?.proctoring;
      if (!pr?.enabled || !pr.tab_switch_limit) return;
      switchesRef.current += 1;
      const n = switchesRef.current;
      eventsRef.current.push({
        type: 'tab_switch',
        at: new Date().toISOString(),
        count: n,
        ...(qid ? { pl_question_id: qid } : {}),
      });
      void flushEvents();
      if (n >= pr.tab_switch_limit) {
        if (pr.auto_submit) {
          setProctorAlert(
            `You left the app ${n} times. Your answers are saved and the activity is being submitted.`,
          );
          void submitRef.current({ proctor: 'tab_limit' }).then((ok) => {
            if (!ok)
              setProctorAlert(
                'Couldn’t submit automatically. Check your connection and submit the activity.',
              );
          });
        } else {
          setProctorAlert(
            `You left the app ${n} times. This has been recorded and is visible to your instructor.`,
          );
        }
      } else {
        setProctorAlert(
          `Leaving the app during this test is recorded (${n} of ${pr.tab_switch_limit}).${pr.auto_submit ? ' Reaching the limit submits it automatically.' : ''}`,
        );
      }
    });
    return () => sub.remove();
  }, [phase, enqueue, flushSaves, flushEvents, finish, handleWriteError]);

  // Unmount: send the open question's time and anything pending (best effort).
  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      const qid = curQRef.current;
      if (qid && !deadRef.current && payloadRef.current?.block.delivery_mode !== 'adaptive') {
        const prev = queueRef.current.get(qid);
        queueRef.current.set(qid, {
          ...prev,
          time_spent_sec: (prev?.time_spent_sec ?? 0) + takeElapsed(),
        });
      } else if (!qid && !deadRef.current && refRef.current) {
        const secs = takeElapsed();
        if (secs > 0)
          void selfLearnApi
            .saveAnswer(refRef.current, { time_spent_sec: secs })
            .catch(() => undefined);
      }
      void flushSaves();
      void flushEvents();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // ── fixed-mode answer API ──
  const setResponse = useCallback(
    (qid: number, response: SLResponse | null, debounceMs?: number) => {
      if (deadRef.current) return;
      setAnswers((a) => ({ ...a, [qid]: { marked: a[qid]?.marked ?? false, response } }));
      enqueue(qid, { response: response ?? {} }, debounceMs);
    },
    [enqueue],
  );
  const toggleMark = useCallback(
    (qid: number) => {
      if (deadRef.current) return;
      const marked = !(answers[qid]?.marked ?? false);
      enqueue(qid, { marked_for_review: marked });
      setAnswers((a) => ({ ...a, [qid]: { response: a[qid]?.response ?? null, marked } }));
    },
    [enqueue, answers],
  );
  /** The player calls this whenever a question is shown — leaving one sends its time. */
  const showQuestion = useCallback(
    (qid: number) => {
      const prev = curQRef.current;
      if (prev === qid) return;
      if (prev != null) {
        const secs = takeElapsed();
        if (secs > 0) enqueue(prev, { time_spent_sec: secs });
      }
      // The first question keeps the time since the attempt opened (the clock isn't reset).
      curQRef.current = qid;
    },
    [enqueue],
  );

  // ── adaptive ──
  const bankUsedRef = useRef<Set<number>>(new Set());
  const lastTopicRef = useRef<number | null>(null);
  const queuedAnswerRef = useRef<{
    pl_question_id: number;
    response: SLResponse;
    time_spent_sec: number;
    from_default?: boolean;
  } | null>(null);
  const nextStepRef = useRef<SLAdaptiveStep | null>(null);

  const serveFromBank = useCallback(() => {
    const bank = payloadRef.current?.default_questions ?? [];
    const pickFrom = (topicId: number | null): SLQuestion | undefined =>
      bank
        .filter((t) => topicId == null || t.topic_id === topicId)
        .flatMap((t) => t.questions)
        .find((q) => !bankUsedRef.current.has(q.id));
    const q = pickFrom(lastTopicRef.current) ?? pickFrom(null);
    if (!q) {
      setAdaptive((s) => ({
        ...s,
        question: null,
        done: true,
        doneMessage: 'No more questions available',
        busy: false,
      }));
      return;
    }
    bankUsedRef.current.add(q.id);
    setAdaptive((s) => ({
      ...s,
      question: q,
      served: s.served + 1,
      feedback: null,
      fromBank: true,
      busy: false,
    }));
    curQRef.current = q.id;
    shownAtRef.current = Date.now();
  }, []);
  const serveFromBankRef = useRef(serveFromBank);
  serveFromBankRef.current = serveFromBank;

  /** Re-send an answer that failed earlier (never serving a new question). */
  const drainQueuedAnswer = useCallback(async (): Promise<void> => {
    const ref = refRef.current;
    const q = queuedAnswerRef.current;
    if (!ref || !q) return;
    try {
      await selfLearnApi.adaptiveAnswer(ref, { ...q, serve_next: false });
      queuedAnswerRef.current = null;
    } catch (e) {
      const code = slErrorCode(e);
      if (code === 'not_pending' || code === 'done') queuedAnswerRef.current = null;
      else if (!slIsTransient(e)) {
        queuedAnswerRef.current = null;
        handleWriteError(e);
      }
    }
  }, [handleWriteError]);

  const adaptiveAnswer = useCallback(
    async (response: SLResponse) => {
      const ref = refRef.current;
      const q = adaptive.question;
      if (!ref || !q || deadRef.current) return;
      setAdaptive((s) => ({ ...s, busy: true }));
      const secs = takeElapsed();
      const fromDefault = adaptive.fromBank;
      lastTopicRef.current = q.topics?.[0]?.id ?? lastTopicRef.current;
      await drainQueuedAnswer();
      const body = {
        pl_question_id: q.id,
        response,
        time_spent_sec: secs,
        ...(fromDefault ? { from_default: true } : {}),
      };
      try {
        const r = await selfLearnApi.adaptiveAnswer(ref, body);
        const next = r.next ?? null;
        if (r.is_correct != null || r.answer_key || r.solution) {
          nextStepRef.current = next;
          setAdaptive((s) => ({
            ...s,
            busy: false,
            feedback: {
              isCorrect: r.is_correct ?? null,
              solution: r.solution?.text ?? null,
              correctIds: r.answer_key?.option_ids ?? [],
            },
          }));
          return;
        }
        if (next) loadAdaptiveStep(next);
        else loadAdaptiveStep(await selfLearnApi.adaptiveNext(ref));
      } catch (e) {
        if (slIsTransient(e)) {
          queuedAnswerRef.current = body;
          serveFromBank();
          return;
        }
        const code = slErrorCode(e);
        if (code === 'not_pending' || fromDefault) {
          // resync with the server
          try {
            loadAdaptiveStep(await selfLearnApi.adaptiveNext(ref));
          } catch (e2) {
            if (!handleWriteError(e2)) serveFromBank();
          }
          return;
        }
        if (handleWriteError(e)) return;
        setError(slErrorMessage(e));
        setAdaptive((s) => ({ ...s, busy: false }));
      }
    },
    [
      adaptive.question,
      adaptive.fromBank,
      drainQueuedAnswer,
      loadAdaptiveStep,
      serveFromBank,
      handleWriteError,
    ],
  );

  const adaptiveContinue = useCallback(() => {
    const next = nextStepRef.current;
    nextStepRef.current = null;
    const ref = refRef.current;
    if (next) loadAdaptiveStep(next);
    else if (ref) {
      setAdaptive((s) => ({ ...s, busy: true, feedback: null }));
      selfLearnApi
        .adaptiveNext(ref)
        .then((st) => loadAdaptiveStep(st))
        .catch((e) => {
          if (!handleWriteError(e)) serveFromBank();
        });
    }
  }, [loadAdaptiveStep, serveFromBank, handleWriteError]);

  /** End early. A selected-but-unsent answer goes first with serve_next:false, so the server
   *  doesn't serve (and then count as skipped) another question. */
  const adaptiveEnd = useCallback(
    async (pending: SLResponse | null): Promise<boolean> => {
      const ref = refRef.current;
      const q = adaptive.question;
      if (!ref) return false;
      await drainQueuedAnswer();
      if (pending && hasAnswer(pending) && q && !adaptive.feedback) {
        try {
          await selfLearnApi.adaptiveAnswer(ref, {
            pl_question_id: q.id,
            response: pending,
            time_spent_sec: takeElapsed(),
            serve_next: false,
            ...(adaptive.fromBank ? { from_default: true } : {}),
          });
        } catch (e) {
          if (handleWriteError(e)) return true;
        }
      }
      curQRef.current = null;
      return submit();
    },
    [
      adaptive.question,
      adaptive.feedback,
      adaptive.fromBank,
      drainQueuedAnswer,
      submit,
      handleWriteError,
    ],
  );

  // ── generic seams for the other players (coding, curiosity, written, case study, video) ──
  const getRef = useCallback(
    (): SLAttemptRef | null => (deadRef.current ? null : refRef.current),
    [],
  );
  /** Seconds since the last report on the attempt clock — send them with a type's own write. */
  const takeTime = useCallback((): number => takeElapsed(), []);
  // A failed ask / chat turn would otherwise drop its time from the attempt (ISS_025, ISS_079).
  const giveBackTime = useCallback((secs: number) => {
    if (secs > 0) bankRef.current += secs;
  }, []);
  const pushEvent = useCallback((ev: Omit<SLProctorEvent, 'at'>) => {
    eventsRef.current.push({ ...ev, at: new Date().toISOString() });
    if (eventsRef.current.length > MAX_QUEUED_EVENTS) eventsRef.current.shift();
  }, []);
  /** Video: start the held timer once the device check passes (handoff §10.3). */
  const beginTimer = useCallback(async (): Promise<void> => {
    const ref = refRef.current;
    if (!ref || deadRef.current) return;
    try {
      const r = await selfLearnApi.heartbeat(ref, true);
      if (r.remaining_sec != null) setRemaining(r.remaining_sec);
    } catch (e) {
      handleWriteError(e);
    }
  }, [handleWriteError]);
  /** Replace the payload after a type-specific call returns a fresh one (case-study select). */
  const replacePayload = useCallback(
    (p: SLAttemptPayload) => {
      applyPayload(p);
    },
    [applyPayload],
  );
  const begin = useCallback(() => {
    shownAtRef.current = Date.now();
    void start(false);
  }, [start]);

  return {
    getRef,
    guard: handleWriteError,
    takeTime,
    giveBackTime,
    pushEvent,
    beginTimer,
    replacePayload,
    setRemaining,
    setBeforeSubmit: (fn: (() => Promise<void>) | null) => {
      beforeSubmitRef.current = fn;
    },
    ignoreAway,
    setFinalize: (fn: (() => Promise<void>) | null) => {
      finalizeRef.current = fn;
    },
    setError,
    phase,
    error,
    retryIn,
    payload,
    answers,
    remaining,
    pendingSaves,
    proctorAlert,
    dismissProctorAlert: () => setProctorAlert(null),
    continueHere: () => void start(true),
    retryStart: () => void start(false),
    begin,
    offline,
    setResponse,
    toggleMark,
    showQuestion,
    submit,
    adaptive,
    adaptiveAnswer,
    adaptiveContinue,
    adaptiveEnd,
  };
};
