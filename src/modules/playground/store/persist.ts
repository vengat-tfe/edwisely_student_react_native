// MMKV persistence for the playground slice.
//
// Snippets and history are the student's own work, so they survive a restart. MMKV is
// SYNCHRONOUS, which is why the slice's `initialState` can be hydrated at module load: the home
// screen's first paint already has the real lists and never flashes an empty state, and there
// is no rehydration action to sequence.
//
// Only durable fields are written. Run results, the Run-all summary and the editor's current
// case index are per-session and deliberately dropped — a result shown after a restart, with no
// way to tell how stale it is, is worse than no result.
//
// ⚠️ On-device only, by design (README.md → "Decisions"): nothing syncs across devices yet.
// When a backend lands, this file is what it replaces.
import { storage } from '@core/storage';
import { logger } from '@core/utils';

import { buildSeed } from '../services/seedData';
import type { HistoryEntry, MlState, Snippet } from '../types';
import type { PlaygroundState } from './slice';

const KEY = 'playground.v1';
/**
 * Bumped when the persisted shape changes incompatibly; a mismatch re-seeds rather than crash.
 *
 * v3: the two seeded notebooks ("Iris · first classifier", "Diabetes · linear regression")
 * were missing from the seed, so a v2 store has a home list the design does not match.
 *
 * v2: the language catalogue shrank from eighteen to the four the execution endpoint runs. A v1
 * store can hold a snippet in a language that is no longer offered — `langOf` keeps that from
 * crashing, but the row would then be LABELLED Python while its code was still JavaScript, and
 * running it would hand the engine the wrong language. Re-seeding is the honest outcome: this
 * module has never shipped, so the only v1 stores are development ones holding seed data.
 */
const VERSION = 3;

interface Persisted {
  version: number;
  snippets: Snippet[];
  history: HistoryEntry[];
  activeId: string | null;
  ml: Record<string, MlState>;
  nbVars: PlaygroundState['nbVars'];
}

/**
 * Drop rows that share an id, keeping the first.
 *
 * Ids used to restart from a fixed counter on every reload, so a store written by an older
 * build can hold duplicates — which React flags as two children with the same key, and which
 * would make a delete or a results lookup hit the wrong row. `pgId` no longer mints colliding
 * ids (see utils.ts); this cleans up anything written before that.
 */
const byId = <T extends { id: string }>(rows: T[]): T[] => {
  const seen = new Set<string>();
  return rows.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
};

const empty = (): PlaygroundState => ({
  snippets: [],
  history: [],
  results: {},
  allRun: {},
  activeId: null,
  caseIdx: 0,
  banner: null,
  nbVars: {},
  ml: {},
});

const fromSeed = (): PlaygroundState => {
  const seed = buildSeed();
  return { ...empty(), snippets: seed.snippets, history: seed.history, activeId: seed.activeId };
};

/**
 * Read the slice's starting state: what was persisted, or the first-run seed.
 * Never throws — a corrupt or older payload falls back to the seed, because losing the
 * playground is recoverable and a crash on launch is not.
 */
export const loadPersisted = (): PlaygroundState => {
  try {
    const raw = storage.getObject<Persisted>(KEY);
    if (!raw || raw.version !== VERSION || !Array.isArray(raw.snippets)) return fromSeed();
    return {
      ...empty(),
      snippets: byId(raw.snippets),
      history: byId(Array.isArray(raw.history) ? raw.history : []),
      activeId: raw.activeId ?? raw.snippets[0]?.id ?? null,
      ml: raw.ml ?? {},
      nbVars: raw.nbVars ?? {},
    };
  } catch (err) {
    logger.warn('[playground] could not read saved playgrounds — starting from the seed', err);
    return fromSeed();
  }
};

/** Write the durable slice fields. Called debounced from hooks/usePlaygroundPersist. */
export const savePersisted = (state: PlaygroundState): void => {
  try {
    const payload: Persisted = {
      version: VERSION,
      snippets: state.snippets,
      history: state.history,
      activeId: state.activeId,
      ml: state.ml,
      nbVars: state.nbVars,
    };
    storage.setObject<Persisted>(KEY, payload);
  } catch (err) {
    // A failed write must never break the editor the student is typing into.
    logger.warn('[playground] could not save playgrounds', err);
  }
};
