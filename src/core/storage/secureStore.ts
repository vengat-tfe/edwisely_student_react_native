/**
 * Secure, async storage (expo-secure-store) for SECRETS only — auth tokens.
 * Exposes a generic wrapper plus a typed tokenStorage used by the api refresh flow.
 */
import * as SecureStore from 'expo-secure-store';

import { logger } from '@core/utils/logger';

export const secureStorage = {
  setItem: async (key: string, value: string): Promise<void> => {
    await SecureStore.setItemAsync(key, value);
  },
  getItem: (key: string): Promise<string | null> => SecureStore.getItemAsync(key),
  removeItem: async (key: string): Promise<void> => {
    await SecureStore.deleteItemAsync(key);
  },
};

export interface AuthTokens {
  accessToken: string;
  /** Optional — this backend issues a single token today. Slot kept for when
   *  a refresh token is added later (the api refresh flow activates automatically). */
  refreshToken?: string;
  /** CSRF token paired with the access token; sent as X-CSRF-Token on authed
   *  requests + the /auth/v2/refresh and /auth/v2/logout calls. */
  csrfToken?: string;
}

const ACCESS_KEY = 'auth.accessToken';
const REFRESH_KEY = 'auth.refreshToken';
const CSRF_KEY = 'auth.csrfToken';

export const tokenStorage = {
  getTokens: async (): Promise<AuthTokens | null> => {
    try {
      const [accessToken, refreshToken, csrfToken] = await Promise.all([
        secureStorage.getItem(ACCESS_KEY),
        secureStorage.getItem(REFRESH_KEY),
        secureStorage.getItem(CSRF_KEY),
      ]);
      if (accessToken === null) return null; // refresh + csrf tokens are optional
      return {
        accessToken,
        refreshToken: refreshToken ?? undefined,
        csrfToken: csrfToken ?? undefined,
      };
    } catch (error) {
      logger.error(error, { scope: 'tokenStorage.getTokens' });
      return null;
    }
  },
  setTokens: async (tokens: AuthTokens): Promise<void> => {
    const writes = [secureStorage.setItem(ACCESS_KEY, tokens.accessToken)];
    writes.push(
      tokens.refreshToken
        ? secureStorage.setItem(REFRESH_KEY, tokens.refreshToken)
        : secureStorage.removeItem(REFRESH_KEY),
    );
    writes.push(
      tokens.csrfToken
        ? secureStorage.setItem(CSRF_KEY, tokens.csrfToken)
        : secureStorage.removeItem(CSRF_KEY),
    );
    await Promise.all(writes);
  },
  clearTokens: async (): Promise<void> => {
    await Promise.all([
      secureStorage.removeItem(ACCESS_KEY),
      secureStorage.removeItem(REFRESH_KEY),
      secureStorage.removeItem(CSRF_KEY),
    ]);
  },
};
