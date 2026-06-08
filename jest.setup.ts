/* eslint-disable @typescript-eslint/no-empty-function */
import '@testing-library/react-native/extend-expect';

// MMKV is native; mock it so unit tests run on the JS-only Jest runtime.
jest.mock('react-native-mmkv', () => {
  const store = new Map<string, string | number | boolean>();
  return {
    MMKV: jest.fn().mockImplementation(() => ({
      set: (k: string, v: string | number | boolean) => store.set(k, v),
      getString: (k: string) => (store.has(k) ? String(store.get(k)) : undefined),
      getNumber: (k: string) => Number(store.get(k) ?? 0),
      getBoolean: (k: string) => Boolean(store.get(k)),
      delete: (k: string) => store.delete(k),
      clearAll: () => store.clear(),
      contains: (k: string) => store.has(k),
    })),
  };
});

jest.mock('expo-secure-store', () => {
  const secure = new Map<string, string>();
  return {
    setItemAsync: jest.fn(async (k: string, v: string) => void secure.set(k, v)),
    getItemAsync: jest.fn(async (k: string) => secure.get(k) ?? null),
    deleteItemAsync: jest.fn(async (k: string) => void secure.delete(k)),
  };
});
