// Datadog seam — the ONE import surface for all Datadog (RUM + Logs + Trace + network tracking).
// Modules call `datadog` from '@core/datadog'; they NEVER import '@datadog/mobile-react-native'
// (ESLint-banned in src/modules). Two impls swap behind this interface: the LIVE one
// (datadog.ddog.ts — lazy-requires the native SDK, no-ops when it isn't in the binary) and a full
// NO-OP (datadog.ts). Telemetry must never crash the app, so every method is failure-tolerant.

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
  /** Start RUM view tracking from the NavigationContainer ref (call on its onReady). The ref type
   *  is left loose so the seam doesn't couple to the app's RootStackParamList. */
  startNavigationTracking(ref: unknown): void;
  rum: DatadogRum;
  logs: DatadogLogs;
}
