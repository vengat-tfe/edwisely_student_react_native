/**
 * Central logger seam. No-op in production builds; routes to console in dev.
 * The ErrorBoundary and api error path call `logger.error` — later this also
 * forwards to firebase.crashlytics without touching callers.
 */
import { firebase } from '@core/firebase';

type LogArgs = readonly unknown[];

const isDev = typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production';

/**
 * Pretty-print a value for the Metro console. Objects are JSON-stringified with
 * indentation; very large payloads are truncated so a single response can't flood
 * the log. Non-serializable values fall back to their raw form.
 */
// Generous cap so full API request/response bodies print in dev; still guards
// against a pathological multi-MB payload flooding the console.
const MAX_BODY_CHARS = 100_000;
const formatBody = (value: unknown): string => {
  if (value === undefined) return '(none)';
  if (typeof value === 'string') {
    return value.length > MAX_BODY_CHARS ? `${value.slice(0, MAX_BODY_CHARS)}… (truncated)` : value;
  }
  try {
    const json = JSON.stringify(value, null, 2);
    if (json === undefined) return String(value);
    return json.length > MAX_BODY_CHARS ? `${json.slice(0, MAX_BODY_CHARS)}… (truncated)` : json;
  } catch {
    return String(value);
  }
};

export const logger = {
  debug: (...args: LogArgs): void => {
    if (isDev) console.log('[debug]', ...args);
  },
  info: (...args: LogArgs): void => {
    if (isDev) console.info('[info]', ...args);
  },
  warn: (...args: LogArgs): void => {
    if (isDev) console.warn('[warn]', ...args);
  },
  error: (error: unknown, context?: Record<string, unknown>): void => {
    if (isDev) console.error('[error]', error, context ?? '');
    // Crashlytics seam (no-op until the real SDK is wired in Phase C swap).
    if (error instanceof Error) firebase.crashlytics.recordError(error, context);
  },
  /**
   * Dev-only API channel. `title` is the one-line headline (method + url + status);
   * `fields` are labelled blocks (headers, params, body) pretty-printed below it.
   * Printed EXPANDED as a single console entry so request AND response (with their
   * bodies) are always fully visible in Metro — never collapsed/hidden.
   */
  api: (title: string, fields?: Record<string, unknown>): void => {
    if (!isDev) return;
    const lines = [`[api] ${title}`];
    if (fields) {
      for (const [label, value] of Object.entries(fields)) {
        if (value === undefined) continue;
        lines.push(`  ${label}: ${formatBody(value)}`);
      }
    }
    console.log(lines.join('\n'));
  },
};

export type Logger = typeof logger;
