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
//   • Frontier Next = POST adaptiveMcqQuestionSubmission (action_type 1, next 1): submit → append
//     the returned question → jump to it.
//   • Editing an EARLIER answer then Next = save it in place (action_type 3, next 0 — records the
//     re-answer, NO new question), then a pure local move to the next served question (handoff
//     Flow 6 / §6). An unchanged earlier answer is a pure local move with no API call.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import { isOfflineError } from '@core/api';
import { datadog } from '@core/datadog';

import {
  adaptiveApi,
  type AdaptiveActionType,
  type AdaptiveAnswer,
  type AdaptiveInit,
  type AdaptiveQ,
  type AdaptiveSubmitResult,
} from '../services/adaptiveApi';

export const adaptiveKeys = {
  all: ['adaptive'] as const,
  init: (testId: number) => [...adaptiveKeys.all, 'init', testId] as const,
};

// ── Editing an earlier answer (handoff Flow 6 / §6) ──
// Re-answering an already-served question and pressing Next must UPDATE that answer WITHOUT
// generating a new question: POST adaptiveMcqQuestionSubmission with action_type 3, next 0 (same
// as a Previous / jump save), then advance locally to the next already-served question. (It used
// to re-POST with action_type 1 / next 1 — which made the backend append an extra question, the
// QA-reported bug. The "re-POST returns a fresh question" backend claim from 2026-09-10 is wrong.)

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
  // Left the test mid-way (screen unmounted without a submit) — handoff Flow 13.
  interruption: { type: 2, reason: 'interruption' },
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
  selected: number[]; // live (editable) choice — [] when unanswered. For a numeric (field_type 3)
  // question this holds the PARSED value(s) of `numeric` (so every submit / dirty path is unchanged).
  numeric: string; // live numeric-answer TEXT for a field_type 3 question; '' for option questions
  submittedSelected: number[] | null; // last selection POSTed for this question (null = never)
}

/** Never sent, or changed after it was sent → the backend doesn't have this answer yet. */
const isUnsent = (e: AdaptiveEntry): boolean =>
  e.submittedSelected == null || !sameSel(e.selected, e.submittedSelected);

/** A numeric (field_type 3) answer string → the number array sent in `question_option_id` (the only
 *  answer channel the adaptive submit API documents — handoff §2.2/§5d). The doc (§6) splits on
 *  commas for multiple answers; blanks and partial input (e.g. "-", "3.", "") drop out. */
const numericToIds = (text: string): number[] =>
  text
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n));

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
  /** Live numeric-answer text for a field_type 3 question ('' for option questions). */
  numericText: string;
  /** 1-based position of the displayed question (0 while loading). */
  position: number;
  /** How many questions have been served so far. */
  total: number;
  atFirst: boolean;
  atFrontier: boolean;
  /** The displayed (already-submitted) answer changed → Next will re-POST it (network). */
  currentDirty: boolean;
  noMore: boolean;
  /** The local fallback bank still holds an unseen question — so a frontier Next that fails
   *  (timeout / API error / offline) can serve one instead of being blocked by the online guard. */
  hasFallback: boolean;
  advancing: boolean;
  submitting: boolean;
  /** Toggle an option on the current question. SCQ: pick / tap-again-to-clear; MSQ: add / remove. */
  select: (optionId: number) => void;
  /** Set the numeric answer for a field_type 3 question (sanitised + parsed into the submission). */
  setNumeric: (text: string) => void;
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
  // Per-question time tracking. Each question keeps its OWN running total across every visit
  // (Next / Previous / jump / review), so an answer carries its real time whenever it is sent —
  // on Next, on a save, or later in the final submission's batch. `shownAtRef` = when the question
  // on screen (`timedQidRef`) was shown this visit; leaving it adds that visit into `timeRef`.
  // On RESUME, time from the earlier session isn't known (getTest doesn't return it) → starts at 0.
  const shownAtRef = useRef(Date.now());
  const timedQidRef = useRef<number | null>(null);
  const timeRef = useRef(new Map<number, { firstShownMs: number; spentMs: number }>());
  const doneRef = useRef(false);

  // Seed the history once init resolves. On a FRESH start this is the single first question; on
  // RESUME it's every already-served question in order, each with its saved answer restored (an
  // answered question counts as already submitted). Start the student at the LAST (current) one.
  useEffect(() => {
    if (!init.data || history.length !== 0 || seenRef.current.size !== 0) return;
    const qs = init.data.questions;
    if (qs.length === 0) return;
    // Every question BEFORE the last was already sent — answered OR skipped — so it counts as
    // submitted with its saved selection ([] for a skip). Otherwise answering a previously skipped
    // question after a resume would never be re-POSTed. The last one is the unsent frontier
    // (unless it already carries an answer).
    // numeric: '' always — the adaptive getTest echoes a saved answer only via option
    // `selected_option` flags, which a field_type 3 question has none of, so a resumed numeric
    // answer can't be restored into the input (known backend gap; a fresh attempt is unaffected).
    const entries: AdaptiveEntry[] = qs.map((q, i) => ({
      q,
      selected: q.selectedOptionIds,
      numeric: '',
      submittedSelected:
        i < qs.length - 1 || q.selectedOptionIds.length > 0 ? q.selectedOptionIds : null,
    }));
    qs.forEach((q) => seenRef.current.add(q.id));
    setHistory(entries);
    setIndex(entries.length - 1);
  }, [init.data, history.length]);

  // The question on screen changed → bank the visit that just ended into the question we're
  // leaving, then start timing the new one (its first-ever show is remembered for `started_time`).
  const shownQid = history[index]?.q.id ?? null;
  useEffect(() => {
    const now = Date.now();
    const prev = timedQidRef.current;
    if (prev != null && prev !== shownQid) {
      const t = timeRef.current.get(prev);
      if (t) t.spentMs += Math.max(0, now - shownAtRef.current);
    }
    if (shownQid != null && prev !== shownQid) {
      if (!timeRef.current.has(shownQid))
        timeRef.current.set(shownQid, { firstShownMs: now, spentMs: 0 });
      timedQidRef.current = shownQid;
      shownAtRef.current = now;
    }
  }, [shownQid]);

  /** Total time on a question so far: banked visits + the live visit if it's the one on screen. */
  const timeOf = (qid: number): { startedTimeMs: number; secs: number } => {
    const now = Date.now();
    const t = timeRef.current.get(qid);
    const live = timedQidRef.current === qid ? Math.max(0, now - shownAtRef.current) : 0;
    return {
      startedTimeMs: t?.firstShownMs ?? now,
      secs: Math.round(((t?.spentMs ?? 0) + live) / 1000),
    };
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps -- timeOf reads refs only
  const answerOf = useCallback(
    (entry: AdaptiveEntry, actionType: AdaptiveActionType = 1): AdaptiveAnswer => {
      const { startedTimeMs, secs } = timeOf(entry.q.id);
      return {
        actionType,
        questionId: entry.q.id,
        fieldType: entry.q.fieldType,
        sectionId: entry.q.sectionId,
        sectionMarks: entry.q.marks,
        optionIds: entry.selected,
        startedTimeMs,
        totalTimetaken: secs,
        isAiPicker: entry.q.isAiPicker,
      };
    },
    [],
  );

  const select = useCallback(
    (optionId: number): void => {
      setHistory((h) => {
        if (index < 0 || index >= h.length) return h;
        const cur = h[index]!;
        const has = cur.selected.includes(optionId);
        // field_type 2 (MSQ) → toggle membership (kept sorted so the dirty check is order-free).
        // field_type 1 (SCQ) → pick, or tap the picked one again to clear it (handoff §6).
        // (field_type 3 numeric has no options — not handled yet.)
        const selected =
          cur.q.fieldType === 2
            ? (has ? cur.selected.filter((x) => x !== optionId) : [...cur.selected, optionId]).sort(
                (a, b) => a - b,
              )
            : has
              ? []
              : [optionId];
        const next = h.slice();
        next[index] = { ...cur, selected };
        return next;
      });
    },
    [index],
  );

  // Set the numeric answer for a field_type 3 question. Keeps the raw TEXT for the input and the
  // PARSED value(s) in `selected` so submit / dirty / final all flow through the existing option
  // paths unchanged. Doc §6: only digits, an optional sign, a decimal point, and a comma (multiple
  // answers) are allowed; the TextInput also caps length. A no-op on an option question.
  const setNumeric = useCallback(
    (text: string): void => {
      const clean = text.replace(/[^0-9.,-]/g, '');
      setHistory((h) => {
        if (index < 0 || index >= h.length) return h;
        const cur = h[index]!;
        if (cur.q.fieldType !== 3) return h;
        const next = h.slice();
        next[index] = { ...cur, numeric: clean, selected: numericToIds(clean) };
        return next;
      });
    },
    [index],
  );

  // Leaving an already-submitted question whose answer was CHANGED, without Next (Previous / a
  // jump) → save it in place: action_type 3, next 0 — recorded, no new question (handoff Flows 6 +
  // 18). Fire-and-forget; marked submitted only on success, so a failed save stays dirty and the
  // next Next / final submit still carries it. The unsent frontier is left for Next / final.
  const saveIfDirty = useCallback(
    (at: number): void => {
      const entry = history[at];
      if (
        !entry ||
        entry.submittedSelected == null ||
        sameSel(entry.selected, entry.submittedSelected)
      )
        return;
      const sent = entry.selected;
      const answer = answerOf(entry, 3);
      void adaptiveApi
        .saveAnswer(testId, answer)
        .then(() =>
          setHistory((h) => (h[at]?.q.id === entry.q.id ? withSubmitted(h, at, sent) : h)),
        )
        // Failed → stays dirty, so the final submission carries it.
        .catch(() => {});
    },
    [history, testId, answerOf],
  );

  const goPrev = useCallback((): void => {
    if (advancing || submitting || index <= 0) return;
    saveIfDirty(index);
    setIndex(index - 1);
  }, [advancing, submitting, index, saveIfDirty]);

  const goTo = useCallback(
    (i: number): void => {
      if (advancing || submitting) return;
      const target = Math.max(0, Math.min(history.length - 1, i));
      if (target === index) return;
      saveIfDirty(index);
      setIndex(target);
    },
    [advancing, submitting, history.length, index, saveIfDirty],
  );

  // Submit the current entry's answer, append the returned question at the END, and jump to it.
  // Used by the frontier Next (and the fallback bank on timeout). Buried re-answers no longer come
  // here — they save in place via saveIfDirty (action_type 3), never appending a question.
  const submitAndAppend = useCallback(
    async (entry: AdaptiveEntry, at: number): Promise<void> => {
      setAdvancing(true);
      const submitted = entry.selected;
      const answer = answerOf(entry);
      const wasFrontier = at === history.length - 1;
      // Earlier answers the backend doesn't have yet (a Next that timed out into the fallback bank,
      // a failed background save) ride along in THIS request as action_type 3 (save, next 0) — so
      // theta catches up now and they don't sit only on the device until the final submission.
      const earlierIdx = history.flatMap((e, i) => (i !== at && isUnsent(e) ? [i] : []));
      const earlierSent = earlierIdx.map((i) => ({
        i,
        id: history[i]!.q.id,
        sel: history[i]!.selected,
      }));
      const markSent = (h: AdaptiveEntry[]): AdaptiveEntry[] =>
        earlierSent.reduce(
          (acc, x) => (acc[x.i]?.q.id === x.id ? withSubmitted(acc, x.i, x.sel) : acc),
          h,
        );
      try {
        const res = await adaptiveApi.submitQuestion(
          testId,
          answer,
          earlierIdx.map((i) => answerOf(history[i]!, 3)),
        );
        if (res.noMore || !res.next) {
          // No new question came back. Two cases:
          //   • re-submit of an EARLIER question with no theta change (question: null) → the answer
          //     is recorded; just continue to the already-served next question (don't dead-end).
          //   • frontier with nothing new → the engine has no more questions → Submit is the action.
          setHistory((h) => withSubmitted(markSent(h), at, submitted));
          if (wasFrontier) setNoMore(true);
          else setIndex(() => Math.min(history.length - 1, at + 1));
        } else {
          const nq = res.next;
          seenRef.current.add(nq.id);
          setHistory((h) => [
            ...withSubmitted(markSent(h), at, submitted),
            { q: nq, selected: [], numeric: '', submittedSelected: null },
          ]);
          setIndex((_) => history.length); // appended item sits at the old length
          setNoMore(false); // a fresh frontier exists again (matters for the point-4 re-submit path)
        }
      } catch (e) {
        // Offline → NO fallback question. @core/api already showed the shared "No internet
        // connection…" alert (OK); leave the answer unsent and stay on this question so the
        // student can press Next again once back online.
        if (isOfflineError(e)) return;
        // 4.5s timeout / API error → local fallback bank; exhausted → end. Force isAiPicker so the
        // "Fallback" badge shows AND the next submission carries is_ai_picker:1, letting the backend
        // correct its prediction_order (handoff Flow 7 / §6) — the bank's own is_ai_picker can't be
        // relied on. The failed answer (and any earlier ones it carried) is NOT marked submitted (the
        // backend may not have it): it stays unsent, and the next successful Next or the final
        // submission sends it in `question_answers`.
        const fb = pickFallback(init.data?.bank ?? {}, entry.q, seenRef.current);
        if (fb) {
          seenRef.current.add(fb.id);
          setHistory((h) => [
            ...h,
            { q: { ...fb, isAiPicker: true }, selected: [], numeric: '', submittedSelected: null },
          ]);
          setIndex((_) => history.length);
        } else {
          setNoMore(true);
        }
      } finally {
        setAdvancing(false);
      }
    },
    [testId, answerOf, history, init.data],
  );

  const goNext = useCallback(async (): Promise<void> => {
    if (advancing || submitting) return;
    const entry = history[index];
    if (!entry) return;
    const atFrontier = index === history.length - 1;

    if (!atFrontier) {
      // Buried question → NEVER generate a new question. If the already-submitted answer was
      // changed, save it in place (action_type 3, next 0 via saveIfDirty — fire-and-forget, retried
      // on the next Next / final submit if it fails); a never-submitted buried skip or an unchanged
      // answer is a no-op. Then move locally to the next already-served question. (handoff Flow 6 /
      // §6 — a re-answer updates theta, it does NOT append a question.)
      saveIfDirty(index);
      setIndex((i) => Math.min(history.length - 1, i + 1));
      return;
    }

    if (noMore) return; // frontier + engine exhausted → Submit is the action, not Next
    await submitAndAppend(entry, index);
  }, [advancing, submitting, history, index, noMore, submitAndAppend, saveIfDirty]);

  const finalSubmit = useCallback(
    async (trigger: AdaptiveSubmitReasonKey): Promise<AdaptiveSubmitResult> => {
      if (doneRef.current) return { submissionId: '', submittedCount: 0 };
      doneRef.current = true;
      setSubmitting(true);
      const { type, reason } = AdaptiveSubmitReason[trigger];
      try {
        // Push EVERY answer the backend doesn't have yet in ONE call (backend confirmed 2026-11 that
        // question_answers processes all entries): never-sent ones (unsent frontier, a Next that
        // timed out into the fallback bank) and ones changed after sending (incl. a failed background
        // save) — in served order, each action_type 2, each with its own tracked time (timeOf).
        const pending: AdaptiveAnswer[] = history.filter(isUnsent).map((e) => answerOf(e, 2));
        const result = await adaptiveApi.submitTestFinal(testId, pending, type, reason);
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
  // Any bank question not yet served → a failed frontier Next can fall back to it.
  const hasFallback = Object.values(init.data?.bank ?? {}).some((arr) =>
    arr.some((q) => !seenRef.current.has(q.id)),
  );
  return {
    init,
    current: entry?.q ?? null,
    selected: entry?.selected ?? [],
    numericText: entry?.numeric ?? '',
    position: history.length ? index + 1 : 0,
    total: history.length,
    atFirst: index <= 0,
    atFrontier: index === history.length - 1,
    currentDirty,
    noMore,
    hasFallback,
    advancing,
    submitting,
    select,
    setNumeric,
    goPrev,
    goTo,
    goNext,
    finalSubmit,
    logTabSwitch,
  };
};
