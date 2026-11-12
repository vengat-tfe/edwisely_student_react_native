// Playground CLIENT state: the student's snippets, their run history and the ML progress.
//
// This is deliberately Redux and not TanStack Query: nothing here is server data yet (there is
// no playground endpoint — see services/execution.ts), and the editor mutates it on every
// keystroke. It is persisted to MMKV by store/persist.ts, which also seeds the first session.
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import type { RootState } from '@store/hooks';

import { HISTORY_CAP } from '../constants';
import { loadPersisted } from './persist';
import type {
  AllRunSummary,
  CaseResult,
  HistoryEntry,
  MlFacts,
  MlState,
  MlSubmission,
  NotebookCell,
  Snippet,
} from '../types';

export interface PlaygroundState {
  snippets: Snippet[];
  history: HistoryEntry[];
  /** One entry per case run, keyed `${snippetId}:${caseId}`. */
  results: Record<string, CaseResult>;
  /** The last Run-all per snippet, keyed by snippet id. Cleared by a single-case Run. */
  allRun: Record<string, AllRunSummary>;
  activeId: string | null;
  /** Which case the editor's Input card is showing. */
  caseIdx: number;
  /** "From GoCode · <problem>" strip on the editor; null once dismissed. */
  banner: string | null;
  /** Variables the notebook kernel last reported, keyed by snippet id. */
  nbVars: Record<string, { name: string; type: string; value: string }[]>;
  ml: Record<string, MlState>;
}

const initialState: PlaygroundState = loadPersisted();

const slice = createSlice({
  name: 'playground',
  initialState,
  reducers: {
    // ── snippets ──
    addSnippet: (state, action: PayloadAction<{ snippet: Snippet; banner?: string | null }>) => {
      state.snippets.unshift(action.payload.snippet);
      state.activeId = action.payload.snippet.id;
      state.caseIdx = 0;
      state.banner = action.payload.banner ?? null;
    },
    /** Shallow-merge a patch into one snippet and bump `updated` (prototype `pgmPatch`). */
    patchSnippet: (state, action: PayloadAction<{ id: string; patch: Partial<Snippet> }>) => {
      const s = state.snippets.find((x) => x.id === action.payload.id);
      if (!s) return;
      Object.assign(s, action.payload.patch, { updated: Date.now() });
    },
    removeSnippet: (state, action: PayloadAction<string>) => {
      state.snippets = state.snippets.filter((s) => s.id !== action.payload);
      if (state.activeId === action.payload) state.activeId = state.snippets[0]?.id ?? null;
    },
    openSnippet: (state, action: PayloadAction<string>) => {
      state.activeId = action.payload;
      state.caseIdx = 0;
      state.banner = null;
    },
    setCaseIdx: (state, action: PayloadAction<number>) => {
      state.caseIdx = action.payload;
    },
    dismissBanner: (state) => {
      state.banner = null;
    },

    // ── results ──
    setCaseResult: (
      state,
      action: PayloadAction<{ snippetId: string; caseId: string; result: CaseResult }>,
    ) => {
      const { snippetId, caseId, result } = action.payload;
      state.results[`${snippetId}:${caseId}`] = result;
    },
    /** A single-case Run invalidates the snippet's Run-all summary (prototype does the same). */
    clearAllRun: (state, action: PayloadAction<string>) => {
      delete state.allRun[action.payload];
    },
    setAllRun: (state, action: PayloadAction<{ snippetId: string; summary: AllRunSummary }>) => {
      state.allRun[action.payload.snippetId] = action.payload.summary;
    },

    // ── history ──
    addHistory: (state, action: PayloadAction<HistoryEntry>) => {
      state.history = [action.payload, ...state.history].slice(0, HISTORY_CAP);
    },
    /**
     * A notebook session coalesces into ONE history entry while it stays warm, so a 30-cell
     * session is one row and not thirty (prototype `onDone`).
     */
    upsertNotebookHistory: (
      state,
      action: PayloadAction<{ entry: HistoryEntry; windowMs: number }>,
    ) => {
      const { entry, windowMs } = action.payload;
      const i = state.history.findIndex(
        (h) => h.snippetId === entry.snippetId && h.kind === 'nb' && Date.now() - h.at < windowMs,
      );
      const prev = i >= 0 ? state.history[i] : null;
      const runs = (prev?.runs ?? 0) + 1;
      const merged: HistoryEntry = {
        ...entry,
        id: prev?.id ?? entry.id,
        runs,
        caseLabel: `${runs} cell run${runs > 1 ? 's' : ''}`,
      };
      const rest = i >= 0 ? state.history.filter((_, k) => k !== i) : state.history;
      state.history = [merged, ...rest].slice(0, HISTORY_CAP);
    },
    removeHistory: (state, action: PayloadAction<string>) => {
      state.history = state.history.filter((h) => h.id !== action.payload);
    },

    // ── notebook ──
    setNotebookCells: (
      state,
      action: PayloadAction<{ snippetId: string; cells: NotebookCell[] }>,
    ) => {
      const s = state.snippets.find((x) => x.id === action.payload.snippetId);
      if (!s) return;
      s.cells = action.payload.cells;
      s.updated = Date.now();
    },
    setNotebookVars: (
      state,
      action: PayloadAction<{
        snippetId: string;
        vars: { name: string; type: string; value: string }[];
      }>,
    ) => {
      state.nbVars[action.payload.snippetId] = action.payload.vars;
    },

    // ── ML ──
    ensureMl: (state, action: PayloadAction<{ problemId: string; starter: NotebookCell[] }>) => {
      const { problemId, starter } = action.payload;
      if (state.ml[problemId]) return;
      state.ml[problemId] = { cells: starter, subs: [], best: null, facts: null };
    },
    setMlCells: (state, action: PayloadAction<{ problemId: string; cells: NotebookCell[] }>) => {
      const m = state.ml[action.payload.problemId];
      if (m) m.cells = action.payload.cells;
    },
    setMlFacts: (state, action: PayloadAction<{ problemId: string; facts: MlFacts }>) => {
      const m = state.ml[action.payload.problemId];
      if (m) m.facts = action.payload.facts;
    },
    addMlSubmission: (
      state,
      action: PayloadAction<{ problemId: string; submission: MlSubmission }>,
    ) => {
      const m = state.ml[action.payload.problemId];
      if (!m) return;
      m.subs = [action.payload.submission, ...m.subs];
      if (m.best == null || action.payload.submission.score > m.best) {
        m.best = action.payload.submission.score;
      }
    },
  },
});

export const {
  addSnippet,
  patchSnippet,
  removeSnippet,
  openSnippet,
  setCaseIdx,
  dismissBanner,
  setCaseResult,
  clearAllRun,
  setAllRun,
  addHistory,
  upsertNotebookHistory,
  removeHistory,
  setNotebookCells,
  setNotebookVars,
  ensureMl,
  setMlCells,
  setMlFacts,
  addMlSubmission,
} = slice.actions;

export const playgroundReducer = slice.reducer;

// ─────────────────────────────── selectors ───────────────────────────────

export const selectPlaygroundState = (state: RootState): PlaygroundState =>
  (state as unknown as { playground: PlaygroundState }).playground;

export const selectSnippets = (state: RootState): Snippet[] =>
  selectPlaygroundState(state).snippets;

export const selectHistory = (state: RootState): HistoryEntry[] =>
  selectPlaygroundState(state).history;

/** The snippet the editor/notebook is on. Falls back to the first one, as the prototype does. */
export const selectActiveSnippet = (state: RootState): Snippet | undefined => {
  const s = selectPlaygroundState(state);
  return s.snippets.find((x) => x.id === s.activeId) ?? s.snippets[0];
};

export const selectHistoryEntry =
  (id: string) =>
  (state: RootState): HistoryEntry | undefined =>
    selectPlaygroundState(state).history.find((h) => h.id === id);

export const selectMlState =
  (problemId: string) =>
  (state: RootState): MlState | undefined =>
    selectPlaygroundState(state).ml[problemId];
