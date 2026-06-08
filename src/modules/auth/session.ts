// Non-secret profile/meta cache (MMKV) for instant cold-start restore.
// The token is the only secret -> it lives in secure storage (tokenStorage).
import { storage } from '@core/storage';

import type { LoginMeta, ProfileData } from './types';

const PROFILE_KEY = 'auth.profile';
const META_KEY = 'auth.meta';

export const persistedSession = {
  getProfile: (): ProfileData | null => storage.getObject<ProfileData>(PROFILE_KEY) ?? null,
  getMeta: (): LoginMeta | null => storage.getObject<LoginMeta>(META_KEY) ?? null,
  set: (profile: ProfileData, meta: LoginMeta | null): void => {
    storage.setObject(PROFILE_KEY, profile);
    if (meta) storage.setObject(META_KEY, meta);
  },
  clear: (): void => {
    storage.remove(PROFILE_KEY);
    storage.remove(META_KEY);
  },
};
