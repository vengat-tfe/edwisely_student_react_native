// GoCode code execution over judge0 + Centrifugo (GOCODE_JUDGE0_HANDOFF.md).
//
// Sphere Engine ran synchronously inside the lambda; judge0 cannot be driven that way (it
// queues, and API Gateway kills the lambda at 29 s — losing results judge0 had already
// graded). So execution is ASYNCHRONOUS: submitting returns a `ticket_id` immediately and the
// result arrives later as a `result` event on that ticket's own channel. This module hides
// all of it behind ONE awaitable call, so `useSubmitQuestion` keeps its existing shape:
//
//   submit (REST, Flask) ──► ticket_id
//        ├─ subscribe { scope:'ticket', ticketId }  ──► `result` event ─────────► resolve
//        ├─ on `subscribed`: read REST status ONCE  ──► already done? ─────────► resolve
//        └─ no result in 90 s: read REST status once more ──► done? ───────────► resolve
//                                                       └─ still grading ─────► throw
//
// The REST status reads are NOT polling — the webhook can publish the result before our
// subscribe completes, and Centrifugo replays no history to a fresh subscription. Ticket
// channels are single-use, so we always unsubscribe on the way out (result, error, timeout),
// which the ref-counted seam turns into a real Centrifugo unsubscribe.
//
// A timeout is NOT a lost submission (handoff §5.5): the webhook persists the result whatever
// the client does, so it still lands in history, points and streaks.
import { realtime } from '@core/realtime';
import { logger } from '@core/utils';

import { gocodeApi } from './gocodeApi';
import type { SubmitGoCodeBody, SubmitResponse } from '../types';

/** Matches the web client's GRADING_TIMEOUT_MS. Judge0's p95 is 124 s at 500 concurrent, so
 *  this can legitimately elapse under load — hence the final status read before giving up. */
const RESULT_TIMEOUT_MS = 90_000;

/** Shown when grading outran the wait. The submission is safe; it just isn't back yet. */
const STILL_GRADING = 'Still grading — check your submissions in a moment.';

/**
 * Submit code and resolve with the execution result.
 * @throws if the submit call fails, if the channel errors, or if the result hasn't landed
 *         within {@link RESULT_TIMEOUT_MS} and the final status read still says executing.
 */
export async function runCodeAndAwaitResult(body: SubmitGoCodeBody): Promise<SubmitResponse> {
  const { ticketId } = await gocodeApi.judge0SubmitCode(body);
  logger.info(
    `[judge0][gocode] ticket ${ticketId} — awaiting result (type ${body.submission_type})`,
  );

  return new Promise<SubmitResponse>((resolve, reject) => {
    let settled = false;
    // Assigned synchronously by realtime.subscribe() below; guarded because `finish` can run
    // before the assignment completes if the very first step throws.
    let unsubscribe: (() => void) | null = null;

    const finish = (data: SubmitResponse | null, err?: Error): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      // Single-use channel — always release it, whichever way we exit.
      unsubscribe?.();
      if (err || !data) {
        reject(err ?? new Error(STILL_GRADING));
        return;
      }
      resolve(data);
    };

    /** One-shot REST read. `settled` keeps it single-shot; a failure never kills the run. */
    const readStatus = (onDone: () => void): void => {
      void gocodeApi
        .judge0GetSubmissionStatus(ticketId)
        .then(({ executing, data }) => {
          if (settled) return;
          if (executing || !data) {
            onDone();
            return;
          }
          logger.info(`[judge0][gocode] ticket ${ticketId} — result read over REST`);
          finish(data);
        })
        .catch(onDone);
    };

    const timer = setTimeout(() => {
      logger.warn(`[judge0][gocode] ticket ${ticketId} — no result in ${RESULT_TIMEOUT_MS}ms`);
      // Last chance: the push may have been lost (e.g. a wrong college_id publishes to a
      // channel we never subscribed to — handoff §5.6). Read once, then give up.
      readStatus(() => finish(null, new Error(STILL_GRADING)));
    }, RESULT_TIMEOUT_MS);

    unsubscribe = realtime.subscribe<{ data?: SubmitResponse; executing?: boolean }>(
      { scope: 'ticket', ticketId },
      {
        onEvent: (e) => {
          // `result` is the only type on this channel, but branch anyway and ignore anything
          // else. Match the ticket id so a stale frame can never resolve the wrong run.
          if (e.type !== 'result') return;
          const data = e.payload?.data;
          // Defensive: ignore any `executing: true` frame — only a terminal result counts.
          if (e.payload?.executing === true || !data || data.ticket_id !== ticketId) return;
          logger.info(`[judge0][gocode] ticket ${ticketId} — result received`);
          finish(data);
        },
        // Late-subscribe fallback: the result may already exist by the time the channel goes
        // live. Does nothing if it's still executing — the push then carries it.
        onSubscribed: () => readStatus(() => {}),
        // A channel error (403/422/token failure) would otherwise leave the student watching a
        // spinner until the 90 s timeout — try the REST read now, and only then fail.
        onError: (err) => {
          logger.warn(`[judge0][gocode] ticket ${ticketId} — channel error`, err);
          readStatus(() =>
            finish(null, new Error('Lost connection while running your code. Please try again.')),
          );
        },
      },
    );
  });
}
