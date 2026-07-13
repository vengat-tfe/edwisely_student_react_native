// Module CLIENT state only (UI selections, local flags). Server data stays in
// TanStack Query. The slice name MUST be unique across modules.
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import type { RootState } from '@store/hooks';

export interface VideoassessmentState {
  selectedId: string | null;
}

const initialState: VideoassessmentState = { selectedId: null };

const slice = createSlice({
  name: 'videoassessment',
  initialState,
  reducers: {
    select: (state, action: PayloadAction<string | null>) => {
      state.selectedId = action.payload;
    },
  },
});

export const { select } = slice.actions;
export const videoassessmentReducer = slice.reducer;

// Localized typed selector: this module's slice is present whenever it is mounted.
export const selectVideoassessmentState = (state: RootState): VideoassessmentState =>
  (state as unknown as { videoassessment: VideoassessmentState }).videoassessment;
