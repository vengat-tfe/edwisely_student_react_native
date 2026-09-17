// Cold-start session restore:
//   token? -> getProfile -> authenticated (store fresh profile)
//   getProfile auth-fails -> clear + guest (token invalid/expired)
//   getProfile network-fails -> fall back to cached profile (offline), else guest
//   no token -> guest
// RootNavigator shows the Splash while status is 'unknown'.
//
// INVARIANT (auth flows never cache): profile is ALWAYS fetched fresh on launch — the
// stored (MMKV) profile is an OFFLINE-ONLY fallback and is NEVER served while online. Don't
// add a staleTime/optimistic-cached-render path here. If auth reads ever move to React Query,
// use staleTime:0 + gcTime:0 + refetchOnReconnect:false (see [[auth-no-cache]]).
import { useEffect } from 'react';

import { ApiError } from '@core/api';
import { clearFeatureFlags } from '@core/hooks';
import { clearPushSync } from '@core/push';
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
        const fetched = await authApi.getProfile();
        if (!active) return;
        const meta = persistedSession.getMeta();
        // getProfile may omit user_id — keep the one captured at login so it isn't
        // clobbered to 0 on restart (used e.g. as student_id in case-study selection).
        const cachedUid = persistedSession.getProfile()?.user_id ?? 0;
        const profile = { ...fetched, user_id: fetched.user_id || cachedUid };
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
          clearFeatureFlags(); // same cleanup as an explicit logout — no cross-session flag leak
          clearPushSync();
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
