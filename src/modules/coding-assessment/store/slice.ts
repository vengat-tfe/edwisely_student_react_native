// Module CLIENT state — active test session (codes, results, timer).
// Server data (test definitions) stays in TanStack Query; never put it here.
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import type { RootState } from '@store/hooks';

import type { Language, ProblemResult, SubmissionRecord } from '../types';

export interface ActiveSession {
  testId: string;
  numericTestId: number;
  collegeSubjectMappingId?: number;
  secs: number;
  runningMode: 'run' | 'submit' | 'custom' | null;
  autoSubmitted: boolean;
  langs: Language[];
  // Per problem, code is kept per-language so switching languages never loses
  // what was written in the previous one.
  codes: Partial<Record<Language, string>>[];
  customInputs: string[];
  results: (ProblemResult | null)[];
  submissions: SubmissionRecord[][];
}

export interface CodingAssessmentState {
  session: ActiveSession | null;
}

const initialState: CodingAssessmentState = { session: null };

interface InitSessionPayload {
  testId: string;
  numericTestId: number;
  collegeSubjectMappingId?: number;
  secs: number;
  langs: Language[];
  codes: string[];
}

const slice = createSlice({
  name: 'codingAssessment',
  initialState,
  reducers: {
    initSession: (state, action: PayloadAction<InitSessionPayload>) => {
      const { testId, numericTestId, collegeSubjectMappingId, secs, langs, codes } = action.payload;
      state.session = {
        testId,
        numericTestId,
        collegeSubjectMappingId,
        secs,
        runningMode: null,
        autoSubmitted: false,
        langs,
        codes: codes.map((code, i) => ({ [langs[i]!]: code })),
        customInputs: codes.map(() => ''),
        results: codes.map(() => null),
        submissions: codes.map(() => []),
      };
    },
    clearSession: (state) => {
      state.session = null;
    },
    tick: (state) => {
      if (!state.session) return;
      state.session.secs = Math.max(0, state.session.secs - 1);
      if (state.session.secs === 0 && !state.session.autoSubmitted) {
        state.session.autoSubmitted = true;
      }
    },
    // Faculty "extend duration" over realtime — adds seconds to the live countdown
    // (a reducer, not a component-side `secs + extra` computation, so it's atomic
    // against the same-second `tick`).
    extendTimer: (state, action: PayloadAction<number>) => {
      if (state.session) state.session.secs = Math.max(0, state.session.secs + action.payload);
    },
    setRunning: (state, action: PayloadAction<'run' | 'submit' | 'custom' | null>) => {
      if (state.session) state.session.runningMode = action.payload;
    },
    setLang: (state, action: PayloadAction<{ pi: number; lang: Language }>) => {
      if (state.session) state.session.langs[action.payload.pi] = action.payload.lang;
    },
    setCode: (state, action: PayloadAction<{ pi: number; code: string }>) => {
      if (!state.session) return;
      const { pi, code } = action.payload;
      const lang = state.session.langs[pi];
      if (!lang) return;
      const perProblem = state.session.codes[pi] ?? {};
      perProblem[lang] = code;
      state.session.codes[pi] = perProblem;
    },
    setCustomInput: (state, action: PayloadAction<{ pi: number; input: string }>) => {
      if (state.session) state.session.customInputs[action.payload.pi] = action.payload.input;
    },
    // Restore "already submitted" from getSubmissionHistory (SGC-27). Applied ONLY when this
    // problem has no result yet: a result produced in THIS session carries live per-case detail
    // that the history rows don't, so it always wins. The check lives here rather than in the
    // screen so it reads the CURRENT state — the history fetch resolves asynchronously, and a
    // component-side check would be judging a snapshot taken before it started.
    restoreSubmitted: (state, action: PayloadAction<{ pi: number; result: ProblemResult }>) => {
      if (!state.session) return;
      if (state.session.results[action.payload.pi]) return;
      state.session.results[action.payload.pi] = action.payload.result;
    },
    setResult: (state, action: PayloadAction<{ pi: number; result: ProblemResult }>) => {
      if (state.session) state.session.results[action.payload.pi] = action.payload.result;
    },
    // Prior submissions loaded from getSubmissionHistory (SGC-16). APPENDED, never assigned:
    // the fetch is async, so a Submit that lands first must survive it — and since the server
    // list is newest-first and every in-session record is newer than all of them, "session
    // records, then server records" is already the right order for the panel.
    hydrateSubmissions: (
      state,
      action: PayloadAction<{ pi: number; subs: SubmissionRecord[] }>,
    ) => {
      if (!state.session) return;
      const { pi, subs } = action.payload;
      const existing = state.session.submissions[pi] ?? [];
      // Guard against a double-hydrate (a remount racing the same fetch) — the screen only
      // fetches once per problem, but ids make it cheap to be certain.
      const seen = new Set(existing.map((s) => s.id));
      state.session.submissions[pi] = [...existing, ...subs.filter((s) => !seen.has(s.id))];
    },
    // The server's list REPLACES ours, after a Run/Submit re-read (SGC-16). Replace, not
    // append: a server row is keyed on its numeric submission_id while an in-session record
    // keys on judge0's ticket, so the same submission is unrecognisable across the two and
    // appending would list it twice. The server is the record of what was actually stored.
    setSubmissions: (state, action: PayloadAction<{ pi: number; subs: SubmissionRecord[] }>) => {
      if (state.session) state.session.submissions[action.payload.pi] = action.payload.subs;
    },
    addSubmission: (state, action: PayloadAction<{ pi: number; sub: SubmissionRecord }>) => {
      if (state.session) {
        state.session.submissions[action.payload.pi] = [
          action.payload.sub,
          ...(state.session.submissions[action.payload.pi] ?? []),
        ];
      }
    },
  },
});

export const {
  initSession,
  clearSession,
  tick,
  extendTimer,
  setRunning,
  setLang,
  setCode,
  setCustomInput,
  setResult,
  restoreSubmitted,
  hydrateSubmissions,
  setSubmissions,
  addSubmission,
} = slice.actions;

export const codingAssessmentReducer = slice.reducer;

export const selectCodingAssessmentState = (state: RootState): CodingAssessmentState =>
  (state as unknown as { codingAssessment: CodingAssessmentState }).codingAssessment;
