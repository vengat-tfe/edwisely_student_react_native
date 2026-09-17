// Orchestration for one joined Live Survey session. The screen only renders — every
// real-time rule lives here:
//  · metadata/info drives lobby → live → done (`current_question`, `status`)
//  · the question's clock is DERIVED from the server-stamped `ques_published_time`
//    (never counted locally), including the future-stamped "get ready" pre-roll
//    and a paused question
//  · submit = Firestore answer doc (awaited) + submitAnswer (fire-and-forget)
//  · timer expiry auto-submits the draft, or writes a skipped record
//  · a fresh publish time on an answered question = re-open: drop the stale answer
//  · the student's own answer docs are the lock state, so a restart resumes as-is
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { isOnline, logger, showAlert, showOfflineAlert } from '@core/utils';

import { decodeDoc, encodeDoc, encodeRest, hasAnswer, tally, toQuestion } from '../answers';
import { liveSurveyApi, tsToMillis } from '../services/liveSurveyApi';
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
 * pending = not opened yet · preroll = publish time still in the future ·
 * open = answering · expired = time is up.
 */
export type SurveyClock = 'pending' | 'preroll' | 'open' | 'expired';

const TICK_MS = 250;

export const useLiveSurvey = (session: JoinedSurvey | null, uid: number) => {
  const sid = session?.sid ?? null;

  const [meta, setMeta] = useState<SurveyMetaDoc | null>(null);
  const [questionDocs, setQuestionDocs] = useState<SurveyQuestionDoc[]>([]);
  const [joined, setJoined] = useState(0);
  const [answers, setAnswers] = useState<{ qid: number; docs: SurveyAnswerDoc[] } | null>(null);
  const [draft, setDraft] = useState<SurveyAnswer>(null);
  const [submitting, setSubmitting] = useState(false);
  const [clock, setClock] = useState<{ state: SurveyClock; left: number }>({
    state: 'pending',
    left: 0,
  });

  const offsetRef = useRef(0);
  const serverNow = (): number => Date.now() + offsetRef.current;

  // ── listeners ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!sid || !session) return;
    setMeta(null);
    setQuestionDocs([]);
    // Join doc first, then the clock ping (which merges into that same doc).
    void liveSurveyApi
      .writeJoin(sid, uid, { name: session.studentName, roll_number: session.rollNumber })
      .catch((e) => logger.warn('[live-survey] join write failed', e))
      .finally(() => {
        void liveSurveyApi.measureServerOffset(sid, uid).then((ms) => {
          offsetRef.current = ms;
        });
      });
    const offMeta = liveSurveyApi.listenMeta(sid, setMeta);
    const offQs = liveSurveyApi.listenQuestions(sid, setQuestionDocs);
    const offJoined = liveSurveyApi.listenJoined(sid, setJoined);
    return () => {
      offMeta();
      offQs();
      offJoined();
    };
    // `session` is identified by sid; its other fields don't change for one session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sid, uid]);

  const defaultSeconds = meta?.pacing?.defaultSeconds ?? 0;
  const questions = useMemo(
    () =>
      questionDocs
        .map(toQuestion)
        .filter((q): q is SurveyQuestion => q != null)
        .map((q) => (q.timelimit > 0 ? q : { ...q, timelimit: defaultSeconds }))
        .sort((a, b) => a.order - b.order),
    [questionDocs, defaultSeconds],
  );

  const completed = meta?.status === 'completed';
  const currentNo = meta?.current_question ?? -1;
  const current = currentNo >= 1 ? (questions.find((q) => q.order === currentNo) ?? null) : null;
  const qIdx = current ? questions.indexOf(current) : -1;
  const phase: 'lobby' | 'live' | 'done' = completed ? 'done' : current ? 'live' : 'lobby';
  const qid = current?.id ?? null;
  const publishedAt = current?.publishedAt ?? null;
  // One "opening" of a question — a re-open gets a new publish time, so a new key.
  const openKey = qid != null && publishedAt != null ? `${qid}:${publishedAt}` : null;

  // Every answer doc for the current question (own lock state + class tally).
  useEffect(() => {
    if (!sid || qid == null) return;
    setAnswers(null);
    return liveSurveyApi.listenAnswers(sid, qid, (docs) => setAnswers({ qid, docs }));
  }, [sid, qid]);

  // ── clock ──────────────────────────────────────────────────────────────────
  const openSeenRef = useRef<Map<string, number>>(new Map()); // openKey → first seen open (ms)
  useEffect(() => {
    const compute = (): void => {
      let next: { state: SurveyClock; left: number };
      if (!current || current.publishedAt == null) {
        next = { state: 'pending', left: current?.timelimit ?? 0 };
      } else {
        const now = current.isPaused && current.pausedAt != null ? current.pausedAt : serverNow();
        if (now < current.publishedAt) {
          next = { state: 'preroll', left: current.timelimit };
        } else {
          const left = Math.max(
            0,
            current.timelimit - Math.floor((now - current.publishedAt) / 1000),
          );
          // No limit at all (question and session both 0) never expires.
          next = { state: left > 0 || current.timelimit <= 0 ? 'open' : 'expired', left };
        }
      }
      if (next.state === 'open' && openKey && !openSeenRef.current.has(openKey)) {
        openSeenRef.current.set(openKey, serverNow());
      }
      setClock((p) => (p.state === next.state && p.left === next.left ? p : next));
    };
    compute();
    const t = setInterval(compute, TICK_MS);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, openKey]);

  // ── own answer / lock state ────────────────────────────────────────────────
  const docs = answers && answers.qid === qid ? answers.docs : null;
  const ownDoc = docs?.find((d) => d.id === String(uid)) ?? null;
  // An answer stamped before the current publish time belongs to an earlier opening.
  const ownAnsweredAt = tsToMillis(ownDoc?.answered_at);
  const ownStale =
    ownDoc != null && publishedAt != null && ownAnsweredAt != null && ownAnsweredAt < publishedAt;
  const locked = ownDoc != null && !ownStale;
  const mine: SurveyAnswer = current && ownDoc && !ownStale ? decodeDoc(current, ownDoc) : null;

  const deletedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!sid || qid == null || !ownStale || !openKey || deletedRef.current.has(openKey)) return;
    deletedRef.current.add(openKey);
    logger.debug('[live-survey] re-open → dropping stale answer', { qid });
    void liveSurveyApi.deleteAnswer(sid, qid, uid).catch(() => undefined);
  }, [sid, qid, uid, ownStale, openKey]);

  // A new opening of a question starts from a clean draft.
  useEffect(() => {
    setDraft(null);
  }, [openKey]);

  // Resume after a restart: show the saved answer as the draft too.
  useEffect(() => {
    if (locked && mine != null) setDraft(mine);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked, openKey]);

  const classTally: SurveyTally | null = useMemo(
    () =>
      current && docs
        ? tally(
            current,
            docs.filter((d) => d.id !== String(uid)),
          )
        : null,
    [current, docs, uid],
  );

  // ── submit ─────────────────────────────────────────────────────────────────
  const write = useCallback(
    async (a: SurveyAnswer, auto: boolean): Promise<boolean> => {
      if (!session || !sid || !current || !openKey) return false;
      const seen = openSeenRef.current.get(openKey) ?? current.publishedAt ?? serverNow();
      const timeSpent = Math.max(0, Math.floor((serverNow() - seen) / 1000));
      const answered = hasAnswer(a);
      try {
        await liveSurveyApi.writeAnswer(sid, current.id, uid, {
          ...(answered ? encodeDoc(current, a) : { option_id: null, answer_text: null }),
          time_spent: timeSpent,
        });
      } catch (e) {
        logger.warn('[live-survey] answer write failed', e);
        if (!auto) showAlert("Couldn't submit your answer. Please try again.");
        return false;
      }
      // A skipped record is Firestore-only — nothing to store in MySQL.
      if (answered) {
        for (const body of encodeRest(session.surveyId, current, a, timeSpent)) {
          liveSurveyApi.submitAnswer(body);
        }
      }
      return true;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session, sid, current, openKey, uid],
  );

  const submit = useCallback(async (): Promise<void> => {
    if (submitting || locked || clock.state !== 'open' || !hasAnswer(draft)) return;
    // Refuse up front rather than writing optimistically while offline.
    if (!isOnline()) {
      showOfflineAlert();
      return;
    }
    setSubmitting(true);
    await write(draft, false);
    setSubmitting(false);
  }, [submitting, locked, clock.state, draft, write]);

  // Timer expiry: lock in the draft, or record the skip. Only for an opening this
  // device actually saw live, and only once the answer docs are known.
  const autoRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (clock.state !== 'expired' || !openKey || docs == null || locked || submitting) return;
    if (!openSeenRef.current.has(openKey) || autoRef.current.has(openKey)) return;
    autoRef.current.add(openKey);
    void write(hasAnswer(draft) ? draft : null, true);
  }, [clock.state, openKey, docs, locked, submitting, draft, write]);

  // ── end ────────────────────────────────────────────────────────────────────
  const endedRef = useRef(false);
  useEffect(() => {
    if (!completed || !session || endedRef.current) return;
    endedRef.current = true;
    liveSurveyApi.endStudentSurvey(session.surveyId);
  }, [completed, session]);

  return {
    phase,
    questions,
    current,
    qIdx,
    joined,
    clock: clock.state,
    timeLeft: clock.left,
    locked,
    mine,
    draft,
    setDraft,
    submit,
    submitting,
    tally: classTally,
    anonymous: meta?.anonymous ?? session?.anonymous ?? false,
    reveal: meta?.reveal_results ?? session?.reveal ?? 'on-submit',
  };
};
