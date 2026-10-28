// Orchestration for one joined Live Survey session — a port of Live Interactive Teaching's stable
// useLiveAssessment engine onto the survey's own Firestore tree (`live_surveys/{survey_id}_{code}`)
// and REST contract (`/live_survey/*`). Screens only render; every real-time rule lives here:
//  · the question bank is read once (sorted by `order`); metadata/info `current_question` (1-based)
//    indexes into it and drives lobby → live → done
//  · timer = timelimit − (serverNow − ques_published_time), serverNow = device + measured offset;
//    a future publish time is the get-ready lead-in; a per-question listener picks up extensions /
//    pause / resume; the countdown re-syncs on foreground
//  · submit = Firestore answer doc + submitAnswer REST (fire-and-forget); timer expiry locks a
//    picked draft or records a skip; the faculty moving on / ending locks a picked draft
//  · a prior answer is restored on (re)entry, and the expiry waits for that restore
//  · clock guards (mid-session + foreground re-verify), reconnect re-sync, mid-session catch-up
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useNetwork } from '@core/hooks';
import { isOnline, logger, showOfflineAlert } from '@core/utils';

import { decodeDoc, encodeDoc, encodeRest, hasAnswer, tally, toQuestion } from '../answers';
import {
  clockLooksWrong,
  liveSurveyApi,
  remainingSecFor,
  timelimitOf,
  tsToMillis,
} from '../services/liveSurveyApi';
import type {
  RevealResults,
  SurveyAnswerDoc,
  SurveyMetaDoc,
  SurveyQuestionDoc,
} from '../services/liveSurveyTypes';
import type { SurveyAnswer, SurveyQuestion, SurveyTally } from '../types';

export interface JoinedSurvey {
  surveyId: number;
  code: string;
  sid: string;
  name: string;
  faculty: string;
  anonymous: boolean;
  reveal: RevealResults;
  studentName: string;
  rollNumber: string;
}

/**
 * getready = the publish time is still ahead (lead-in) · open = answering · timeout = this
 * student's own timer hit 0 with nothing locked.
 */
export type SurveyClock = 'getready' | 'open' | 'timeout';

// Sub-second so the displayed second flips within ~¼s of the real boundary.
const TICK_MS = 250;

export const useLiveSurvey = (session: JoinedSurvey | null, uid: number) => {
  const sid = session?.sid ?? null;
  const surveyId = session?.surveyId ?? 0;

  const [bank, setBank] = useState<SurveyQuestionDoc[]>([]);
  const [meta, setMeta] = useState<SurveyMetaDoc | null>(null);
  const [liveQ, setLiveQ] = useState<SurveyQuestionDoc | null>(null); // enriched by its listener
  const [remainingSec, setRemainingSec] = useState<number | null>(null);
  const [draft, setDraft] = useState<SurveyAnswer>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  // This question's OWN answering timer reached 0 (vs closed early by the faculty / untimed).
  const [timedOut, setTimedOut] = useState(false);
  // The student joined AFTER this question had already closed — they were never shown it, so
  // it's "missed", not "time's up · no answer" (ISS_007). Cleared if an extension reopens it.
  const [missed, setMissed] = useState(false);
  const missedRef = useRef(false);
  missedRef.current = missed;
  // The answer was locked in by the timer, not a manual Submit.
  const [autoSubmitted, setAutoSubmitted] = useState(false);
  // A prior-answer restore is in flight — the expiry effect waits so it can't record an empty
  // skip over an answer the student really submitted before a rejoin.
  const [restorePending, setRestorePending] = useState(false);
  // Device date moved to the PAST mid-session → answering blocked until it's corrected.
  const [clockError, setClockError] = useState(false);
  const [pauseLeft, setPauseLeft] = useState<number | null>(null);
  const [completed, setCompleted] = useState(false);
  const [joined, setJoined] = useState(0);
  const [answers, setAnswers] = useState<{ qid: number; docs: SurveyAnswerDoc[] } | null>(null);

  const bankRef = useRef<SurveyQuestionDoc[]>([]);
  bankRef.current = bank;
  const liveQRef = useRef<SurveyQuestionDoc | null>(null);
  liveQRef.current = liveQ;
  const metaRef = useRef<SurveyMetaDoc | null>(null);
  metaRef.current = meta;
  const submittedRef = useRef(false);
  submittedRef.current = isSubmitted;
  const draftRef = useRef<SurveyAnswer>(null);
  draftRef.current = draft;
  const completedRef = useRef(false);
  completedRef.current = completed;
  const clockErrorRef = useRef(false);
  clockErrorRef.current = clockError;
  const startRef = useRef<number>(Date.now()); // time_spent anchor (device time the question loaded)
  const seenSentRef = useRef(false);
  const qUnsubRef = useRef<(() => void) | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const expiredRef = useRef(false); // the expiry auto-submit fires once per question
  const endedRef = useRef(false);
  // Device→server clock offset (ms); all remaining-time math runs on Date.now() + offset.
  const clockOffsetRef = useRef(0);
  // The session default applies to questions without their own timelimit.
  const defaultSecRef = useRef(0);
  defaultSecRef.current = meta?.pacing?.defaultSeconds ?? 0;

  const computeRemaining = useCallback(
    (q: SurveyQuestionDoc | null): number | null =>
      remainingSecFor(q, defaultSecRef.current, Date.now() + clockOffsetRef.current),
    [],
  );

  // ── Question bank (read once, sorted by `order`) ───────────────────────────
  useEffect(() => {
    if (!sid) return undefined;
    let alive = true;
    void liveSurveyApi
      .readQuestions(sid)
      .catch(() => [] as SurveyQuestionDoc[])
      .then((qs) => {
        if (alive) setBank(qs);
      });
    return () => {
      alive = false;
    };
  }, [sid]);

  // ── Join doc, then the server clock offset; lobby "N joined" ───────────────
  useEffect(() => {
    if (!sid || !session) return undefined;
    let alive = true;
    // Join doc first, then the clock ping (which merges into that same doc).
    void liveSurveyApi
      .writeJoin(sid, uid, { name: session.studentName, roll_number: session.rollNumber })
      .catch((e) => logger.warn('[live-survey] join write failed', e))
      .finally(() => {
        void liveSurveyApi.measureServerOffset(sid, uid).then((offset) => {
          if (!alive || offset === 0) return;
          clockOffsetRef.current = offset;
          const q = liveQRef.current;
          if (q && !completedRef.current) setRemainingSec(computeRemaining(q));
        });
      });
    const offJoined = liveSurveyApi.listenJoined(sid, setJoined);
    return () => {
      alive = false;
      offJoined();
    };
    // `session` is identified by sid; its other fields don't change for one session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sid, uid, computeRemaining]);

  // ── Load a question into the live slot (reset per-question state + listen + restore) ──
  const loadQuestion = useCallback(
    (q: SurveyQuestionDoc) => {
      setDraft(null);
      draftRef.current = null;
      setIsSubmitted(false);
      submittedRef.current = false;
      setAutoSubmitted(false);
      startRef.current = Date.now();
      setLiveQ(q);
      liveQRef.current = q;
      expiredRef.current = false;
      setRestorePending(q.id != null);
      const r0 = computeRemaining(q);
      setRemainingSec(r0);
      // Loaded already expired (joined after its time was up) → the timer IS why it's closed, and
      // this student missed it (never saw it open).
      const closedOnArrival = r0 != null && r0 <= 0;
      setTimedOut(closedOnArrival);
      setMissed(closedOnArrival);
      missedRef.current = closedOnArrival;
      qUnsubRef.current?.();
      qUnsubRef.current = null;
      if (!sid || q.id == null) {
        setRestorePending(false);
        return;
      }
      const qid = q.id;
      // Live timelimit extensions / pause / resume / a fresh publish time.
      qUnsubRef.current = liveSurveyApi.listenQuestion(sid, qid, (fresh) => {
        if (!fresh) return;
        const merged = { ...(liveQRef.current ?? {}), ...fresh };
        liveQRef.current = merged;
        setLiveQ(merged);
        const rf = computeRemaining(merged);
        setRemainingSec(rf);
        // An extension can put seconds back on the clock → no longer timed out (nor missed: the
        // student can answer it now).
        setTimedOut(rf != null && rf <= 0);
        if (rf == null || rf > 0) setMissed(false);
      });
      // Restore a prior REAL answer (rejoin) so it's never served blank or answered twice. A skip
      // record (nothing picked) doesn't count as answered.
      const model = toQuestion(q);
      void liveSurveyApi
        .readAnswer(sid, qid, uid)
        .then((doc) => {
          if (!doc || !model || liveQRef.current?.id !== qid) return;
          const prior = decodeDoc(model, doc);
          if (!hasAnswer(prior)) return;
          setIsSubmitted(true);
          submittedRef.current = true;
          setDraft(prior);
          draftRef.current = prior;
        })
        .catch(() => undefined)
        .finally(() => {
          if (liveQRef.current?.id === qid) setRestorePending(false);
        });
    },
    [sid, uid, computeRemaining],
  );

  // ── Submit (manual or auto — one write path) ───────────────────────────────
  // Locks the current question. Only a REAL pick is persisted — an empty lock writes nothing, so
  // it can never overwrite an answer written on an earlier visit.
  const doSubmit = useCallback(
    (_auto: boolean): void => {
      const doc = liveQRef.current;
      const q = doc ? toQuestion(doc) : null;
      if (!session || !sid || !q || submittedRef.current) return;
      const a = draftRef.current;
      const timeSpent = Math.max(0, Math.floor((Date.now() - startRef.current) / 1000));
      setIsSubmitted(true);
      submittedRef.current = true;
      if (!hasAnswer(a)) return;
      void liveSurveyApi
        .writeAnswer(sid, q.id, uid, { ...encodeDoc(q, a), time_spent: timeSpent })
        .catch((e) => logger.warn('[live-survey] answer write failed', e));
      // Durable MySQL copy (fire-and-forget).
      for (const body of encodeRest(session.surveyId, q, a, timeSpent)) {
        liveSurveyApi.submitAnswer(body);
      }
    },
    [session, sid, uid],
  );
  const submitRef = useRef(doSubmit);
  submitRef.current = doSubmit;

  // ── Timeout with NOTHING picked ────────────────────────────────────────────
  // Records the skip (Firestore only — nothing goes to MySQL for a skip) but does NOT lock, so the
  // question stays on screen in its blocked "time's up" state until the faculty moves on.
  const doTimeout = useCallback((): void => {
    const doc = liveQRef.current;
    if (!sid || !doc || doc.id == null || submittedRef.current) return;
    const timeSpent = Math.max(0, Math.floor((Date.now() - startRef.current) / 1000));
    void liveSurveyApi
      .writeAnswer(sid, doc.id, uid, { option_id: null, answer_text: null, time_spent: timeSpent })
      .catch(() => undefined);
  }, [sid, uid]);
  const timeoutRef = useRef(doTimeout);
  timeoutRef.current = doTimeout;

  // ── Process ONE metadata snapshot → advance / completion. Shared by the live listener and the
  //    reconnect re-read so both drive identical logic. ──
  const processMeta = useCallback(
    (data: SurveyMetaDoc | null): void => {
      if (!data) return;
      setMeta(data);
      metaRef.current = data;
      defaultSecRef.current = data.pacing?.defaultSeconds ?? 0;

      if (data.status === 'completed') {
        // Lock a picked-but-unsubmitted answer on the current question before ending.
        if (liveQRef.current && !submittedRef.current && hasAnswer(draftRef.current)) {
          submitRef.current(true);
        }
        setCompleted(true);
        return;
      }

      const idx = data.current_question ?? 0;
      const bankNow = bankRef.current;
      const curQ = idx > 0 && idx <= bankNow.length ? bankNow[idx - 1]! : null;
      // ADVANCE: a new question → lock the previous one's pick first, then load it.
      if (curQ && liveQRef.current?.id !== curQ.id) {
        if (liveQRef.current && !submittedRef.current) submitRef.current(true);
        loadQuestion(curQ);
        if (!seenSentRef.current && surveyId) {
          seenSentRef.current = true;
          liveSurveyApi.updateSeenStatus(surveyId);
        }
      }
    },
    [loadQuestion, surveyId],
  );
  const processMetaRef = useRef(processMeta);
  processMetaRef.current = processMeta;

  // ── Master listener: metadata/info drives everything ───────────────────────
  useEffect(() => {
    if (!sid) return undefined;
    return liveSurveyApi.listenMeta(sid, (data) => processMetaRef.current(data));
  }, [sid]);

  // ── Re-sync on network reconnect ───────────────────────────────────────────
  // Offline, the metadata stream goes idle; a one-shot read on reconnect wakes it AND returns the
  // faculty's current question, so the student catches up immediately.
  const { isConnected } = useNetwork();
  const wasConnectedRef = useRef(isConnected);
  useEffect(() => {
    const was = wasConnectedRef.current;
    wasConnectedRef.current = isConnected;
    if (!sid || !isConnected || was || completed) return;
    void liveSurveyApi
      .readMeta(sid)
      .then((data) => processMetaRef.current(data))
      .catch(() => undefined);
  }, [isConnected, sid, completed]);

  // ── Catch-up (mid-session entry race) ──────────────────────────────────────
  // The first metadata snapshot can beat the bank read, so it couldn't place the current
  // question. Replay the latest metadata once when the bank arrives.
  const caughtUpRef = useRef(false);
  useEffect(() => {
    if (caughtUpRef.current || bank.length === 0) return;
    caughtUpRef.current = true;
    const data = metaRef.current;
    if (data) processMetaRef.current(data);
  }, [bank]);

  // ── Client-side countdown ──────────────────────────────────────────────────
  // Keeps running after submit (the question stays timed until it ends or the faculty moves on).
  // Each tick RE-DERIVES the time from the shared clock (not a local −1), so the get-ready → live
  // hand-off and the second boundaries line up with the publish time and never drift. Stops while
  // paused / on completion / on a clock error; an extension re-arms it via `remainingSec === 0`.
  const paused = liveQ?.is_paused === true;
  useEffect(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (remainingSec == null || remainingSec <= 0 || completed || clockError || paused) {
      return undefined;
    }
    timerRef.current = setInterval(() => {
      const q = liveQRef.current;
      if (q) setRemainingSec(computeRemaining(q));
    }, TICK_MS);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveQ?.id, completed, clockError, paused, remainingSec === 0]);

  // ── Timer-expiry auto-submit ───────────────────────────────────────────────
  // Its own effect (after the 0 render commits) so a pick made in the final second is locked in.
  useEffect(() => {
    if (remainingSec == null || remainingSec > 0) {
      if (remainingSec != null && remainingSec > 0) expiredRef.current = false; // extension re-arms
      return;
    }
    if (restorePending || clockError || completed || expiredRef.current) return;
    expiredRef.current = true;
    setTimedOut(true);
    if (submittedRef.current) return;
    if (hasAnswer(draftRef.current)) {
      setAutoSubmitted(true);
      submitRef.current(true);
    } else if (!missedRef.current) {
      // Record the skip — but only for a question this student was actually present for. A
      // question that had closed before they joined gets no record at all (they missed it).
      timeoutRef.current();
    }
  }, [remainingSec, completed, restorePending, clockError]);

  // ── Mid-session clock guard (set-only; clearing is the HTTP re-verify's job) ──
  useEffect(() => {
    if (completed) {
      setClockError(false);
      return undefined;
    }
    const check = (): void => {
      if (
        !clockErrorRef.current &&
        clockLooksWrong(
          liveQRef.current,
          defaultSecRef.current,
          Date.now() + clockOffsetRef.current,
        )
      ) {
        setClockError(true);
      }
    };
    check();
    const t = setInterval(check, 1000);
    return () => clearInterval(t);
  }, [completed]);

  // ── Between-questions pause countdown — off the SHARED metadata `reveal_ends_at` ──
  const revealEndsAt = tsToMillis(meta?.reveal_ends_at ?? null);
  useEffect(() => {
    if (revealEndsAt == null) {
      setPauseLeft(null);
      return undefined;
    }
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

  // ── Foreground: re-sync the countdown + re-verify the device clock over HTTP ──
  const applyClockCheck = useCallback(
    (clock: { ok: boolean; skewMs: number | null }): void => {
      if (completedRef.current) return;
      if (!clock.ok) {
        setClockError(true);
        return;
      }
      if (clock.skewMs != null) clockOffsetRef.current = clock.skewMs;
      setClockError(false);
      const q = liveQRef.current;
      if (q) setRemainingSec(computeRemaining(q));
    },
    [computeRemaining],
  );
  useEffect(() => {
    if (!sid) return undefined;
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active' || completedRef.current) return;
      const q = liveQRef.current;
      if (q) setRemainingSec(computeRemaining(q));
      void liveSurveyApi.checkJoinClock(sid, uid).then(applyClockCheck);
      // Re-measure the offset too, not just re-read the clock. A sleeping device is
      // exactly where it drifts, and the offset was otherwise taken once at join and
      // never revisited for the rest of the session.
      void liveSurveyApi.measureServerOffset(sid, uid).then((offset) => {
        if (offset === 0 || completedRef.current) return;
        clockOffsetRef.current = offset;
        const current = liveQRef.current;
        if (current) setRemainingSec(computeRemaining(current));
      });
    });
    return () => sub.remove();
  }, [sid, uid, computeRemaining, applyClockCheck]);

  /** "I've fixed the time" — re-verify over HTTP; correct → clear the block and resync. */
  const recheckClock = useCallback(() => {
    if (!sid) return;
    void liveSurveyApi.checkJoinClock(sid, uid).then(applyClockCheck);
  }, [sid, uid, applyClockCheck]);

  // ── End: the faculty completed the session ─────────────────────────────────
  useEffect(() => {
    if (!completed || !session || !sid || endedRef.current) return;
    endedRef.current = true;
    liveSurveyApi.endStudentSurvey(session.surveyId);
    void liveSurveyApi.setStudentStatus(sid, uid, 'completed').catch(() => undefined);
  }, [completed, session, sid, uid]);

  // Tear down the per-question listener + countdown on unmount.
  useEffect(
    () => () => {
      qUnsubRef.current?.();
      if (timerRef.current) clearInterval(timerRef.current);
    },
    [],
  );

  // ── Class tally for the current question (everyone else's answer docs) ────
  const qid = liveQ?.id ?? null;
  useEffect(() => {
    if (!sid || qid == null) return undefined;
    setAnswers(null);
    return liveSurveyApi.listenAnswers(sid, qid, (docs) => setAnswers({ qid, docs }));
  }, [sid, qid]);

  const defaultSeconds = meta?.pacing?.defaultSeconds ?? 0;
  const current: SurveyQuestion | null = useMemo(() => {
    const q = liveQ ? toQuestion(liveQ) : null;
    if (!q || !liveQ) return q;
    return { ...q, timelimit: timelimitOf(liveQ, defaultSeconds) ?? 0 };
  }, [liveQ, defaultSeconds]);

  const docs = answers && answers.qid === qid ? answers.docs : null;
  const classTally: SurveyTally | null = useMemo(
    () =>
      current && docs
        ? tally(
            current,
            // Everyone but this student. Matched on side as well as id: a faculty
            // answerer can carry the same number as a student.
            docs.filter((d) => !(d.side !== 'faculty' && d.id === String(uid))),
          )
        : null,
    [current, docs, uid],
  );

  // ── Derived state ──────────────────────────────────────────────────────────
  const currentIndex = meta?.current_question ?? 0;
  const total = bank.length;
  const limit = liveQ ? timelimitOf(liveQ, defaultSeconds) : null;
  // Get-ready lead-in: remaining exceeds the timelimit until the question actually starts.
  const inGetReady = remainingSec != null && limit != null && remainingSec > limit;
  const getReadyLeft = inGetReady ? remainingSec - limit : null;
  const clock: SurveyClock = inGetReady
    ? 'getready'
    : remainingSec === 0 && !isSubmitted
      ? 'timeout'
      : 'open';
  const phase: 'lobby' | 'live' | 'done' = completed
    ? 'done'
    : currentIndex > 0 && liveQ
      ? 'live'
      : 'lobby';

  const select = useCallback((v: SurveyAnswer): void => {
    if (submittedRef.current) return;
    setDraft(v);
  }, []);

  const submit = useCallback((): void => {
    if (submittedRef.current || !hasAnswer(draftRef.current)) return;
    // Refuse up front rather than queueing an answer while offline.
    if (!isOnline()) {
      showOfflineAlert();
      return;
    }
    submitRef.current(false);
  }, []);

  return {
    phase,
    /** What the faculty said the survey is for, seeded into the room with its name. */
    description: meta?.description?.trim() || null,
    /** raw bank size — every question the faculty authored */
    total,
    /** 1-based current_question (0 / -1 = not started) */
    currentIndex,
    current,
    joined,
    clock,
    /** seconds shown on the clock (null = untimed): a 60s question reads 0:59 → 0:00; keeps
     *  ticking after submit. The question closes when the underlying remaining hits 0. */
    timeLeft: remainingSec == null ? null : Math.max(0, remainingSec - 1),
    /** the question's full timelimit has elapsed (the clock shows "Time's up", not 0:00) */
    timeUp: remainingSec === 0,
    getReadyLeft,
    pauseLeft,
    timedOut,
    /** joined after this question had already closed (never shown it open) */
    missed: missed && !isSubmitted,
    autoSubmitted,
    clockError,
    recheckClock,
    locked: isSubmitted,
    mine: isSubmitted ? draft : null,
    draft,
    setDraft: select,
    submit,
    tally: classTally,
    anonymous: meta?.anonymous ?? session?.anonymous ?? false,
    reveal: meta?.reveal_results ?? session?.reveal ?? 'on-submit',
  };
};
