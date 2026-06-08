// Session establishment after a successful auth call. `useEstablishSession`
// persists the access + csrf tokens and the profile, then flips the Redux session
// (the RootNavigator swaps to the dashboard). `useFakeLogin` keeps the SSO buttons
// working with no backend.
import { useCallback } from 'react';

import { env } from '@core/config/env';
import { tokenStorage } from '@core/storage';
import { logger } from '@core/utils';
import { useAppDispatch } from '@store/hooks';

import { persistedSession } from '../session';
import { authLoggedIn } from '../store/slice';
import type { LoginMeta, ProfileData } from '../types';

export interface SessionInput {
  token: string;
  csrfToken?: string;
  profile: ProfileData;
}

export const useEstablishSession = (): ((input: SessionInput) => Promise<void>) => {
  const dispatch = useAppDispatch();

  return useCallback(
    async ({ token, csrfToken, profile }: SessionInput) => {
      logger.info('[login] establishing session for', profile.name || profile.roll_number);
      await tokenStorage.setTokens({ accessToken: token, csrfToken });
      const meta: LoginMeta = { collegeId: env.collegeIds[0] ?? 0, roleId: 0 };
      persistedSession.set(profile, meta);
      dispatch(authLoggedIn({ profile, meta }));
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
      }),
    [establish],
  );
};
