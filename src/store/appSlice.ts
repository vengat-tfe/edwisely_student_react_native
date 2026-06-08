/**
 * App-wide CLIENT state (Redux Toolkit) — NOT server data. Home for the things
 * the spec calls out: active brand + user settings. Server/API data never lives
 * here (that is TanStack Query's job).
 */
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import { env } from '@core/config/env';
import { defaultLanguage } from '@core/i18n';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface AppState {
  activeBrand: string;
  settings: {
    language: string;
    themePreference: ThemePreference;
  };
}

const initialState: AppState = {
  activeBrand: env.appBrand,
  settings: { language: defaultLanguage, themePreference: 'system' },
};

const appSlice = createSlice({
  name: 'app',
  initialState,
  reducers: {
    setLanguage: (state, action: PayloadAction<string>) => {
      state.settings.language = action.payload;
    },
    setThemePreference: (state, action: PayloadAction<ThemePreference>) => {
      state.settings.themePreference = action.payload;
    },
  },
});

export const { setLanguage, setThemePreference } = appSlice.actions;
export const appReducer = appSlice.reducer;
