// Session establishment after a successful auth call. `useEstablishSession`
// persists the access + csrf tokens and the profile, then flips the Redux session
// (the RootNavigator swaps to the dashboard). `useFakeLogin` keeps the SSO buttons
// working with no backend.
import { useCallback } from 'react';

import { ApiError } from '@core/api';
import { env } from '@core/config/env';
import { tokenStorage } from '@core/storage';
import { logger } from '@core/utils';
import { useAppDispatch } from '@store/hooks';

import { persistedSession } from '../session';
import { authApi } from '../services/authApi';
import { authLoggedIn } from '../store/slice';
import type { LoginMeta, ProfileData } from '../types';

export interface SessionInput {
  token: string;
  csrfToken?: string;
  profile: ProfileData;
  /** Fetch the full profile (getProfile) after auth and store it (default true).
   *  The fake SSO login has no backend, so it passes false. */
  hydrate?: boolean;
}

export const useEstablishSession = (): ((input: SessionInput) => Promise<void>) => {
  const dispatch = useAppDispatch();

  return useCallback(
    async ({ token, csrfToken, profile, hydrate = true }: SessionInput) => {
      logger.info('[login] establishing session for', profile.name || profile.roll_number);
      await tokenStorage.setTokens({ accessToken: token, csrfToken });
      // Now authenticated → pull the FULL profile (name/dept/section/semester/college/…)
      // via /user/v3/getProfile and store it for app-wide use. Best-effort: keep the
      // login-response data if the fetch fails (offline/error).
      let full = profile;
      if (hydrate) {
        try {
          const fetched = await authApi.getProfile();
          full = {
            ...profile,
            ...fetched,
            user_id: fetched.user_id || profile.user_id,
            name: fetched.name || profile.name,
            roll_number: fetched.roll_number || profile.roll_number,
          };
          logger.info('[login] getProfile ok ->', full.name, full.department, full.section);
        } catch (error) {
          logger.info(
            '[login] getProfile failed; using login data',
            error instanceof ApiError ? error.kind : error,
          );
        }
      }
      const meta: LoginMeta = { collegeId: env.collegeIds[0] ?? 0, roleId: 0 };
      persistedSession.set(full, meta);
      dispatch(authLoggedIn({ profile: full, meta }));
    },
    [dispatch],
  );
};

/** Fake SSO login (no backend yet) — establishes a session with placeholder data. */
export const useFakeLogin = (): (() => Promise<void>) => {
  const establish = useEstablishSession();
  return useCallback(
    () =>
      establish({
        token: 'student-fake-token',
        profile: { user_id: 0, name: 'Student', roll_number: '' },
        hydrate: false, // no backend for the fake SSO path
      }),
    [establish],
  );
};
