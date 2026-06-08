// Auth SESSION = app-wide client state -> Redux (not Query). The token lives in
// secure storage; this slice holds the in-memory profile/session for UI + guards.
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import type { RootState } from '@store/hooks';

import type { AuthState, LoginMeta, ProfileData } from '../types';

const initialState: AuthState = { status: 'unknown', profile: null, meta: null };

interface SessionPayload {
  profile: ProfileData;
  meta: LoginMeta | null;
}

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    authLoggedIn: (state, action: PayloadAction<SessionPayload>) => {
      state.status = 'authenticated';
      state.profile = action.payload.profile;
      state.meta = action.payload.meta;
    },
    authLoggedOut: (state) => {
      state.status = 'guest';
      state.profile = null;
      state.meta = null;
    },
  },
});

export const { authLoggedIn, authLoggedOut } = authSlice.actions;
export const authReducer = authSlice.reducer;

// Localized typed selectors (auth slice is present whenever the module is mounted).
const selectSlice = (state: RootState): AuthState => (state as unknown as { auth: AuthState }).auth;
export const selectIsAuthenticated = (state: RootState): boolean =>
  selectSlice(state).status === 'authenticated';
export const selectAuthProfile = (state: RootState): ProfileData | null =>
  selectSlice(state).profile;
export const selectAuthMeta = (state: RootState): LoginMeta | null => selectSlice(state).meta;
export const selectAuthStatus = (state: RootState) => selectSlice(state).status;
export const selectDisplayName = (state: RootState): string =>
  selectSlice(state).profile?.name?.trim() ?? '';
