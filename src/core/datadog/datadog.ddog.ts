// LIVE Datadog impl. Mirrors the @core/firebase *.rnfb.ts pattern: lazily `require()` the native
// SDK inside try/catch → null when the native module isn't compiled into this binary (dev-client
// before a rebuild, or a brand without it), and EVERY method guards on that + swallows its own
// errors. Telemetry must NEVER crash or slow the app. `@core` may import the SDK directly — the
// ESLint ban is only inside src/modules.
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { env } from '@core/config/env';
import { DATADOG } from '@core/config/environments';

import type { DatadogSeam, DatadogUser } from './types';

type DdSdk = typeof import('@datadog/mobile-react-native');

// `undefined` = not yet resolved · `null` = unavailable (require failed / native module absent).
let sdk: DdSdk | null | undefined;
const getSdk = (): DdSdk | null => {
  if (sdk !== undefined) return sdk;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    sdk = require('@datadog/mobile-react-native') as DdSdk;
  } catch {
    sdk = null;
  }
  return sdk;
};

type DdSr = typeof import('@datadog/mobile-react-native-session-replay');
let srMod: DdSr | null | undefined;
const getSr = (): DdSr | null => {
  if (srMod !== undefined) return srMod;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    srMod = require('@datadog/mobile-react-native-session-replay') as DdSr;
  } catch {
    srMod = null;
  }
  return srMod;
};

// Start Session Replay recording for the CURRENT session (fire-and-forget, never throws). Session
// Replay is enabled with replaySampleRate:100 + startRecordingImmediately:false, so recording is
// driven entirely from here: a 1% baseline roll at init + on uncaught JS / app errors
// (errorEventMapper, SOURCE only — NOT API/network errors) — mirroring web production's
// `sessionReplaySampleRate:1` + `beforeSend` record-on-error. Idempotent natively (calling it while
// already recording is a no-op).
const srStartRecording = (): void => {
  try {
    void getSr()?.SessionReplay.startRecording();
  } catch {
    /* swallow — telemetry must never crash the app */
  }
};

// ── Manual foreground/background view tracking ────────────────────────────────────────────────
// Mirrors web (edwisely-student-frontend src/lib/datadog.ts): every RUM view is started here (NOT
// by @datadog/mobile-react-navigation), so screen views hold only FOREGROUND time and background
// time is parked under a view named `background`. One `visit_id` stitches a visit's segments
// together across a background/foreground round-trip. See DatadogViews in types.ts for the model.
const BACKGROUND_VIEW_NAME = 'background';
// `Record<string, unknown>` params may hold personal values; only whitelist-safe primitive ids go
// into page_path. Keys that could carry PII are dropped so a view/path never leaks a student.
const PII_PARAM_KEYS = new Set([
  'name',
  'email',
  'phone',
  'mobile',
  'token',
  'password',
  'otp',
  'username',
]);

let viewRouteKey = ''; // react-navigation route.key — unique per screen INSTANCE
let viewName = ''; // route.name, e.g. 'CourseDetail' — the @view.name (never a raw id)
let viewPagePath = ''; // concrete location incl. non-PII ids → @context.page_path
let viewVisitId = ''; // one visit; reused across this screen's background/foreground segments
let viewBackgrounded = false; // true while the `background` view is the active one

const newVisitId = (): string => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

// route.name + any non-PII primitive param values, e.g. CourseDetail/CS3401/study.
const toPagePath = (route: { name: string; params?: Record<string, unknown> }): string => {
  const parts = [route.name];
  if (route.params) {
    for (const [k, v] of Object.entries(route.params)) {
      if (PII_PARAM_KEYS.has(k.toLowerCase())) continue;
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
        parts.push(String(v));
      }
    }
  }
  return parts.join('/');
};

// Start (or restart) the current screen's view — a fresh segment keyed uniquely per start so
// repeat visits to the same route are distinct views. Starting a view auto-stops the previous one.
const startScreenView = (): void => {
  const dd = getSdk();
  if (!dd || !viewRouteKey) return;
  try {
    void dd.DdRum.startView(`${viewRouteKey}:${viewVisitId}:${Date.now()}`, viewName, {
      page_path: viewPagePath,
      visit_id: viewVisitId,
    });
  } catch {
    /* swallow — telemetry must never crash the app */
  }
};

let initStarted = false; // guards against a double initialize() while the async init is in flight
let initialized = false; // true only after initialize() resolves

// Telemetry is meant for RELEASE builds. Debug/dev (Metro) bundles normally stay silent so local
// work doesn't pollute RUM / billing. TEMPORARY: kept ON in dev for the initial integration test —
// flip SEND_IN_DEV to false once verified in a release build, so only release builds report.
const SEND_IN_DEV = true; // ⬅️ set to false after confirming the integration in a release build

const datadogDdog: DatadogSeam = {
  init: () => {
    if (initStarted) return;
    if (!env.flavor.datadog?.enabled) return; // brand opted out → seam stays a no-op (no RUM sent)
    if (__DEV__ && !SEND_IN_DEV) return; // debug build + dev-send disabled → seam stays a no-op
    const dd = getSdk();
    if (!dd) return; // native module not in this binary → seam stays a no-op
    initStarted = true;
    void (async () => {
      try {
        const {
          CoreConfiguration,
          RumConfiguration,
          LogsConfiguration,
          TraceConfiguration,
          DdSdkReactNative,
          TrackingConsent,
          SdkVerbosity,
          PropagatorType,
        } = dd;
        const version = Constants.expoConfig?.version ?? '0.0.0';
        // Datadog env: 'prod' for production builds, else 'staging' (mirrors LambdaEnv mapping).
        const ddEnv = env.appEnv === 'production' ? 'prod' : 'staging';

        const config = new CoreConfiguration(DATADOG.clientToken, ddEnv, TrackingConsent.GRANTED, {
          site: DATADOG.site,
          service: DATADOG.service,
          version,
          verbosity: __DEV__ ? SdkVerbosity.DEBUG : undefined,
        });
        config.rumConfiguration = new RumConfiguration(DATADOG.applicationId, true, true, true, {
          longTaskThresholdMs: DATADOG.longTaskThresholdMs,
          // Suffix-matched first-party hosts → RUM resource tracking + RUM↔APM trace propagation.
          firstPartyHosts: DATADOG.firstPartyHosts.map((match) => ({
            match,
            propagatorTypes: [PropagatorType.DATADOG, PropagatorType.TRACECONTEXT],
          })),
          sessionSampleRate: 100, // keep every session, incl. errored ones
          resourceTraceSampleRate: 100, // full RUM↔APM correlation (SDK default is 20%)
          nativeCrashReportEnabled: true, // native crashes → RUM errors (coexists with Crashlytics)
          trackFrustrations: true,
          // Record-on-error for Session Replay — the mobile analog of web's `beforeSend` hook. We
          // start SR recording ONLY for uncaught JS / app errors (`ErrorSource.SOURCE` — which also
          // covers our own `logger.error` → `rum.addError` path, reported as SOURCE). Network/API
          // errors (`NETWORK`), console noise (`CONSOLE`) and WebView errors are intentionally
          // SKIPPED: 4xx/5xx and aborted/offline calls are very common and recording on all of them
          // would capture most sessions (replays are billed per recorded session). Pure side-effect,
          // idempotent; returns the event unchanged (never drops events).
          errorEventMapper: (event) => {
            if (event.source === dd.ErrorSource.SOURCE) srStartRecording();
            return event;
          },
        });
        config.logsConfiguration = new LogsConfiguration({
          bundleLogsWithRum: true,
          bundleLogsWithTraces: true,
        });
        config.traceConfiguration = new TraceConfiguration({});

        await DdSdkReactNative.initialize(config);
        // ONE shared RUM app for Android + iOS; split in the dashboard by these attributes.
        await DdSdkReactNative.addAttributes({
          platform: Platform.OS,
          brand: env.appBrand,
          app_version: version,
        });

        // Session Replay — mirrors web production's `sessionReplaySampleRate: 1` + record-on-error.
        // We enable with replaySampleRate:100 + startRecordingImmediately:false so RECORDING is
        // driven from JS (a plain replaySampleRate:1 would let the SDK drop replay for 99% of
        // sessions, so an errored non-sampled session could never be forced to record). Actual
        // recording = a 1% baseline roll here + startRecording() on uncaught JS / app errors
        // (errorEventMapper above; NETWORK/API errors are not recorded). Privacy:
        // masking is tuned for readable replays — only SENSITIVE inputs (passwords etc.) are masked;
        // static UI text, images, and tap indicators are visible for debugging; tighten back toward
        // MASK_ALL if a screen leaks real PII.
        const sr = getSr();
        if (sr) {
          await sr.SessionReplay.enable({
            replaySampleRate: 100,
            startRecordingImmediately: false,
            textAndInputPrivacyLevel: sr.TextAndInputPrivacyLevel.MASK_SENSITIVE_INPUTS,
            imagePrivacyLevel: sr.ImagePrivacyLevel.MASK_NONE,
            touchPrivacyLevel: sr.TouchPrivacyLevel.SHOW,
          });
          // 1% baseline: record this session from the start with `sessionReplaySampleRate`% odds.
          // (Per app launch rather than per RUM session — the SDK exposes no session-start hook;
          // record-on-error — JS/app errors only — covers errored sessions outside this baseline.)
          if (Math.random() * 100 < DATADOG.sessionReplaySampleRate) {
            await sr.SessionReplay.startRecording();
          }
        }
        initialized = true;

        // ⚠️ TEMPORARY smoke test — proves the Datadog LOGS pipeline end-to-end. A clean session
        // emits no warn/error (logger only forwards those), so no Logs batch forms on its own and
        // the Logs dashboard looks empty. This fires one info log right after a successful init.
        // VERIFY: logcat shows `(Logs Request) sent successfully`, and Datadog → Logs with
        // `service:edwisely-student-mobile` shows it. REMOVE once logs delivery is confirmed.
        try {
          dd.DdLogs.info('datadog logs smoke test', {
            smoke_test: true,
            platform: Platform.OS,
            brand: env.appBrand,
            app_version: version,
          });
        } catch {
          /* swallow */
        }
      } catch {
        initStarted = false; // let a later init() retry
      }
    })();
  },

  isEnabled: () => initialized,

  views: {
    onScreenChange: (route) => {
      // Same screen instance (incl. returning from background) → not a new visit.
      if (!route || route.key === viewRouteKey) return;
      viewRouteKey = route.key;
      viewName = route.name;
      viewPagePath = toPagePath(route);
      viewVisitId = newVisitId();
      // Navigating while backgrounded: record the new route but defer the view to the next
      // `active` (web does the same — a view only starts once visible).
      if (!viewBackgrounded) startScreenView();
    },
    onAppStateChange: (state) => {
      const dd = getSdk();
      if (!dd) return;
      if (state === 'background' && !viewBackgrounded) {
        // End the screen view and start `background` carrying the screen that was open (same visit).
        viewBackgrounded = true;
        try {
          void dd.DdRum.startView(`background:${viewVisitId}:${Date.now()}`, BACKGROUND_VIEW_NAME, {
            page_path: viewPagePath,
            visit_id: viewVisitId,
          });
        } catch {
          /* swallow */
        }
      } else if (state === 'active' && viewBackgrounded) {
        // Return from background → fresh foreground segment of the same visit.
        viewBackgrounded = false;
        startScreenView();
      }
      // `inactive` is intentionally ignored (iOS Control Center / app-switcher blips), matching web.
    },
  },

  rum: {
    setUser: (user: DatadogUser | null) => {
      const dd = getSdk();
      if (!dd) return;
      try {
        if (user) {
          dd.DdSdkReactNative.setUserInfo({
            id: user.id,
            ...(user.name != null ? { name: user.name } : {}),
            ...(user.email != null ? { email: user.email } : {}),
            ...(user.extraInfo ? { extraInfo: user.extraInfo } : {}),
          });
        } else {
          dd.DdSdkReactNative.clearUserInfo();
        }
      } catch {
        /* swallow */
      }
    },
    addAttribute: (key, value) => {
      const dd = getSdk();
      if (!dd) return;
      try {
        dd.DdSdkReactNative.addAttributes({ [key]: value as never });
      } catch {
        /* swallow */
      }
    },
    addError: (message, error, context) => {
      const dd = getSdk();
      if (!dd) return;
      try {
        const stack = error instanceof Error ? (error.stack ?? '') : '';
        dd.DdRum.addError(message, dd.ErrorSource.SOURCE, stack, context ?? {});
      } catch {
        /* swallow */
      }
    },
    addAction: (name, context) => {
      const dd = getSdk();
      if (!dd) return;
      try {
        dd.DdRum.addAction(dd.RumActionType.CUSTOM, name, context ?? {});
      } catch {
        /* swallow */
      }
    },
  },

  logs: {
    debug: (message, context) => {
      const dd = getSdk();
      if (!dd) return;
      try {
        dd.DdLogs.debug(message, context ?? {});
      } catch {
        /* swallow */
      }
    },
    info: (message, context) => {
      const dd = getSdk();
      if (!dd) return;
      try {
        dd.DdLogs.info(message, context ?? {});
      } catch {
        /* swallow */
      }
    },
    warn: (message, context) => {
      const dd = getSdk();
      if (!dd) return;
      try {
        dd.DdLogs.warn(message, context ?? {});
      } catch {
        /* swallow */
      }
    },
    error: (message, context) => {
      const dd = getSdk();
      if (!dd) return;
      try {
        dd.DdLogs.error(message, context ?? {});
      } catch {
        /* swallow */
      }
    },
  },
};

export { datadogDdog };
