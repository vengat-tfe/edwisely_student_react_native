/**
 * Typed runtime environment. Single source of truth for "what brand am I and
 * what is my runtime config". Everything downstream (api base url, enabled
 * modules, theme, flags) reads from here — never from process.env scattered around.
 */
import Constants from 'expo-constants';

import { flavorConfig } from '@brand';
import {
  DEFAULT_APP_ENV,
  ENVIRONMENTS,
  type AppEnv,
  type EnvironmentConfig,
} from '@core/config/environments';
import type { FlavorConfig } from '@core/config/flavor';
import type { ModuleId } from '@core/module/types';

const isDev = typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production';

const appEnv = (Constants.expoConfig?.extra?.appEnv as AppEnv | undefined) ?? DEFAULT_APP_ENV;
const environment = ENVIRONMENTS[appEnv];

export interface Env {
  /** Brand id selected at build time (APP_BRAND). */
  appBrand: string;
  /** Active environment selected at build time (APP_ENV): 'staging' | 'production'. */
  appEnv: AppEnv;
  /** Full environment config (base URL + backend constants like appEnvironment). */
  environment: EnvironmentConfig;
  /** The full runtime flavor config (brand-level). */
  flavor: FlavorConfig;
  /** Convenience pointer to the REST API root (= environment.apiBaseUrl). */
  apiBaseUrl: string;
  /** College ids the active brand serves (= flavor.collegeIds). */
  collegeIds: number[];
  /** Freshdesk Help Center creds (= environment.freshdesk; empty → Help Center error state). */
  freshdesk: { domain: string; apiKey: string };
  /** Freshchat webchat widget ("Chat with us") — script src from the environment
   *  config, widget id from the brand flavor. Empty → the chat popup is hidden. */
  freshchat: { scriptSrc: string; widgetId: string };
  /** Is Google ML Kit face detection linked into THIS native binary?
   *  false only for `FACE_PROCTOR=0` builds (the iOS simulator path — the ML Kit pods have
   *  no arm64-simulator slice, so they're dropped in react-native.config.js). `@core/faceproctor`
   *  reads this to serve its no-op camera; nothing else should branch on it. */
  faceProctorEnabled: boolean;
  isDev: boolean;
}

export const env: Env = {
  appBrand: (Constants.expoConfig?.extra?.appBrand as string | undefined) ?? flavorConfig.brandId,
  appEnv,
  environment,
  flavor: flavorConfig,
  apiBaseUrl: environment.apiBaseUrl,
  collegeIds: flavorConfig.collegeIds,
  freshdesk: environment.freshdesk,
  freshchat: {
    scriptSrc: environment.freshchatScriptSrc,
    widgetId: flavorConfig.freshchat?.widgetId ?? '',
  },
  // Defaults to TRUE when the key is absent (older binaries / tests) — the real camera is
  // the normal path; only an explicit `false` from a FACE_PROCTOR=0 build disables it.
  faceProctorEnabled:
    (Constants.expoConfig?.extra?.faceProctorEnabled as boolean | undefined) ?? true,
  isDev,
};

export const isModuleEnabled = (id: ModuleId): boolean => flavorConfig.enabledModules.includes(id);

export const isFeatureEnabled = (flag: keyof FlavorConfig['featureFlags']): boolean =>
  Boolean(flavorConfig.featureFlags[flag]);

/**
 * Pick a value for the CURRENT environment. Lets a module declare its OWN
 * (env-aware) base URL locally instead of bloating environments.ts:
 *   const base = pickByEnv({ staging: '...', production: '...' });
 */
export const pickByEnv = <T>(byEnv: Record<AppEnv, T>): T => byEnv[appEnv];
