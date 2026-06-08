// Module CLIENT state only (a UI selection). Server data is never stored here.
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import type { RootState } from '@store/hooks';

export interface SampleState {
  lastViewedId: string | null;
}

const initialState: SampleState = { lastViewedId: null };

const sampleSlice = createSlice({
  name: 'sample',
  initialState,
  reducers: {
    setLastViewed: (state, action: PayloadAction<string | null>) => {
      state.lastViewedId = action.payload;
    },
  },
});

export const { setLastViewed } = sampleSlice.actions;
export const sampleReducer = sampleSlice.reducer;

export const selectLastViewedSample = (state: RootState): string | null =>
  (state as unknown as { sample: SampleState }).sample.lastViewedId;
