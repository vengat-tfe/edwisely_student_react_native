// Self-learning code runs (handoff §11.4): POST /pl/code/run → { run_id, ticket_id }, then the
// result arrives on the ticket's Centrifugo channel (subscribed by intent through @core/realtime).
// On "subscribed" we read GET /pl/code/runStatus ONCE (the result may already be stored and a new
// subscription replays nothing). No result in 90 s → one last status read, then "taking longer".
// Same shape as coding-assessment/services/judge0Execution.ts, against the PL endpoints.
import { realtime } from '@core/realtime';

import type { SLCodeRunStatus } from '../selflearn/types';
import { selfLearnApi, type SLAttemptRef } from './selfLearnApi';

const RESULT_TIMEOUT_MS = 90_000;

export class SLRunTimeout extends Error {
  constructor() {
    super(
      'This run is taking longer than expected. Your code was saved — try running again in a moment.',
    );
  }
}

const isDone = (s: SLCodeRunStatus | undefined | null): s is SLCodeRunStatus =>
  !!s && s.status !== 'pending' && s.status !== 'queued' && s.status !== 'running';

export const runCodeAndAwait = async (
  ref: SLAttemptRef,
  body: {
    pl_question_id: number;
    language: string;
    code: string;
    mode: 'samples' | 'custom' | 'all';
    stdin?: string;
  },
): Promise<SLCodeRunStatus> => {
  const { run_id: runId, ticket_id: ticketId } = await selfLearnApi.codeRun(ref, body);

  return new Promise<SLCodeRunStatus>((resolve, reject) => {
    let settled = false;
    let unsubscribe: (() => void) | null = null;
    const finish = (data: SLCodeRunStatus | null, err?: Error): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsubscribe?.();
      if (err || !data) reject(err ?? new SLRunTimeout());
      else resolve(data);
    };
    const timer = setTimeout(() => {
      // One last status read before giving up.
      selfLearnApi
        .codeRunStatus(runId)
        .then((s) => (isDone(s) ? finish(s) : finish(null, new SLRunTimeout())))
        .catch(() => finish(null, new SLRunTimeout()));
    }, RESULT_TIMEOUT_MS);

    unsubscribe = realtime.subscribe<{ data?: SLCodeRunStatus; executing?: boolean }>(
      { scope: 'ticket', ticketId },
      {
        onEvent: (e) => {
          if (e.type !== 'result') return;
          const data = e.payload?.data;
          if (e.payload?.executing === true || !data || data.ticket_id !== ticketId) return;
          finish(data);
        },
        onSubscribed: () => {
          void selfLearnApi
            .codeRunStatus(runId)
            .then((s) => {
              if (isDone(s)) finish(s);
            })
            .catch(() => undefined);
        },
        // A channel failure falls back to the timeout's final status read, not a hard error.
        onError: () => undefined,
      },
    );
  });
};

export const VERDICT_LABEL: Record<string, string> = {
  accepted: 'Accepted',
  wrong_answer: 'Wrong answer',
  time_limit_exceeded: 'Time limit exceeded',
  memory_limit_exceeded: 'Memory limit exceeded',
  runtime_error: 'Runtime error',
  compilation_error: 'Compilation error',
  system_error: 'System error',
  executed: 'Executed',
  pending: 'Pending',
};
export const verdictLabel = (v: string | null | undefined): string =>
  v ? (VERDICT_LABEL[v.toLowerCase()] ?? v) : 'Pending';
