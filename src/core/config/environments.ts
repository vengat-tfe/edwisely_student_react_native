/**
 * ENVIRONMENT config — keyed by APP_ENV, NOT by brand. Base URLs and any
 * backend-specific constants live here (one source of truth). Selected at build
 * time via APP_ENV (see app.config.ts / eas.json). Brand and environment are
 * independent axes: e.g. edwisely + staging, edwisely + production.
 */
export type AppEnv = 'staging' | 'production';

/** The string the Lambda APIs expect (note: differs from the env name). */
export type LambdaEnv = 'test' | 'prod' | 'vapt';

export interface EnvironmentConfig {
  /** REST API root for @core/api. */
  apiBaseUrl: string;
  /** Sent to / used by the Lambda APIs to pick their environment. */
  appEnvironment: LambdaEnv;
  /** Freshdesk Help Center (tickets). Domain has no https:// prefix; the API key
   *  ships in the bundle (direct-from-app). Empty → Help Center error state. */
  freshdesk: { domain: string; apiKey: string };
  /** Freshchat "Chat with us" loader src (fw-cdn embed, no https:// needed).
   *  The widget ID is BRAND config — see brands/<id>/flavor.config.ts. */
  freshchatScriptSrc: string;
  // Add more per-environment constants here as needed (timeouts, keys, etc.).
}

/** Freshworks (Freshdesk + Freshchat) — one account serves every environment.
 *  Committed on purpose (team decision, 2026-07) so any clone builds with the
 *  Help Center + chat working, no .env needed. ROTATE the API key after
 *  validation (it was shared in plaintext). */
const FRESHWORKS = {
  freshdesk: { domain: 'edwisely-care.freshdesk.com', apiKey: 'JDbLKIUXe8OjR0Fz7Z' },
  freshchatScriptSrc: '//in.fw-cdn.com/31975866/1041201.js',
};

export const ENVIRONMENTS: Record<AppEnv, EnvironmentConfig> = {
  staging: {
    // TEMPORARY local testing override — points at a Flask dev server running on
    // this machine (10.0.2.2 = host loopback from the Android emulator's view).
    // REVERT to 'https://studenthackathon.edwisely.com' before committing.
    apiBaseUrl: 'http://10.0.2.2:5057',
    appEnvironment: 'test',
    ...FRESHWORKS,
  },
  production: {
    // TODO: point at the real student production host when available — staging and
    // production currently share the same backend.
    apiBaseUrl: 'https://studentapp.edwisely.com/',
    appEnvironment: 'vapt',
    ...FRESHWORKS,
  },
};

export const DEFAULT_APP_ENV: AppEnv = 'staging';
