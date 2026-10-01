// Time-spent ledger — the single owner of "how much time has the server actually ACCEPTED".
//
// The backend derives remaining time from updateSubjectiveTimespent, so every server-provided
// remaining (the socket's `exam.time_updated` → remaining_seconds, and REST's
// remaining_test_duration on resume/reconcile) is only accurate up to the last ACKed push.
// Whatever we're still holding must be subtracted before we adopt one, or the student is
// handed back time they already used:
//
//   unsynced = queued failed pushes + live time on the current question (never pushed yet)
//
// A push that fails after its one retry is QUEUED under its own question id, so a later
// flush both heals the server's per-question record and shrinks `unsynced` — after which the
// next server remaining is already correct on its own.
//
// Assumes updateSubjectiveTimespent APPENDS to the question's total (the flow has always sent
// per-visit deltas, which only adds up under append semantics).
import { useCallback, useRef } from 'react';

import { storage } from '@core/storage';
import { logger } from '@core/utils';

import { useUpdateTimeSpent } from './useSubjective';

interface PendingEntry {
  /** The question the time belongs to, or null = TEST-level time (one_go / bulk: the backend
   *  accrues it on the submission when question_id is omitted). */
  questionId: number | null;
  secs: number;
}

export interface TimeSpentLedger {
  /** Report time (a delta). questionId = per-question; null = test-level (one_go). Never throws —
   *  a failure is queued locally instead. */
  report: (questionId: number | null, secs: number) => Promise<void>;
  /** Re-push everything queued, each under its OWN question id. Safe to call anytime. */
  flush: () => Promise<void>;
  /** Seconds the server does NOT know about yet (queued + the live current question). */
  unsyncedSecs: (currentQuestionSecs: number) => number;
  /** Drop the queue — the attempt is over. */
  clear: () => void;
}

const isEntry = (v: unknown): v is PendingEntry =>
  typeof v === 'object' &&
  v !== null &&
  (typeof (v as PendingEntry).questionId === 'number' || (v as PendingEntry).questionId === null) &&
  typeof (v as PendingEntry).secs === 'number' &&
  (v as PendingEntry).secs > 0;

export const useTimeSpentLedger = (questionnaireId: number): TimeSpentLedger => {
  const { mutateAsync } = useUpdateTimeSpent();
  const key = `subjective:unsynced:${questionnaireId}`;
  // null = not loaded yet; the queue survives a kill/resume via storage.
  const queueRef = useRef<PendingEntry[] | null>(null);

  const read = useCallback((): PendingEntry[] => {
    if (queueRef.current == null) {
      let loaded: PendingEntry[] = [];
      try {
        const raw = storage.getObject<unknown>(key);
        if (Array.isArray(raw)) loaded = raw.filter(isEntry);
      } catch {
        loaded = []; // corrupt payload → start clean rather than break the exam
      }
      queueRef.current = loaded;
    }
    return queueRef.current;
  }, [key]);

  const write = useCallback(
    (next: PendingEntry[]): void => {
      queueRef.current = next;
      if (next.length === 0) storage.remove(key);
      else storage.setObject(key, next);
    },
    [key],
  );

  /** One push (the mutation already retries once internally). true = the server took it. */
  const push = useCallback(
    async (questionId: number | null, secs: number): Promise<boolean> => {
      try {
        // null → question_id omitted (one_go test-level time).
        await mutateAsync({
          questionnaireId,
          questionId: questionId ?? undefined,
          timetaken: secs,
        });
        return true;
      } catch (err) {
        logger.error(err, { label: 'subjective:timeSpent', questionnaireId, questionId, secs });
        return false;
      }
    },
    [mutateAsync, questionnaireId],
  );

  const flushNow = useCallback(async (): Promise<void> => {
    const queue = read();
    if (queue.length === 0) return;
    const left: PendingEntry[] = [];
    for (const entry of queue) {
      const ok = await push(entry.questionId, entry.secs);
      if (!ok) left.push(entry); // still unreachable — keep it queued (and keep subtracting it)
    }
    // Re-read: entries added while we were awaiting must survive (see `serialize` below, which
    // makes that impossible for ledger callers — this is belt-and-braces).
    const added = read().filter((e) => !queue.includes(e));
    write([...left, ...added]);
  }, [read, write, push]);

  const reportNow = useCallback(
    async (questionId: number | null, secs: number): Promise<void> => {
      // null is a valid TEST-level report; a per-question report needs a real (positive) id.
      if (secs <= 0 || (questionId !== null && !(questionId > 0))) return;
      if (await push(questionId, secs)) {
        // The connection is clearly working — heal anything queued from earlier failures.
        await flushNow();
        return;
      }
      // Failed after its retry: bank it under its own question, merging with any earlier
      // failure for the same question so the queue stays small.
      const queue = read();
      const at = queue.findIndex((e) => e.questionId === questionId);
      write(
        at >= 0
          ? queue.map((e, i) => (i === at ? { ...e, secs: e.secs + secs } : e))
          : [...queue, { questionId, secs }],
      );
    },
    [push, flushNow, read, write],
  );

  // Run ledger work ONE AT A TIME. Both operations await between reading and writing the
  // queue, so overlapping calls (tapping Next twice on a dead network, or a flush racing a
  // report) could otherwise drop an entry — which would silently under-subtract the timer.
  const chainRef = useRef<Promise<void>>(Promise.resolve());
  const serialize = useCallback((task: () => Promise<void>): Promise<void> => {
    const next = chainRef.current.then(task, task);
    chainRef.current = next.catch(() => undefined);
    return next;
  }, []);

  const flush = useCallback((): Promise<void> => serialize(flushNow), [serialize, flushNow]);
  const report = useCallback(
    (questionId: number | null, secs: number): Promise<void> =>
      serialize(() => reportNow(questionId, secs)),
    [serialize, reportNow],
  );

  const unsyncedSecs = useCallback(
    (currentQuestionSecs: number): number =>
      read().reduce((total, e) => total + e.secs, 0) + Math.max(0, currentQuestionSecs),
    [read],
  );

  const clear = useCallback((): void => write([]), [write]);

  return { report, flush, unsyncedSecs, clear };
};
