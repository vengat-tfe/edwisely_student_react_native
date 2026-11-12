// The OFFLINE runner: a static syntax probe, a runaway-loop probe, then the snippet's
// behaviour (services/behaviors.ts). Verbatim port of the prototype's `pgSimulate`.
//
// It exists because there is no playground execution endpoint yet (services/execution.ts).
// Timings are derived from the language's baseline plus a deterministic jitter, so the same
// code and input always report the same ms/MB — a run never looks random.
import { BEHAVIORS } from './behaviors';
import { compileMessage, staticCheck } from './staticCheck';
import { langOf } from '../constants';
import type { RunRequest, RunResult } from '../types';

/** A loop with no `break`/`return` anywhere after it — the prototype's TLE heuristic. */
const looksEndless = (code: string): boolean => {
  if (!/while\s*\(\s*(1|true)\s*\)|while\s+True\s*:|for\s*\(\s*;\s*;\s*\)|loop\s*\{/.test(code)) {
    return false;
  }
  const after = code
    .split(/while|for\s*\(\s*;|loop/)
    .slice(1)
    .join('');
  return !/\bbreak\b|\breturn\b/.test(after);
};

const EMPTY = {
  ms: 0,
  mem: 0,
  outFiles: [] as RunResult['outFiles'],
  stdout: '',
  stderr: '',
  compile: '',
  exit: 0,
  live: false,
  fallback: false,
};

export const simulate = (req: RunRequest): RunResult => {
  const { lang, code, stdin = '', files = [], behavior } = req;
  const L = langOf(lang);

  const err = staticCheck(lang, code);
  if (err) {
    return { ...EMPTY, status: 'ce', compile: compileMessage(lang, err, code), exit: 1 };
  }
  if (looksEndless(code)) {
    return {
      ...EMPTY,
      status: 'tle',
      ms: (req.timeLimit || 2) * 1000,
      mem: L.mem,
      exit: 137,
    };
  }

  const fn = BEHAVIORS[behavior] ?? BEHAVIORS.sum;
  const r = fn ? fn({ lang, code, stdin, files }) : {};
  // Deterministic, input-derived jitter: same program + same input → same reported cost.
  const jitter = (code.length + stdin.length) % 17;
  return {
    ...EMPTY,
    status: r.status ?? 'ok',
    stdout: r.stdout ?? '',
    stderr: r.stderr ?? '',
    exit: r.exit ?? 0,
    outFiles: r.outFiles ?? [],
    ms: Math.round(L.ms + jitter * (L.ms > 50 ? 3 : 0.6) + stdin.length / 40),
    mem: Number((L.mem + (jitter % 9) / 10).toFixed(1)),
  };
};

/**
 * Simulate with the prototype's deliberate delay, so the Run button's spinner is visible and the
 * screen behaves the way it will once a real engine is answering.
 */
export const simulateWithDelay = (req: RunRequest, fallback: boolean): Promise<RunResult> =>
  new Promise((resolve) => {
    setTimeout(
      () => resolve({ ...simulate(req), live: false, fallback }),
      420 + Math.min(500, (req.stdin || '').length),
    );
  });
