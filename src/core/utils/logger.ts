/**
 * Central logger seam. Console output is dev-only; `error`/`warn` ALSO forward to Datadog (a Log,
 * plus a RUM error for `error` so the session is flagged errored). `info`/`debug` stay dev-console
 * only. Crashlytics still tracks only fatal crashes + ANRs (automatic). The Datadog forward no-ops
 * until a rebuilt binary contains the native SDK and never throws (the @core/datadog seam swallows).
 */
import { datadog } from '@core/datadog';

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

// Join a variadic log call into one message string for Datadog (strings as-is, objects pretty).
const toMessage = (args: LogArgs): string =>
  args.map((a) => (typeof a === 'string' ? a : formatBody(a))).join(' ');

export const logger = {
  debug: (...args: LogArgs): void => {
    if (isDev) console.log('[debug]', ...args);
  },
  info: (...args: LogArgs): void => {
    if (isDev) console.info('[info]', ...args);
  },
  warn: (...args: LogArgs): void => {
    if (isDev) console.warn('[warn]', ...args);
    // Forward to Datadog Logs (dev/prod alike — no-op until the native SDK is in the binary).
    datadog.logs.warn(toMessage(args));
  },
  error: (error: unknown, context?: Record<string, unknown>): void => {
    if (isDev) console.error('[error]', error, context ?? '');
    // Forward to Datadog: a Log (searchable in Logs Explorer) AND a RUM error (flags the session
    // as errored). Both no-op until the rebuilt binary contains the native SDK.
    const message = error instanceof Error ? error.message : String(error);
    datadog.logs.error(message, {
      error_kind: error instanceof Error ? error.name : typeof error,
      ...(error instanceof Error && error.stack ? { error_stack: error.stack } : {}),
      ...(context ?? {}),
    });
    datadog.rum.addError(message, error, context);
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
