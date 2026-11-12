// The REAL runner: one POST, one result.
//
// `POST /codingAssessment/playground/run` is synchronous, so this is a straight call and a
// mapper — there is no ticket to await. (An earlier draft of this module assumed GoCode's async
// judge0 shape; the endpoint does not work that way.)
//
// Everything downstream — verdicts, the expected-output diff, History — reads `RunResult` and
// cannot tell this apart from a simulated run.
import { ApiError } from '@core/api';

import {
  MAX_SOURCE_BYTES,
  RUN_STATUS,
  playgroundApi,
  type PlaygroundRunData,
} from './playgroundApi';
import type { RunRequest, RunResult, RunStatus } from '../types';

/** Raised with a message meant for the student; execution.ts shows it and does not fall back. */
export class RunRejected extends Error {}

/**
 * Engine status → the app's own. `WRONG_ANSWER` maps to a normal execution on purpose: nothing
 * in the request tells the server what the answer should be, so it cannot judge correctness —
 * the expected-output check is the app's, done on-device against the case's own `expected`.
 */
const statusOf = (payload: PlaygroundRunData): RunStatus => {
  switch (payload.status_code) {
    case RUN_STATUS.EXECUTED:
    case RUN_STATUS.WRONG_ANSWER:
      return 'ok';
    case RUN_STATUS.COMPILATION_ERROR:
      return 'ce';
    case RUN_STATUS.TIME_LIMIT:
      return 'tle';
    case RUN_STATUS.MEMORY_LIMIT:
      return 'mle';
    case RUN_STATUS.RUNTIME_ERROR:
      return 're';
    default:
      // An unknown code is still a failed run; show the engine's own text rather than guessing.
      return payload.error ? 're' : 'ok';
  }
};

const toRunResult = (payload: PlaygroundRunData): RunResult => {
  const status = statusOf(payload);
  return {
    status,
    stdout: payload.output ?? '',
    // The engine returns ONE `error` field. A compile failure belongs in the Errors tab's
    // compile slot; anything else is stderr.
    stderr: status === 'ce' ? '' : (payload.error ?? ''),
    compile: status === 'ce' ? (payload.error ?? '') : '',
    exit: status === 'ok' ? 0 : 1,
    // The endpoint reports neither timing nor memory, so the Output sheet omits both.
    outFiles: [],
    live: true,
    fallback: false,
  };
};

/** HTTP failures that are about the SERVICE, not the student's code, in the doc's own terms. */
const serviceMessage = (status: number | undefined): string | null => {
  if (status === 429) return 'The execution queue is full right now. Try again in a moment.';
  if (status === 502 || status === 503)
    return "Couldn't reach the execution service. Try again shortly.";
  if (status === 504) return 'Your code is still running after 90 seconds. Try a smaller input.';
  return null;
};

export const runOnEngine = async (req: RunRequest): Promise<RunResult> => {
  // Checked here so the student gets this sentence instead of the endpoint's 422.
  if (req.code.length > MAX_SOURCE_BYTES) {
    throw new RunRejected('That file is over 100 KB — too large to run. Trim it and try again.');
  }

  try {
    const data = await playgroundApi.run({
      language: req.lang,
      source_code: req.code,
      // `input_data` is optional; a case reading from a data file has already been resolved to
      // that file's content by `stdinFor`, so it arrives here as plain stdin either way.
      input_data: req.stdin,
    });
    return toRunResult(data);
  } catch (err) {
    const status = err instanceof ApiError ? err.status : undefined;
    const message = serviceMessage(status);
    // A service-level failure is worth saying plainly; falling back to a simulated result would
    // quietly show the student output no engine produced.
    if (message) throw new RunRejected(message);
    if (status === 422) {
      throw new RunRejected('The engine rejected that program. Check the language and try again.');
    }
    throw err;
  }
};
