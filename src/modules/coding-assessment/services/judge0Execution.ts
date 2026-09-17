// Code execution over Centrifugo (code-execution handoff §2–§4).
//
// Execution is ASYNCHRONOUS: submitting returns a `ticket_id` immediately and the graded
// result arrives later as a `result` event on that ticket's own channel. This module hides
// all of that behind ONE awaitable call, so the screen keeps its existing
// `const result = await …` shape:
//
//   submit (REST) ──► ticket_id
//        ├─ subscribe { scope:'ticket', ticketId }  ──► `result` event ──► resolve
//        ├─ on `subscribed`: read REST status ONCE  ──► already done? ──► resolve
//        └─ no result in 90 s ──────────────────────────────────────────► throw (user retries)
//
// The REST status read is NOT polling — it exists because the webhook can publish the result
// before our subscribe completes, and Centrifugo replays no history to a fresh subscription.
// Ticket channels are single-use: we always unsubscribe on the way out (result, error, or
// timeout), which the ref-counted seam turns into a real Centrifugo unsubscribe.
import { realtime } from '@core/realtime';
import { logger } from '@core/utils';

import {
  codingAssessmentApi,
  mapJudge0Result,
  type Judge0ResultData,
  type SubmitCodeResult,
} from './codingAssessmentApi';

/** Give up after this long and let the student retry, rather than hanging the UI forever. */
const RESULT_TIMEOUT_MS = 90_000;

export interface RunCodeParams {
  testId: number;
  problemId: number;
  /** Judge0 language name (see JUDGE0_LANGUAGES), e.g. 'python'. */
  language: string;
  sourceCode: string;
  submissionType: 1 | 2 | 3;
  inputData?: string;
}

/**
 * Submit code and resolve with the graded result.
 * @throws if the submit call fails, or if no result arrives within {@link RESULT_TIMEOUT_MS}
 *         — callers already surface that as a "try again" alert.
 */
export async function runCodeAndAwaitResult(params: RunCodeParams): Promise<SubmitCodeResult> {
  const { ticketId } = await codingAssessmentApi.judge0SubmitCode(params);
  logger.info(`[judge0] ticket ${ticketId} — awaiting result (type ${params.submissionType})`);

  return new Promise<SubmitCodeResult>((resolve, reject) => {
    let settled = false;
    // Assigned synchronously by realtime.subscribe() below; guarded because `finish` can run
    // before the assignment completes if the very first REST/subscribe step throws.
    let unsubscribe: (() => void) | null = null;

    const finish = (data: Judge0ResultData | null, err?: Error): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      // Single-use channel — always release it, whichever way we exit.
      unsubscribe?.();
      if (err) {
        reject(err);
        return;
      }
      resolve(mapJudge0Result(data as Judge0ResultData));
    };

    const timer = setTimeout(() => {
      logger.warn(`[judge0] ticket ${ticketId} — timed out after ${RESULT_TIMEOUT_MS}ms`);
      finish(null, new Error('The run is taking longer than expected. Please try again.'));
    }, RESULT_TIMEOUT_MS);

    unsubscribe = realtime.subscribe<{ data?: Judge0ResultData; executing?: boolean }>(
      { scope: 'ticket', ticketId },
      {
        onEvent: (e) => {
          // `result` is the only type on this channel, but branch anyway and ignore anything
          // else. Match the ticket id so a stale frame can never resolve the wrong run.
          if (e.type !== 'result') return;
          const data = e.payload?.data;
          // Defensive: ignore any `executing: true` frame — only a terminal result counts.
          if (e.payload?.executing === true || !data || data.ticket_id !== ticketId) return;
          logger.info(`[judge0] ticket ${ticketId} — result received`);
          finish(data);
        },
        // One-shot late-subscribe fallback: the result may already exist by the time the
        // channel goes live. Never becomes a poll — `finish` makes it single-shot.
        onSubscribed: () => {
          void codingAssessmentApi
            .judge0GetSubmissionStatus(ticketId)
            .then(({ executing, data }) => {
              if (executing || !data || settled) return;
              logger.info(`[judge0] ticket ${ticketId} — result recovered via status fallback`);
              finish(data);
            })
            // The push is the primary path; a failed safety-net read must not kill the run.
            .catch(() => {});
        },
        // A channel error (403/422/token failure) would otherwise leave the student watching a
        // spinner until the 90s timeout — fail fast with the same retryable error instead.
        onError: (err) => {
          logger.warn(`[judge0] ticket ${ticketId} — channel error`, err);
          finish(null, new Error('Lost connection while running your code. Please try again.'));
        },
      },
    );
  });
}
