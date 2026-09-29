// Module CLIENT state only. Server data (categories/questions/details/history/
// recent/leaderboard) lives in TanStack Query — never here. Run/Submit one-shot
// judge results are cached here (keyed by question_id) because they have no GET to
// re-fetch and the result screens are separate routes from the editor.
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import type { RootState } from '@store/hooks';

import type { Difficulty, RunResult, SubmitResult } from '../types';

export type TrackSort = 'default' | 'accHigh' | 'accLow';
export type LeaderboardScope = 'Global' | 'Section' | 'Weekly';
/** Explore-screen filter pill (browse the category catalogue by type). */
export type ExplorePill = 'all' | 'difficulty' | 'language' | 'interview' | 'company' | 'topic';

export interface GoCodeState {
  /** question_id → selected Sphere Engine compiler id (se_language_id). */
  languageByQuestion: Record<number, number>;
  /**
   * question_id → se_language_id → editor source draft (survives navigation).
   *
   * GC_039 — keyed by LANGUAGE as well as question. A single draft per question meant
   * switching language carried the old language's code into the new editor (C++ source in a C
   * editor); now each language keeps its own work, and a language you haven't opened yet has
   * no entry, so it starts from that language's template.
   */
  draftByQuestion: Record<number, Record<number, string>>;
  /** question_id → epoch ms when editing began (for time_spent). */
  editorStartedAt: Record<number, number>;
  trackSort: TrackSort;
  trackDiffFilter: Difficulty[];
  explorePill: ExplorePill;
  leaderboardScope: LeaderboardScope;
  /** question_id → highest revealed hint tier. */
  hintsRevealed: Record<number, number>;
  runResultByQuestion: Record<number, RunResult | null>;
  submitResultByQuestion: Record<number, SubmitResult | null>;
  wizard: { goal: string | null; topics: string[] };
}

const initialState: GoCodeState = {
  languageByQuestion: {},
  draftByQuestion: {},
  editorStartedAt: {},
  trackSort: 'default',
  trackDiffFilter: [],
  explorePill: 'all',
  leaderboardScope: 'Global',
  hintsRevealed: {},
  runResultByQuestion: {},
  submitResultByQuestion: {},
  wizard: { goal: null, topics: [] },
};

const gocodeSlice = createSlice({
  name: 'gocode',
  initialState,
  reducers: {
    setLanguage: (state, action: PayloadAction<{ questionId: number; seLanguageId: number }>) => {
      state.languageByQuestion[action.payload.questionId] = action.payload.seLanguageId;
    },
    setDraft: (
      state,
      action: PayloadAction<{ questionId: number; seLanguageId: number; source: string }>,
    ) => {
      const perLanguage = state.draftByQuestion[action.payload.questionId] ?? {};
      perLanguage[action.payload.seLanguageId] = action.payload.source;
      state.draftByQuestion[action.payload.questionId] = perLanguage;
    },
    markEditorStarted: (state, action: PayloadAction<{ questionId: number; at: number }>) => {
      if (!state.editorStartedAt[action.payload.questionId]) {
        state.editorStartedAt[action.payload.questionId] = action.payload.at;
      }
    },
    setTrackSort: (state, action: PayloadAction<TrackSort>) => {
      state.trackSort = action.payload;
    },
    setExplorePill: (state, action: PayloadAction<ExplorePill>) => {
      state.explorePill = action.payload;
    },
    toggleTrackDiff: (state, action: PayloadAction<Difficulty>) => {
      const i = state.trackDiffFilter.indexOf(action.payload);
      if (i >= 0) state.trackDiffFilter.splice(i, 1);
      else state.trackDiffFilter.push(action.payload);
    },
    resetTrackFilters: (state) => {
      state.trackSort = 'default';
      state.trackDiffFilter = [];
    },
    setLeaderboardScope: (state, action: PayloadAction<LeaderboardScope>) => {
      state.leaderboardScope = action.payload;
    },
    revealHint: (state, action: PayloadAction<{ questionId: number; tier: number }>) => {
      const cur = state.hintsRevealed[action.payload.questionId] ?? 0;
      state.hintsRevealed[action.payload.questionId] = Math.max(cur, action.payload.tier);
    },
    setRunResult: (state, action: PayloadAction<{ questionId: number; result: RunResult }>) => {
      state.runResultByQuestion[action.payload.questionId] = action.payload.result;
    },
    setSubmitResult: (
      state,
      action: PayloadAction<{ questionId: number; result: SubmitResult }>,
    ) => {
      state.submitResultByQuestion[action.payload.questionId] = action.payload.result;
    },
    setWizardGoal: (state, action: PayloadAction<string>) => {
      state.wizard.goal = action.payload;
    },
    toggleWizardTopic: (state, action: PayloadAction<string>) => {
      const i = state.wizard.topics.indexOf(action.payload);
      if (i >= 0) state.wizard.topics.splice(i, 1);
      else state.wizard.topics.push(action.payload);
    },
    resetWizard: (state) => {
      state.wizard = { goal: null, topics: [] };
    },
  },
});

export const {
  setLanguage,
  setDraft,
  markEditorStarted,
  setTrackSort,
  setExplorePill,
  toggleTrackDiff,
  resetTrackFilters,
  setLeaderboardScope,
  revealHint,
  setRunResult,
  setSubmitResult,
  setWizardGoal,
  toggleWizardTopic,
  resetWizard,
} = gocodeSlice.actions;

export const gocodeReducer = gocodeSlice.reducer;

const slice = (state: RootState): GoCodeState =>
  (state as unknown as { gocode: GoCodeState }).gocode;

export const selectGoCodeState = slice;
export const selectQuestionLanguage =
  (questionId: number) =>
  (state: RootState): number | undefined =>
    slice(state).languageByQuestion[questionId];
export const selectDraft =
  (questionId: number, seLanguageId: number | undefined) =>
  (state: RootState): string | undefined =>
    seLanguageId == null ? undefined : slice(state).draftByQuestion[questionId]?.[seLanguageId];
export const selectRunResult =
  (questionId: number) =>
  (state: RootState): RunResult | null =>
    slice(state).runResultByQuestion[questionId] ?? null;
export const selectSubmitResult =
  (questionId: number) =>
  (state: RootState): SubmitResult | null =>
    slice(state).submitResultByQuestion[questionId] ?? null;
