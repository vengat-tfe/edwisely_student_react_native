// Coding-challenge code execution over judge0 + Centrifugo (CHALLENGES_MOBILE_HANDOFF §3).
//
// Grading is ASYNCHRONOUS: `judge0/submitCode` returns a `ticket_id` immediately (202) and
// the result arrives later as a `result` event on that ticket's own channel. This module
// hides all of it behind ONE awaitable call, so a screen can `await` a Run or a Submit:
//
//   submit (REST) ──► ticket_id
//        ├─ subscribe { scope:'ticket', ticketId }  ──► `result` event ─────────► resolve
//        ├─ on `subscribed`: read REST status ONCE  ──► already done? ─────────► resolve
//        └─ no result in 90 s: read REST status once more ──► done? ───────────► resolve
//                                                       └─ still grading ─────► throw
//
// The REST status reads are NOT polling — the grader can publish the result before our
// subscribe completes, and Centrifugo replays no history to a fresh subscription. Ticket
// channels are single-use, so we always unsubscribe on the way out (result, error, timeout),
// which the ref-counted seam turns into a real Centrifugo unsubscribe.
//
// A timeout is NOT a lost submission: the backend persists the result whatever the client
// does, so it still lands in the submission, the points and the streak.
//
// This mirrors `modules/gocode/services/judge0Execution.ts` — same algorithm, same 90 s
// budget, different endpoint + body. Kept as a sibling rather than promoted to core because
// each owns its module's api client and copy; promote if a third one appears.
import { realtime } from '@core/realtime';
import { logger } from '@core/utils';

import { challengesApi, mapJudge0Result } from './challengesApi';
import type { Judge0ResultDTO, Judge0ResultVM, Judge0SubmitBody } from '../types';

/** Matches the web client's GRADING_TIMEOUT_MS (handoff §3.3). Judge0 can legitimately
 *  exceed this under load — hence the final status read before giving up. */
const RESULT_TIMEOUT_MS = 90_000;

/** Shown when grading outran the wait. The submission is safe; it just isn't back yet. */
export const STILL_GRADING = 'Still grading — check back in a moment.';

/**
 * Submit code (Run with `submission_type: 1`, graded Submit with `3`) and resolve with
 * the terminal result.
 * @throws if the submit call fails (the ApiError carries the server's `message` — see
 *         `judge0Message`), if the channel errors, or if the result hasn't landed within
 *         {@link RESULT_TIMEOUT_MS} and the final status read still says executing.
 */
export async function runCodeAndAwaitResult(body: Judge0SubmitBody): Promise<Judge0ResultVM> {
  const { ticketId } = await challengesApi.judge0SubmitCode(body);
  logger.info(
    `[judge0][challenges] ticket ${ticketId} — awaiting result (type ${body.submission_type})`,
  );

  return new Promise<Judge0ResultVM>((resolve, reject) => {
    let settled = false;
    // Assigned synchronously by realtime.subscribe() below; guarded because `finish` can run
    // before the assignment completes if the very first step throws.
    let unsubscribe: (() => void) | null = null;

    const finish = (data: Judge0ResultVM | null, err?: Error): void => {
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
      void challengesApi
        .judge0GetSubmissionStatus(ticketId)
        .then(({ executing, data }) => {
          if (settled) return;
          if (executing || !data) {
            onDone();
            return;
          }
          logger.info(`[judge0][challenges] ticket ${ticketId} — result read over REST`);
          finish(data);
        })
        .catch(onDone);
    };

    const timer = setTimeout(() => {
      logger.warn(`[judge0][challenges] ticket ${ticketId} — no result in ${RESULT_TIMEOUT_MS}ms`);
      // Last chance: the push may have been lost. Read once, then give up.
      readStatus(() => finish(null, new Error(STILL_GRADING)));
    }, RESULT_TIMEOUT_MS);

    // The publication's `payload` has the SAME shape as the getSubmissionStatus 200 body,
    // i.e. the raw DTO (`ticket_id`, `status_code`, …) — so it goes through the same mapper
    // the REST path uses rather than being trusted as an already-mapped view model.
    unsubscribe = realtime.subscribe<{ data?: Judge0ResultDTO; executing?: boolean }>(
      { scope: 'ticket', ticketId },
      {
        onEvent: (e) => {
          // `result` is the only type on this channel, but branch anyway and ignore anything
          // else. Match the ticket id so a stale frame can never resolve the wrong run.
          if (e.type !== 'result') return;
          const data = e.payload?.data;
          if (!data || data.ticket_id !== ticketId) return;
          // Same rule as the REST read: a present `status_code` IS the verdict. Don't
          // veto on `executing` — a frame that carries a result is terminal whatever
          // the flag says.
          if (data.status_code == null) return;
          logger.info(`[judge0][challenges] ticket ${ticketId} — result received`);
          finish(mapJudge0Result(data));
        },
        // Late-subscribe fallback: the result may already exist by the time the channel goes
        // live. Does nothing if it's still executing — the push then carries it.
        onSubscribed: () => readStatus(() => {}),
        // A channel error (403/422/token failure) would otherwise leave the student watching a
        // spinner until the 90 s timeout — try the REST read now, and only then fail.
        onError: (err) => {
          logger.warn(`[judge0][challenges] ticket ${ticketId} — channel error`, err);
          readStatus(() =>
            finish(null, new Error('Lost connection while running your code. Please try again.')),
          );
        },
      },
    );
  });
}
