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
    // Faculty "set end time" over realtime, when the backend sends the student's
    // new ABSOLUTE remaining seconds directly rather than a delta.
    setRemainingSecs: (state, action: PayloadAction<number>) => {
      if (state.session) state.session.secs = Math.max(0, action.payload);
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
    setResult: (state, action: PayloadAction<{ pi: number; result: ProblemResult }>) => {
      if (state.session) state.session.results[action.payload.pi] = action.payload.result;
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
  setRemainingSecs,
  setRunning,
  setLang,
  setCode,
  setCustomInput,
  setResult,
  addSubmission,
} = slice.actions;

export const codingAssessmentReducer = slice.reducer;

export const selectCodingAssessmentState = (state: RootState): CodingAssessmentState =>
  (state as unknown as { codingAssessment: CodingAssessmentState }).codingAssessment;
