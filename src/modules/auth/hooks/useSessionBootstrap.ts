// Cold-start session restore:
//   token? -> getProfile -> authenticated (store fresh profile)
//   getProfile auth-fails -> clear + guest (token invalid/expired)
//   getProfile network-fails -> fall back to cached profile (offline), else guest
//   no token -> guest
// RootNavigator shows the Splash while status is 'unknown'.
import { useEffect } from 'react';

import { ApiError } from '@core/api';
import { tokenStorage } from '@core/storage';
import { logger } from '@core/utils';
import { useAppDispatch, useAppSelector } from '@store/hooks';

import { authApi } from '../services/authApi';
import { persistedSession } from '../session';
import { authLoggedIn, authLoggedOut, selectAuthStatus } from '../store/slice';

export const useSessionBootstrap = (): { isRestoring: boolean } => {
  const dispatch = useAppDispatch();
  const status = useAppSelector(selectAuthStatus);

  useEffect(() => {
    let active = true;
    void (async () => {
      logger.info('[bootstrap] start: reading token');
      const tokens = await tokenStorage.getTokens().catch(() => null);
      logger.info('[bootstrap] token present?', Boolean(tokens?.accessToken));
      if (!tokens) {
        if (active) dispatch(authLoggedOut());
        logger.info('[bootstrap] no token -> guest (show Login)');
        return;
      }
      try {
        logger.info('[bootstrap] calling getProfile');
        const profile = await authApi.getProfile();
        if (!active) return;
        const meta = persistedSession.getMeta();
        persistedSession.set(profile, meta);
        dispatch(authLoggedIn({ profile, meta }));
        logger.info('[bootstrap] getProfile ok -> authenticated');
      } catch (error) {
        if (!active) return;
        logger.info(
          '[bootstrap] getProfile failed',
          error instanceof ApiError ? error.kind : error,
        );
        const offline =
          error instanceof ApiError && (error.kind === 'network' || error.kind === 'timeout');
        const cached = persistedSession.getProfile();
        if (offline && cached) {
          dispatch(authLoggedIn({ profile: cached, meta: persistedSession.getMeta() }));
        } else {
          await tokenStorage.clearTokens();
          persistedSession.clear();
          dispatch(authLoggedOut());
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [dispatch]);

  return { isRestoring: status === 'unknown' };
};
