/**
 * ENVIRONMENT config — keyed by APP_ENV, NOT by brand. Base URLs and any
 * backend-specific constants live here (one source of truth). Selected at build
 * time via APP_ENV (see app.config.ts / eas.json). Brand and environment are
 * independent axes: e.g. edwisely + staging, edwisely + production.
 */
export type AppEnv = 'staging' | 'production';

/** The string the Lambda APIs expect (note: differs from the env name). */
export type LambdaEnv = 'test' | 'prod';

export interface EnvironmentConfig {
  /** REST API root for @core/api. */
  apiBaseUrl: string;
  /** Sent to / used by the Lambda APIs to pick their environment. */
  appEnvironment: LambdaEnv;
  // Add more per-environment constants here as needed (timeouts, keys, etc.).
}

export const ENVIRONMENTS: Record<AppEnv, EnvironmentConfig> = {
  staging: {
    apiBaseUrl: 'https://studenthackathon.edwisely.com',
    appEnvironment: 'test',
  },
  production: {
    // TODO: point at the real student production host when available — staging and
    // production currently share the same backend.
    apiBaseUrl: 'https://studenthackathon.edwisely.com',
    appEnvironment: 'prod',
  },
};

export const DEFAULT_APP_ENV: AppEnv = 'staging';
