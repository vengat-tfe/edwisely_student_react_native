import { useCallback } from 'react';

import { queryClient } from '@core/api';
import { clearFeatureFlags } from '@core/hooks';
import { clearPushSync } from '@core/push';
import { tokenStorage } from '@core/storage';
import { logger } from '@core/utils';
import { useAppDispatch } from '@store/hooks';

import { authApi } from '../services/authApi';
import { persistedSession } from '../session';
import { authLoggedOut } from '../store/slice';

/** Calls the logout API (best-effort), then clears token + cached profile + server
 *  cache and drops the Redux session. Local cleanup always runs, even if the API
 *  call fails (so the user is never stuck "logged in"). */
export const useLogout = (): (() => Promise<void>) => {
  const dispatch = useAppDispatch();

  return useCallback(async () => {
    try {
      await authApi.logout();
    } catch (error) {
      logger.info('[logout] API failed; clearing local session anyway', error);
    }
    await tokenStorage.clearTokens();
    persistedSession.clear();
    queryClient.clear();
    clearFeatureFlags(); // drop runtime feature mirrors so they can't leak into the next login
    clearPushSync(); // next login re-registers the device for FCM (addPushDevice)
    dispatch(authLoggedOut());
  }, [dispatch]);
};
