/**
 * General-purpose synchronous storage (MMKV). For NON-secret data: cache,
 * settings, flags. Tokens go to secureStorage instead. Modules use this via
 * @core/storage — raw react-native-mmkv is ESLint-banned in modules.
 */
import { MMKV, useMMKVBoolean } from 'react-native-mmkv';

const mmkv = new MMKV({ id: 'edwisely.app' });

/** Reactive read of a boolean flag — re-renders the caller when the stored value changes
 *  (used by useFeature so a mid-session flag update propagates). undefined = key not set. */
export const useStoredBoolean = (key: string): boolean | undefined => useMMKVBoolean(key, mmkv)[0];

export const storage = {
  setString: (key: string, value: string): void => mmkv.set(key, value),
  getString: (key: string): string | undefined => mmkv.getString(key),

  setBoolean: (key: string, value: boolean): void => mmkv.set(key, value),
  getBoolean: (key: string): boolean | undefined => mmkv.getBoolean(key),

  setNumber: (key: string, value: number): void => mmkv.set(key, value),
  getNumber: (key: string): number | undefined => mmkv.getNumber(key),

  setObject: <T>(key: string, value: T): void => mmkv.set(key, JSON.stringify(value)),
  getObject: <T>(key: string): T | undefined => {
    const raw = mmkv.getString(key);
    if (raw === undefined) return undefined;
    return JSON.parse(raw) as T;
  },

  remove: (key: string): void => mmkv.delete(key),
  clearAll: (): void => mmkv.clearAll(),
  contains: (key: string): boolean => mmkv.contains(key),
};

export type Storage = typeof storage;
