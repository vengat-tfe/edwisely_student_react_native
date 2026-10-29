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
  /**
   * The LEGACY Python API root (with trailing slash) — what the legacy iOS app called
   * `pythonUrl`. Only the ported native features use it (Feedbacks: nativefeatures/ios/
   * feedbacks), authenticated with the token from `/auth/getLegacyToken`. Values are the
   * legacy app's `stagingPythonBaseUrl` / `proPythonBaseUrl` (Constants.swift:26/28).
   */
  legacyApiBaseUrl: string;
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
    apiBaseUrl: 'https://studenthackathon.edwisely.com',
    appEnvironment: 'test',
    legacyApiBaseUrl: 'https://stagingstudentpython.edwisely.com/',
    ...FRESHWORKS,
  },
  production: {
    apiBaseUrl: 'https://studentapp.edwisely.com/',
    appEnvironment: 'vapt',
    legacyApiBaseUrl: 'https://dbchangesstudent.edwisely.com/',
    ...FRESHWORKS,
  },
};

export const DEFAULT_APP_ENV: AppEnv = 'staging';

/**
 * Datadog (RUM + Logs + Trace + network tracking). ONE shared RUM app for BOTH Android and iOS —
 * split in the dashboard by the `@platform` global attribute / `@os.name` facet, not by credentials.
 * The client token is safe to embed. Consumed ONLY through the `@core/datadog` seam.
 *  - site US5 → dashboard at https://us5.datadoghq.com
 *  - the Datadog `env` is derived from APP_ENV in the seam ('production' → 'prod', else 'staging').
 *  - firstPartyHosts are SUFFIX matches against this app's OWN backends (confirmed by grep):
 *    `edwisely.com` covers the staging/prod REST APIs + the wss://socketcomm.edwisely.com socket;
 *    `execute-api.ap-south-1.amazonaws.com` covers every Lambda API-Gateway. (No lambda-url hosts
 *    exist in this codebase.) CDNs / Google / fonts / third-parties are deliberately excluded.
 */
export const DATADOG = {
  // applicationId: '07977082-df9f-411e-90bb-26c42caa1c19',
  // clientToken: 'pub2512bcbe5d0547fd111f4892f8f9d589',
  // clientToken: 'pub01fe742807495ee09d0cfde85a6c74c8', //Edwisely Student Mobile V2 - This is removed
  clientToken: 'pub6b69204fd67a16a3241939aa4936d88c', //Edwisely Student Mobile V2 - New one(given on 27/10/2026)
  applicationId: 'f9889d27-f46a-4115-93b5-7b1feb2cd875', //Edwisely Student Mobile V2
  site: 'US5',
  service: 'edwisely-student-mobile',
  firstPartyHosts: ['edwisely.com', 'execute-api.ap-south-1.amazonaws.com'],
  longTaskThresholdMs: 250,
  // Session Replay baseline sample rate (%), mirroring web production's `sessionReplaySampleRate: 1`.
  // Recording is driven from JS (see datadog.ddog.ts): this % of launches record from start, plus
  // sessions that hit an uncaught JS / app error record via the record-on-error hook (NETWORK/API
  // errors are intentionally NOT recorded — see the errorEventMapper note there).
  sessionReplaySampleRate: 1,
} as const;
