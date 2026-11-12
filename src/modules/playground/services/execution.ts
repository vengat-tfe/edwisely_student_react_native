// THE execution seam. Every Run in this module goes through `runCode` — screens never pick an
// engine, and nothing else in the module knows there is more than one.
//
//   runCode(req) ──► live (POST /codingAssessment/playground/run)
//                    ├─ a SERVICE failure (429 / 502 / 503 / 504, payload too large) surfaces
//                    │  its own message: showing a simulated result instead would hand the
//                    │  student output no engine produced.
//                    └─ anything else falls back to the simulated runner, flagged
//                       `fallback: true` so the Output sheet says the run was simulated.
//
// Offline is NOT pre-checked: a Run is a mutating call, so `@core/api`'s chokepoint already
// shows the shared "No internet connection…" alert and aborts.
import { isOfflineError } from '@core/api';
import { logger } from '@core/utils';

import { RunRejected, runOnEngine } from './liveRunner';
import { simulateWithDelay } from './simulatedRunner';
import type { RunRequest, RunResult } from '../types';

/**
 * The live endpoint is in. Set false to force every run through the simulated runner — useful
 * for working on the editor without hitting the engine.
 */
export const LIVE_RUN_ENABLED = true;

export type RunPhase = 'loading' | 'running';

export { RunRejected };

/**
 * Run one request and resolve with its result.
 *
 * Throws only when the student needs to be told something: offline, or a {@link RunRejected}
 * carrying a service message. Any other failure degrades to a simulated run rather than leaving
 * the Run button dead.
 */
export const runCode = async (
  req: RunRequest,
  onPhase?: (phase: RunPhase) => void,
): Promise<RunResult> => {
  if (!LIVE_RUN_ENABLED) {
    onPhase?.('running');
    return simulateWithDelay(req, false);
  }

  try {
    onPhase?.('loading');
    return await runOnEngine(req);
  } catch (err) {
    if (isOfflineError(err) || err instanceof RunRejected) throw err;
    logger.warn('[playground] live run failed — falling back to the simulated runner', err);
    onPhase?.('running');
    return simulateWithDelay(req, true);
  }
};
