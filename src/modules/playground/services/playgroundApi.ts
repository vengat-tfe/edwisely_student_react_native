// API surface for playground. Uses the core typed request helper ONLY —
// never raw axios/fetch (ESLint-enforced).
//
// ONE endpoint: run some code once against a custom stdin and get the output back.
// It is SYNCHRONOUS — unlike GoCode's and coding-assessment's judge0 routes, which return a
// ticket and publish the result on a Centrifugo channel, this one waits server-side and answers
// in the HTTP response. So there is no ticket, no subscription and nothing to reconcile here.
//
// ⚠️ TIMEOUT: the server allows itself ~90 s before giving up with a 504, but the shared axios
// client is configured at 15 s. Without the override below a slow compile would be killed
// client-side while the server was still working on it, and the student would see a generic
// failure. `@core/api` never retries a timed-out POST, so the longer wait cannot double-execute.
import { api } from '@core/api';

import type { LangId } from '../types';

const RUN_PATH = '/codingAssessment/playground/run';

/** Server's ~90 s ceiling plus headroom for the round trip. */
const RUN_TIMEOUT_MS = 100_000;

/** The backend's standard response wrapper. */
interface ApiEnvelope<T> {
  status: number;
  message: string;
  data: T;
}

/**
 * Engine status, as `data.status_code`. Note these are NOT judge0's raw codes and NOT the ones
 * GoCode's submit path uses — this is the autograder's own scale, per the endpoint doc.
 */
export const RUN_STATUS = {
  EXECUTED: 15,
  COMPILATION_ERROR: 3,
  WRONG_ANSWER: 11,
  TIME_LIMIT: 12,
  MEMORY_LIMIT: 13,
  /** Also reported for an internal autograder error. */
  RUNTIME_ERROR: 14,
} as const;

export interface PlaygroundRunData {
  /** The program's stdout; empty string when it printed nothing. */
  output: string;
  /** Compile diagnostics or runtime detail; null on success. */
  error: string | null;
  status_code: number;
  status_name: string;
}

export interface RunCodeBody {
  language: LangId;
  source_code: string;
  input_data?: string;
}

/** The endpoint rejects anything larger with a 422; checked before sending so the message is ours. */
export const MAX_SOURCE_BYTES = 100 * 1024;

const unwrap = <T>(envelope: ApiEnvelope<T>): T => envelope.data;

export const playgroundApi = {
  run: (body: RunCodeBody): Promise<PlaygroundRunData> =>
    api
      .post<ApiEnvelope<PlaygroundRunData>>(RUN_PATH, body, { timeout: RUN_TIMEOUT_MS })
      .then(unwrap),
};
