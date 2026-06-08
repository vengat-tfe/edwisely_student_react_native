import { configureStore } from '@reduxjs/toolkit';

import { rootReducer } from './rootReducer';

export const store = configureStore({
  reducer: rootReducer,
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export { setLanguage, setThemePreference } from './appSlice';
export type { AppState, ThemePreference } from './appSlice';
export { useAppDispatch, useAppSelector } from './hooks';
