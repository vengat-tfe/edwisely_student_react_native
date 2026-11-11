// Datadog seam — the ONE import surface for all Datadog (RUM + Logs + Trace + network tracking).
// Modules call `datadog` from '@core/datadog'; they NEVER import '@datadog/mobile-react-native'
// (ESLint-banned in src/modules). Two impls swap behind this interface: the LIVE one
// (datadog.ddog.ts — lazy-requires the native SDK, no-ops when it isn't in the binary) and a full
// NO-OP (datadog.ts). Telemetry must never crash the app, so every method is failure-tolerant.
import type { AppStateStatus } from 'react-native';

export interface DatadogUser {
  /** REQUIRED by the SDK — the stable user id (String(user_id)). */
  id: string;
  name?: string;
  email?: string;
  /** Extra, non-PII-sensitive user context (user_type, college/semester ids, …). */
  extraInfo?: Record<string, unknown>;
}

/** RUM surface — user identity, global attributes, custom errors + actions. */
export interface DatadogRum {
  setUser(user: DatadogUser | null): void;
  addAttribute(key: string, value: unknown): void;
  addError(message: string, error?: unknown, context?: Record<string, unknown>): void;
  addAction(name: string, context?: Record<string, unknown>): void;
}

/**
 * Manual RUM view tracking that splits FOREGROUND from BACKGROUND time — mirrors the web app
 * (`edwisely-student-frontend` src/lib/datadog.ts). Automatic nav tracking is NOT used; the seam
 * starts every view itself so one Datadog query works across web + mobile.
 *
 * Model: a VISIT is one navigation to a screen. Each navigation starts a new view (new `visit_id`).
 * When the app goes to the background the screen view ends and a view literally named `background`
 * starts (same `visit_id`); when it returns, the screen view restarts as a fresh segment of that
 * same visit. So screen views hold only foreground time; background time is parked under
 * `background`. Starting a view auto-stops the previous one (Datadog RN SDK), so there is never
 * more than one active view.
 */
export interface DatadogViews {
  /** Call on NavigationContainer `onReady` and every `onStateChange`, with the focused route
   *  (`navigationRef.getCurrentRoute()`). Starts a new manual view (new visit) only when the
   *  focused route KEY changes; same instance / background-and-back is NOT a new visit. */
  onScreenChange(
    route: { key: string; name: string; params?: Record<string, unknown> } | null | undefined,
  ): void;
  /** Call on every React Native `AppState` change. On `background` → starts the `background` view
   *  (ends the screen view); on `active` (return from background) → restarts the screen view with
   *  the same `visit_id`. `inactive` (iOS Control Center / app-switcher blips) is ignored, matching
   *  web's "tab hidden". */
  onAppStateChange(state: AppStateStatus): void;
}

/** Logs surface — mirrors the levels the central logger funnels. */
export interface DatadogLogs {
  debug(message: string, context?: Record<string, unknown>): void;
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
  error(message: string, context?: Record<string, unknown>): void;
}

export interface DatadogSeam {
  /** Initialise the SDK ONCE, before auth (so RUM captures splash/login). Fire-and-forget +
   *  idempotent — the async native init is handled internally; safe to call from module scope. */
  init(): void;
  /** True only when the native SDK is present AND init has completed. */
  isEnabled(): boolean;
  /** Manual foreground/background view tracking — see DatadogViews. Replaces automatic
   *  @datadog/mobile-react-navigation tracking (which would double-count against `background`). */
  views: DatadogViews;
  rum: DatadogRum;
  logs: DatadogLogs;
}
