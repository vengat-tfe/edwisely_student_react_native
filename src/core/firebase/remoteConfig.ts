import type { RemoteConfigWrapper } from './types';

// No-op stub returning defaults. Swap for @react-native-firebase/remote-config.
// NOTE: brand runtime config lives in flavorConfig (@brand). Remote Config is for
// server-pushed toggles only — keep that boundary when the real impl lands.
const defaults: Record<string, string | number | boolean> = {};

export const remoteConfigStub: RemoteConfigWrapper = {
  setDefaults: async (next) => {
    Object.assign(defaults, next);
  },
  fetchAndActivate: async () => false,
  getBoolean: (key) => Boolean(defaults[key] ?? false),
  getString: (key) => String(defaults[key] ?? ''),
  getNumber: (key) => Number(defaults[key] ?? 0),
};
