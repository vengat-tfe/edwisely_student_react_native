// Adaptive (IRT) exam runner — a navigable CURSOR over the served questions. The engine still
// serves ONE question at a time, but (adaptive-only) the frontend now KEEPS every served question
// in a local `history` so the student can go Previous / Next between them and edit an earlier
// answer (objective stays forward-only). `init` (getTest) is a cache-first useQuery so the Intro +
// Exam share it; the answer loop is imperative local state. On a slow/empty next-question the
// frontier falls back to the local bank.
//
// Navigation model (see adaptive-assessment-api-handoff §2 — the submit API is forward-only):
//   • history[i] = { q, selected, submittedSelected } — `selected` is the live (editable) choice;
//     `submittedSelected` is what was last POSTed for that question (drives the "dirty" check).
//   • Previous / cached-forward Next = pure local index moves, NO API call.
//   • Frontier Next = POST adaptiveMcqQuestionSubmission (today's behavior): submit → append the
//     returned question → jump to it.
//   • Editing an EARLIER answer then Next re-POSTs it — the backend updates that answer by
//     question_id and returns a fresh question (confirmed 2026-09-10). We call the API again ONLY
//     when the option changed from the last-submitted value; otherwise Next is a pure local move.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import { isOfflineError } from '@core/api';
import { datadog } from '@core/datadog';

import {
  adaptiveApi,
  type AdaptiveAnswer,
  type AdaptiveInit,
  type AdaptiveQ,
  type AdaptiveSubmitResult,
} from '../services/adaptiveApi';

export const adaptiveKeys = {
  all: ['adaptive'] as const,
  init: (testId: number) => [...adaptiveKeys.all, 'init', testId] as const,
};

// ── Point 4 — re-submit an EDITED earlier question to update it + pull a fresh next question ──
// Confirmed by the backend (2026-09-10): re-POSTing adaptiveMcqQuestionSubmission for an
// already-answered question_id UPDATES that answer and returns a new question. So on Next from an
// earlier question we call the API again ONLY when the option changed from the last-submitted value
// ("update only if the option is changed from earlier; otherwise don't call it on Next"); the new
// question is appended and we jump to it. Set to `false` to fall back to review-only (edits held
// locally, never persisted) if the backend behavior ever regresses.
const ADAPTIVE_RESUBMIT_ENABLED = true;

/** Lightweight init query (getTest) — shared cache key so the Intro fetches the meta and the
 *  Exam reuses it (cache-first, no double fetch). The runner consumes this same query below. */
export const useAdaptiveInit = (testId: number): ReturnType<typeof useQuery<AdaptiveInit, Error>> =>
  useQuery<AdaptiveInit, Error>({
    queryKey: adaptiveKeys.init(testId),
    queryFn: () => adaptiveApi.getTest(testId),
    enabled: testId > 0,
    // getTest is a session open — a hard failure (attempts exceeded / not started / 409) must NOT be
    // retried. The global policy retries 'unknown'/transient errors twice → the Intro was hitting
    // adaptiveGetTest 3× on any error. `retry: false` = one call, error surfaces once (same as the
    // objective details hook). The Intro's `isError` handler shows the message + closes the page.
    retry: false,
    // The screen surfaces the API message itself (alert → close), so skip the GLOBAL error popup —
    // otherwise both fire ("something went wrong" + the screen's alert = two popups for one error).
    meta: { silent: true },
  });

/** Final-submission triggers (map to the API's test_submission_type + reason). */
export const AdaptiveSubmitReason = {
  timeout: { type: 1, reason: 'timeout' },
  back: { type: 2, reason: 'back_navigation' },
  manual: { type: 3, reason: 'user_submit' },
  tabSwitch: { type: 4, reason: 'tabSwitchLimitExceeded' },
  // Faculty ended / force-submitted / removed the student over realtime (type 5 = faculty, like
  // objective). The backend has already finalised the attempt — this is best-effort.
  faculty: { type: 5, reason: 'facultyEnded' },
  removed: { type: 5, reason: 'removedByFaculty' },
} as const;
export type AdaptiveSubmitReasonKey = keyof typeof AdaptiveSubmitReason;

// All six Bloom levels, lowercase. The backend mixes case (`questions[]` sends "Remember",
// `default_questions` sends "understand"), so every lookup goes through bloomIdx.
const BLOOM = ['remember', 'understand', 'apply', 'analyze', 'evaluate', 'create'];
const bloomIdx = (b: string): number => BLOOM.indexOf(b.trim().toLowerCase());
/** Fallback picker (handoff §2): same topic → same bloom, then harder, then easier; exclude seen. */
const pickFallback = (
  bank: Record<string, AdaptiveQ[]>,
  current: AdaptiveQ,
  seen: Set<number>,
): AdaptiveQ | null => {
  const candidates = Object.values(bank)
    .flat()
    .filter((q) => !seen.has(q.id) && q.id !== current.id);
  if (!candidates.length) return null;
  const curBloom = bloomIdx(current.bloomsLevel);
  const bloomRank = (b: string): number => {
    const i = bloomIdx(b);
    if (i < 0) return 99; // unrecognised level → rank last
    if (curBloom < 0) return 0; // current level unknown → any known level is equally good
    if (i === curBloom) return 0;
    return i > curBloom ? i - curBloom : curBloom - i + 0.5; // harder preferred over equally-distant easier
  };
  return [...candidates].sort((a, b) => {
    const topic =
      (a.topicCode === current.topicCode ? 0 : 1) - (b.topicCode === current.topicCode ? 0 : 1);
    if (topic !== 0) return topic;
    return bloomRank(a.bloomsLevel) - bloomRank(b.bloomsLevel);
  })[0]!;
};

/** One served question + the student's live and last-submitted selection. */
export interface AdaptiveEntry {
  q: AdaptiveQ;
  selected: number[]; // live (editable) choice — [] when unanswered
  submittedSelected: number[] | null; // last selection POSTed for this question (null = never)
}

const sameSel = (a: number[], b: number[] | null): boolean =>
  b != null && a.length === b.length && a.every((x, i) => x === b[i]);

const withSubmitted = (h: AdaptiveEntry[], i: number, submitted: number[]): AdaptiveEntry[] => {
  if (i < 0 || i >= h.length) return h;
  const next = h.slice();
  next[i] = { ...next[i]!, submittedSelected: submitted };
  return next;
};

export interface AdaptiveRunner {
  init: ReturnType<typeof useQuery<AdaptiveInit, Error>>;
  current: AdaptiveQ | null;
  /** Selected option ids for the currently displayed question. */
  selected: number[];
  /** 1-based position of the displayed question (0 while loading). */
  position: number;
  /** How many questions have been served so far. */
  total: number;
  atFirst: boolean;
  atFrontier: boolean;
  /** The displayed (already-submitted) answer changed → Next will re-POST it (network). */
  currentDirty: boolean;
  noMore: boolean;
  advancing: boolean;
  submitting: boolean;
  /** Set the selection for the current question (SCQ: replaces). */
  select: (optionId: number) => void;
  /** Go back one question (local, no API). */
  goPrev: () => void;
  /** Jump to an already-served question by 0-based index (local, no API) — "Review answers". */
  goTo: (i: number) => void;
  /** Advance: cached-forward (local) at a middle question, or submit-and-fetch at the frontier. */
  goNext: () => Promise<void>;
  /** Final submission. Even on network error it resolves (test is considered done). */
  finalSubmit: (trigger: AdaptiveSubmitReasonKey) => Promise<AdaptiveSubmitResult>;
  logTabSwitch: () => void;
}

export const useAdaptiveRunner = (testId: number): AdaptiveRunner => {
  const init = useAdaptiveInit(testId);

  const [history, setHistory] = useState<AdaptiveEntry[]>([]);
  const [index, setIndex] = useState(0);
  const [noMore, setNoMore] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const seenRef = useRef<Set<number>>(new Set());
  // When the displayed question was last shown — drives per-question total_timetaken.
  const shownAtRef = useRef(Date.now());
  const doneRef = useRef(false);

  // Seed the history once init resolves. On a FRESH start this is the single first question; on
  // RESUME it's every already-served question in order, each with its saved answer restored (an
  // answered question counts as already submitted). Start the student at the LAST (current) one.
  useEffect(() => {
    if (!init.data || history.length !== 0 || seenRef.current.size !== 0) return;
    const qs = init.data.questions;
    if (qs.length === 0) return;
    const entries: AdaptiveEntry[] = qs.map((q) => ({
      q,
      selected: q.selectedOptionIds,
      submittedSelected: q.selectedOptionIds.length > 0 ? q.selectedOptionIds : null,
    }));
    qs.forEach((q) => seenRef.current.add(q.id));
    setHistory(entries);
    setIndex(entries.length - 1);
    shownAtRef.current = Date.now();
  }, [init.data, history.length]);

  // Reset the per-question timer whenever the displayed question changes.
  useEffect(() => {
    shownAtRef.current = Date.now();
  }, [index]);

  const answerOf = useCallback(
    (entry: AdaptiveEntry): AdaptiveAnswer => ({
      questionId: entry.q.id,
      fieldType: entry.q.fieldType,
      sectionId: entry.q.sectionId,
      sectionMarks: entry.q.marks,
      optionIds: entry.selected,
      startedTimeMs: shownAtRef.current,
      totalTimetaken: Math.max(0, Math.round((Date.now() - shownAtRef.current) / 1000)),
      isAiPicker: entry.q.isAiPicker,
    }),
    [],
  );

  const select = useCallback(
    (optionId: number): void => {
      setHistory((h) => {
        if (index < 0 || index >= h.length) return h;
        const next = h.slice();
        // SCQ single-select: replace. (MCQ/numeric not handled yet — same as before.)
        next[index] = { ...next[index]!, selected: [optionId] };
        return next;
      });
    },
    [index],
  );

  const goPrev = useCallback((): void => {
    if (advancing || submitting) return;
    setIndex((i) => Math.max(0, i - 1));
  }, [advancing, submitting]);

  const goTo = useCallback(
    (i: number): void => {
      if (advancing || submitting) return;
      setIndex(Math.max(0, Math.min(history.length - 1, i)));
    },
    [advancing, submitting, history.length],
  );

  // Submit the current entry's answer, append the returned question at the END, and jump to it.
  // Shared by the frontier Next and (flag ON) the edited-earlier re-submit — both "keep + append".
  const submitAndAppend = useCallback(
    async (entry: AdaptiveEntry, at: number): Promise<void> => {
      setAdvancing(true);
      const submitted = entry.selected;
      const wasFrontier = at === history.length - 1;
      try {
        const res = await adaptiveApi.submitQuestion(testId, answerOf(entry));
        if (res.noMore || !res.next) {
          // No new question came back. Two cases:
          //   • re-submit of an EARLIER question with no theta change (question: null) → the answer
          //     is recorded; just continue to the already-served next question (don't dead-end).
          //   • frontier with nothing new → the engine has no more questions → Submit is the action.
          setHistory((h) => withSubmitted(h, at, submitted));
          if (wasFrontier) setNoMore(true);
          else setIndex(() => Math.min(history.length - 1, at + 1));
        } else {
          const nq = res.next;
          seenRef.current.add(nq.id);
          setHistory((h) => [
            ...withSubmitted(h, at, submitted),
            { q: nq, selected: [], submittedSelected: null },
          ]);
          setIndex((_) => history.length); // appended item sits at the old length
          setNoMore(false); // a fresh frontier exists again (matters for the point-4 re-submit path)
        }
      } catch {
        // 4.5s timeout / error → local fallback bank; exhausted → end.
        const fb = pickFallback(init.data?.bank ?? {}, entry.q, seenRef.current);
        if (fb) {
          seenRef.current.add(fb.id);
          setHistory((h) => [
            ...withSubmitted(h, at, submitted),
            { q: fb, selected: [], submittedSelected: null },
          ]);
          setIndex((_) => history.length);
        } else {
          setHistory((h) => withSubmitted(h, at, submitted));
          setNoMore(true);
        }
      } finally {
        setAdvancing(false);
      }
    },
    [testId, answerOf, history.length, init.data],
  );

  const goNext = useCallback(async (): Promise<void> => {
    if (advancing || submitting) return;
    const entry = history[index];
    if (!entry) return;
    const atFrontier = index === history.length - 1;

    if (!atFrontier) {
      // Re-submit ONLY an already-submitted question whose option changed from earlier (the user's
      // rule). A never-submitted buried question (submittedSelected == null) is not re-POSTed here.
      const dirty =
        entry.submittedSelected != null && !sameSel(entry.selected, entry.submittedSelected);
      if (ADAPTIVE_RESUBMIT_ENABLED && dirty) {
        // Re-submit the edited answer → backend updates it + returns a new question → append + jump.
        await submitAndAppend(entry, index);
        return;
      }
      // Unchanged → pure local move to the next already-served question (no API call).
      setIndex((i) => Math.min(history.length - 1, i + 1));
      return;
    }

    if (noMore) return; // frontier + engine exhausted → Submit is the action, not Next
    await submitAndAppend(entry, index);
  }, [advancing, submitting, history, index, noMore, submitAndAppend]);

  const finalSubmit = useCallback(
    async (trigger: AdaptiveSubmitReasonKey): Promise<AdaptiveSubmitResult> => {
      if (doneRef.current) return { submissionId: '', submittedCount: 0 };
      doneRef.current = true;
      setSubmitting(true);
      const { type, reason } = AdaptiveSubmitReason[trigger];
      // The frontier (last served) question is the one never POSTed via Next — send it with next:0.
      const frontier = history[history.length - 1];
      try {
        if (!frontier) return { submissionId: '', submittedCount: 0 };
        const result = await adaptiveApi.submitTestFinal(testId, answerOf(frontier), type, reason);
        // Datadog custom action — support/debug signal for adaptive exam submission.
        datadog.rum.addAction('assessment.submit_succeeded', { test_id: testId, adaptive: true });
        return result;
      } catch (e) {
        // Per the handoff: even on a network error the test is done — advance to results.
        if (!isOfflineError(e)) {
          datadog.rum.addAction('assessment.submit_failed', {
            test_id: testId,
            adaptive: true,
            reason: String(e),
          });
        }
        return { submissionId: '', submittedCount: 0 };
      } finally {
        setSubmitting(false);
      }
    },
    [history, testId, answerOf],
  );

  const logTabSwitch = useCallback((): void => {
    void adaptiveApi.logTabSwitch(testId).catch(() => {});
  }, [testId]);

  const entry = history[index];
  const currentDirty =
    !!entry && entry.submittedSelected != null && !sameSel(entry.selected, entry.submittedSelected);
  return {
    init,
    current: entry?.q ?? null,
    selected: entry?.selected ?? [],
    position: history.length ? index + 1 : 0,
    total: history.length,
    atFirst: index <= 0,
    atFrontier: index === history.length - 1,
    currentDirty,
    noMore,
    advancing,
    submitting,
    select,
    goPrev,
    goTo,
    goNext,
    finalSubmit,
    logTabSwitch,
  };
};
