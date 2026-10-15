"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b)) {
      if (__propIsEnum.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    }
  return a;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/index.ts
var index_exports = {};
__export(index_exports, {
  AI_API_DOMAINS: () => AI_API_DOMAINS,
  AI_APP_IDENTIFIERS: () => AI_APP_IDENTIFIERS,
  ExamGuardProvider: () => ExamGuardProvider,
  ExamSessionGuard: () => ExamSessionGuard,
  SEVERITY_MAP: () => SEVERITY_MAP,
  ViolationBanner: () => ViolationBanner,
  isDndAccessGranted: () => isDndAccessGranted,
  isGuidedAccessActive: () => isGuidedAccessActive,
  onGuidedAccessChange: () => onGuidedAccessChange,
  requestCallScreeningRole: () => requestCallScreeningRole,
  requestDndAccess: () => requestDndAccess,
  requestExamAdmin: () => requestExamAdmin,
  runPreFlightCheck: () => runPreFlightCheck,
  setScreenCaptureBlocked: () => setScreenCaptureBlocked,
  useExamSession: () => useExamSession,
  violationBus: () => violationBus
});
module.exports = __toCommonJS(index_exports);

// src/ExamSessionGuard.tsx
var import_react2 = __toESM(require("react"));
var import_react_native13 = require("react-native");

// src/context/ExamContext.tsx
var import_react = __toESM(require("react"));

// src/types.ts
var AI_APP_IDENTIFIERS = {
  android: [
    "com.openai.chatgpt",
    "com.google.android.apps.bard",
    "com.anthropic.claude",
    "com.microsoft.copilot",
    "com.perplexity.app",
    "ai.character.app",
    "com.inflection.pi",
    "com.jasper.ai",
    "net.whatsapp.WhatsApp",
    // AI integrations
    "com.snapchat.android"
    // My AI
  ],
  ios: [
    "com.openai.chat",
    "com.google.Bard",
    "com.anthropic.claudeai",
    "com.microsoft.copilot",
    "com.perplexity.perplexityai",
    "ai.character.characterai"
  ]
};
var AI_API_DOMAINS = [
  "api.openai.com",
  "generativelanguage.googleapis.com",
  "api.anthropic.com",
  "api.perplexity.ai",
  "api.cohere.ai",
  "api.mistral.ai",
  "api.together.xyz",
  "api.groq.com",
  "huggingface.co"
];
var SEVERITY_MAP = {
  APP_BACKGROUNDED: "medium",
  SUSPICIOUS_APP_FOREGROUND: "critical",
  SCREEN_RECORD_STARTED: "critical",
  SCREENSHOT_TAKEN: "high",
  AI_APP_DETECTED: "critical",
  AI_API_CALL_DETECTED: "critical",
  AI_CLIPBOARD_CONTENT: "high",
  AI_ACCESSIBILITY_SERVICE: "critical",
  BACK_BUTTON_PRESSED: "low",
  HOME_BUTTON_PRESSED: "medium",
  RECENT_APPS_PRESSED: "medium",
  USB_DEBUG_ENABLED: "high",
  ADB_CONNECTION_DETECTED: "critical",
  SCREEN_MIRROR_DETECTED: "critical",
  DEVELOPER_OPTIONS_ENABLED: "high",
  MULTI_TOUCH_SUSPICIOUS: "low",
  DEVICE_NOT_SECURE: "medium",
  VOICE_ASSISTANT_TRIGGERED: "critical",
  PHONE_CALL_DETECTED: "high",
  SPLIT_SCREEN_DETECTED: "critical",
  OVERLAY_APP_DETECTED: "critical",
  SCREEN_SHARING_DETECTED: "critical",
  VPN_DETECTED: "high",
  BLUETOOTH_DEVICE_CONNECTED: "medium",
  EXTERNAL_DISPLAY_DETECTED: "critical",
  PHYSICAL_KEYBOARD_DETECTED: "medium",
  MOCK_LOCATION_DETECTED: "high",
  APP_CLONER_DETECTED: "critical",
  HOTSPOT_SHARING_DETECTED: "medium",
  WIFI_DISABLED_DURING_EXAM: "medium",
  EMULATOR_DETECTED: "critical",
  APP_INTEGRITY_COMPROMISED: "critical",
  VOIP_CALL_DETECTED: "high",
  KIOSK_DISABLED: "critical"
};

// src/utils/ViolationEventBus.ts
var _listenerCount = 0;
var SUPPRESSED_VIOLATIONS = /* @__PURE__ */ new Set([
  // Mobile hotspot. A shared connection is weak, circumstantial evidence (a smartwatch or a
  // sibling's phone looks identical to a laptop being fed answers), it gates nothing, and the
  // poll re-raises it every 3s for as long as it's on — so one student who left hotspot enabled
  // generates a MEDIUM warning every few seconds for the whole exam. Not worth the noise.
  // (It also never actually fired: WifiManager.isWifiApEnabled is hidden-API blocked for
  // targetSdk 28+ and this app is minSdk 29 / targetSdk 36, while iOS hardcodes false. This
  // entry is therefore also a guard rail — if that native method is ever "fixed", it still
  // won't start spamming every student's log.)
  "HOTSPOT_SHARING_DETECTED"
]);
var ViolationEventBus = class {
  constructor() {
    this.listeners = /* @__PURE__ */ new Map();
    this.violationLog = [];
    /** Types already logged as suppressed, so the trace prints ONCE per type, not per poll. */
    this.suppressedSeen = /* @__PURE__ */ new Set();
  }
  /**
   * Subscribe to all violation events. Returns an unsubscribe function.
   */
  subscribe(listener) {
    const id = `listener_${++_listenerCount}`;
    this.listeners.set(id, listener);
    return () => this.listeners.delete(id);
  }
  /**
   * Emit a new violation — called by guards when they detect something.
   *
   * A SUPPRESSED_VIOLATIONS type returns here without being logged or dispatched. The object is
   * still built and returned so the signature is unchanged for any caller that uses it.
   */
  emit(type, description, metadata, overrideSeverity) {
    var _a;
    const violation = {
      id: `v_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      type,
      severity: (_a = overrideSeverity != null ? overrideSeverity : SEVERITY_MAP[type]) != null ? _a : "medium",
      timestamp: Date.now(),
      description,
      metadata
    };
    if (SUPPRESSED_VIOLATIONS.has(type)) {
      if (!this.suppressedSeen.has(type)) {
        this.suppressedSeen.add(type);
        console.warn(`[ExamGuard] ${type} detected but SUPPRESSED (not reported): ${description}`);
      }
      return violation;
    }
    this.violationLog.push(violation);
    this.listeners.forEach((listener) => {
      try {
        listener(violation);
      } catch (err) {
        console.warn("[ExamGuard] Listener error:", err);
      }
    });
    return violation;
  }
  getLog() {
    return [...this.violationLog];
  }
  clearLog() {
    this.violationLog = [];
    this.suppressedSeen.clear();
  }
  get criticalCount() {
    return this.violationLog.filter((v) => v.severity === "critical").length;
  }
  get highCount() {
    return this.violationLog.filter((v) => v.severity === "high").length;
  }
};
var violationBus = new ViolationEventBus();

// src/context/ExamContext.tsx
var ExamContext = (0, import_react.createContext)(null);
function ExamGuardProvider({
  children,
  examId,
  candidateId,
  config = {}
}) {
  const [violations, setViolations] = (0, import_react.useState)([]);
  const [isLocked, setIsLocked] = (0, import_react.useState)(true);
  const startedAtRef = (0, import_react.useRef)(Date.now());
  const buildReport = (0, import_react.useCallback)(() => {
    const log = violationBus.getLog();
    const session2 = {
      examId,
      candidateId,
      startedAt: startedAtRef.current,
      submittedAt: Date.now(),
      violations: log,
      isLocked: false
    };
    return {
      session: session2,
      totalViolations: log.length,
      criticalCount: violationBus.criticalCount,
      highCount: violationBus.highCount,
      summary: buildSummary(log)
    };
  }, [examId, candidateId]);
  const handleAutoSubmit = (0, import_react.useCallback)(() => {
    var _a;
    const report = buildReport();
    setIsLocked(false);
    (_a = config.onForceSubmit) == null ? void 0 : _a.call(config, report);
  }, [buildReport, config]);
  (0, import_react.useEffect)(() => {
    const unsubscribe = violationBus.subscribe((violation) => {
      var _a;
      setViolations((prev) => [...prev, violation]);
      (_a = config.onViolation) == null ? void 0 : _a.call(config, violation);
      if (config.autoSubmitOnViolations !== void 0 && violationBus.criticalCount >= config.autoSubmitOnViolations) {
        handleAutoSubmit();
      }
    });
    return unsubscribe;
  }, [config, handleAutoSubmit]);
  const submitExam = (0, import_react.useCallback)(() => {
    var _a;
    const report = buildReport();
    setIsLocked(false);
    (_a = config.onForceSubmit) == null ? void 0 : _a.call(config, report);
    return report;
  }, [buildReport, config]);
  const criticalCount = (0, import_react.useMemo)(
    () => violations.filter((v) => v.severity === "critical").length,
    [violations]
  );
  const highCount = (0, import_react.useMemo)(
    () => violations.filter((v) => v.severity === "high").length,
    [violations]
  );
  const session = (0, import_react.useMemo)(
    () => ({
      examId,
      candidateId,
      startedAt: startedAtRef.current,
      violations,
      isLocked
    }),
    [examId, candidateId, violations, isLocked]
  );
  const value = {
    violations,
    isLocked,
    criticalCount,
    highCount,
    submitExam,
    session
  };
  return /* @__PURE__ */ import_react.default.createElement(ExamContext.Provider, { value }, children);
}
function useExamSession() {
  const ctx = (0, import_react.useContext)(ExamContext);
  if (!ctx) {
    throw new Error("useExamSession must be used inside <ExamGuardProvider>");
  }
  return ctx;
}
function buildSummary(violations) {
  if (violations.length === 0) return "No violations detected.";
  const counts = violations.reduce((acc, v) => {
    var _a;
    acc[v.type] = ((_a = acc[v.type]) != null ? _a : 0) + 1;
    return acc;
  }, {});
  const parts = Object.entries(counts).sort(([, a], [, b]) => b - a).slice(0, 5).map(([type, count]) => `${type}: ${count}`);
  return `${violations.length} violation(s) \u2014 ${parts.join(", ")}`;
}

// src/guards/AppMonitorGuard.ts
var import_react_native = require("react-native");
var { ExamGuardNative } = import_react_native.NativeModules;
var AppMonitorGuard = class {
  constructor(config) {
    this.appStateSubscription = null;
    this.backgroundedAt = null;
    this.pollInterval = null;
    this.handleAppStateChange = (nextState) => {
      if (nextState === "background" || nextState === "inactive") {
        this.backgroundedAt = Date.now();
        violationBus.emit(
          "APP_BACKGROUNDED",
          "Exam app sent to background or became inactive",
          { appState: nextState }
        );
      } else if (nextState === "active" && this.backgroundedAt !== null) {
        const duration = Date.now() - this.backgroundedAt;
        this.backgroundedAt = null;
        if (duration > 2e3) {
          violationBus.emit(
            "APP_BACKGROUNDED",
            `Returned from background after ${Math.round(duration / 1e3)}s`,
            { durationMs: duration }
          );
        }
      }
    };
    this.pollForegroundApp = async () => {
      var _a;
      if (!(ExamGuardNative == null ? void 0 : ExamGuardNative.getForegroundApp)) return;
      try {
        const packageName = await ExamGuardNative.getForegroundApp();
        if (!packageName) return;
        const allBlockedApps = [
          ...AI_APP_IDENTIFIERS.android,
          ...(_a = this.config.blockedApps) != null ? _a : []
        ];
        const isAIApp = allBlockedApps.some(
          (pkg) => packageName.toLowerCase().includes(pkg.toLowerCase())
        );
        if (isAIApp) {
          violationBus.emit(
            "AI_APP_DETECTED",
            `AI application detected in foreground: ${packageName}`,
            { packageName },
            "critical"
          );
        } else {
          violationBus.emit(
            "SUSPICIOUS_APP_FOREGROUND",
            `Suspicious app detected: ${packageName}`,
            { packageName }
          );
        }
      } catch (e) {
      }
    };
    this.config = config;
  }
  start() {
    this.appStateSubscription = import_react_native.AppState.addEventListener(
      "change",
      this.handleAppStateChange
    );
    if (import_react_native.Platform.OS === "android") {
      this.pollInterval = setInterval(this.pollForegroundApp, 3e3);
    }
  }
  stop() {
    var _a;
    (_a = this.appStateSubscription) == null ? void 0 : _a.remove();
    this.appStateSubscription = null;
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }
};

// src/guards/ScreenLockGuard.ts
var import_react_native2 = require("react-native");
var { ExamGuardNative: ExamGuardNative2 } = import_react_native2.NativeModules;
var ScreenLockGuard = class {
  constructor() {
    this.backHandlerSubscription = null;
    this.nativeEventSubscriptions = [];
  }
  start() {
    var _a, _b;
    this.lockBackButton();
    this.listenForScreenEvents();
    if (ExamGuardNative2 == null ? void 0 : ExamGuardNative2.enableSecureWindow) {
      ExamGuardNative2.enableSecureWindow(true);
    }
    if (import_react_native2.Platform.OS === "ios") {
      (_a = ExamGuardNative2 == null ? void 0 : ExamGuardNative2.startScreenshotDetection) == null ? void 0 : _a.call(ExamGuardNative2);
      (_b = ExamGuardNative2 == null ? void 0 : ExamGuardNative2.startScreenRecordingMonitor) == null ? void 0 : _b.call(ExamGuardNative2);
    }
  }
  stop() {
    var _a;
    (_a = this.backHandlerSubscription) == null ? void 0 : _a.remove();
    this.nativeEventSubscriptions.forEach((s) => s.remove());
    this.nativeEventSubscriptions = [];
    if (ExamGuardNative2 == null ? void 0 : ExamGuardNative2.enableSecureWindow) {
      ExamGuardNative2.enableSecureWindow(false);
    }
  }
  lockBackButton() {
    if (import_react_native2.Platform.OS !== "android") return;
    this.backHandlerSubscription = import_react_native2.BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        violationBus.emit(
          "BACK_BUTTON_PRESSED",
          "Hardware back button pressed during exam \u2014 navigation blocked"
        );
        return true;
      }
    );
  }
  listenForScreenEvents() {
    if (!ExamGuardNative2) return;
    const emitter = new import_react_native2.NativeEventEmitter(ExamGuardNative2);
    const screenshotSub = emitter.addListener("onScreenshotTaken", (event) => {
      violationBus.emit(
        "SCREENSHOT_TAKEN",
        "Screenshot attempt detected and blocked",
        event
      );
    });
    const recordSub = emitter.addListener("onScreenRecordingStarted", (event) => {
      violationBus.emit(
        "SCREEN_RECORD_STARTED",
        "Screen recording started during exam",
        event,
        "critical"
      );
    });
    const mirrorSub = emitter.addListener("onScreenMirrorDetected", (event) => {
      var _a;
      violationBus.emit(
        "SCREEN_MIRROR_DETECTED",
        `Screen mirroring/casting detected: ${(_a = event == null ? void 0 : event.target) != null ? _a : "unknown target"}`,
        event,
        "critical"
      );
    });
    this.nativeEventSubscriptions.push(screenshotSub, recordSub, mirrorSub);
  }
};

// src/guards/ClipboardGuard.ts
var import_react_native3 = require("react-native");
var Clipboard = (() => {
  try {
    return require("@react-native-clipboard/clipboard").default;
  } catch (e) {
    return require("react-native").Clipboard;
  }
})();
var { ExamGuardNative: ExamGuardNative3 } = import_react_native3.NativeModules;
var AI_CONTENT_PATTERNS = [
  /as an ai(?: language model)?/i,
  /i('m| am) (claude|chatgpt|gpt-4|gemini|copilot|bard)/i,
  /here is (a|an|the) (detailed|comprehensive|step-by-step)/i,
  /certainly[!,]? here('s| is)/i,
  /of course[!,]? (here|i can|let me)/i,
  /i('d| would) be happy to/i,
  /\[generated by\]/i,
  /powered by (openai|anthropic|google)/i
];
var MIN_INSPECT_LENGTH = 40;
var ClipboardGuard = class {
  constructor() {
    this.lastClipboardContent = "";
    this.pollInterval = null;
    this.nativeEventSubscriptions = [];
    this.checkClipboard = async () => {
      try {
        const content = await Clipboard.getString();
        if (content && content !== this.lastClipboardContent) {
          this.lastClipboardContent = content;
          this.inspectContent(content, "clipboard_poll");
        }
      } catch (e) {
      }
    };
    this.handlePasteEvent = (event) => {
      var _a;
      const content = (_a = event == null ? void 0 : event.content) != null ? _a : "";
      if (content) {
        this.inspectContent(content, "paste_event");
      }
    };
  }
  start() {
    this.pollInterval = setInterval(this.checkClipboard, 2e3);
    if (ExamGuardNative3) {
      const emitter = new import_react_native3.NativeEventEmitter(ExamGuardNative3);
      const pasteSub = emitter.addListener("onPasteEvent", this.handlePasteEvent);
      this.nativeEventSubscriptions.push(pasteSub);
    }
  }
  stop() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
    this.nativeEventSubscriptions.forEach((s) => s.remove());
    this.nativeEventSubscriptions = [];
  }
  inspectContent(content, source) {
    if (content.length < MIN_INSPECT_LENGTH) return;
    const isAI = AI_CONTENT_PATTERNS.some((pattern) => pattern.test(content));
    if (isAI) {
      violationBus.emit(
        "AI_CLIPBOARD_CONTENT",
        "AI-generated content detected in clipboard/paste",
        {
          source,
          contentPreview: content.slice(0, 100) + (content.length > 100 ? "\u2026" : ""),
          contentLength: content.length
        },
        "high"
      );
    } else if (content.length > 500) {
      violationBus.emit(
        "AI_CLIPBOARD_CONTENT",
        `Unusually long text pasted during exam (${content.length} chars)`,
        {
          source,
          contentLength: content.length,
          contentPreview: content.slice(0, 60) + "\u2026"
        },
        "medium"
      );
    }
  }
};

// src/guards/NetworkMonitorGuard.ts
var import_react_native4 = require("react-native");
var { ExamGuardNative: ExamGuardNative4 } = import_react_native4.NativeModules;
var g = globalThis;
var NetworkMonitorGuard = class {
  constructor(config) {
    this.originalFetch = null;
    this.originalXHR = null;
    this.nativeEventSubscriptions = [];
    this.config = config;
  }
  start() {
    this.patchGlobalFetch();
    this.patchXMLHttpRequest();
    this.listenForNativeNetworkEvents();
  }
  stop() {
    this.restoreGlobalFetch();
    this.restoreXMLHttpRequest();
    this.nativeEventSubscriptions.forEach((s) => s.remove());
    this.nativeEventSubscriptions = [];
  }
  getAllBlockedDomains() {
    var _a;
    return [...AI_API_DOMAINS, ...(_a = this.config.blockedDomains) != null ? _a : []];
  }
  isDomainBlocked(url) {
    for (const domain of this.getAllBlockedDomains()) {
      if (url.includes(domain)) {
        return { blocked: true, domain };
      }
    }
    return { blocked: false, domain: null };
  }
  // ── Patch global fetch ───────────────────────────────────────────────────
  patchGlobalFetch() {
    if (!g.fetch) return;
    this.originalFetch = g.fetch;
    const guard = this;
    const savedOriginal = this.originalFetch;
    g.fetch = function patchedFetch(input, init) {
      var _a;
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const { blocked, domain } = guard.isDomainBlocked(url);
      if (blocked) {
        violationBus.emit(
          "AI_API_CALL_DETECTED",
          `AI API request intercepted: ${domain}`,
          { url, method: (_a = init == null ? void 0 : init.method) != null ? _a : "GET" },
          "critical"
        );
        return Promise.resolve(
          new Response(JSON.stringify({ error: "Blocked during exam" }), {
            status: 403,
            headers: { "Content-Type": "application/json" }
          })
        );
      }
      return savedOriginal.call(this, input, init);
    };
  }
  restoreGlobalFetch() {
    if (this.originalFetch) {
      g.fetch = this.originalFetch;
      this.originalFetch = null;
    }
  }
  // ── Patch XMLHttpRequest ─────────────────────────────────────────────────
  patchXMLHttpRequest() {
    if (!g.XMLHttpRequest) return;
    this.originalXHR = g.XMLHttpRequest;
    const OriginalXHR = this.originalXHR;
    const guard = this;
    g.XMLHttpRequest = class PatchedXHR extends OriginalXHR {
      open(method, url, ...rest) {
        const { blocked, domain } = guard.isDomainBlocked(url);
        if (blocked) {
          violationBus.emit(
            "AI_API_CALL_DETECTED",
            `AI API XHR intercepted: ${domain}`,
            { url, method },
            "critical"
          );
          super.open(method, "about:blank");
          return;
        }
        super.open(method, url, ...rest);
      }
    };
  }
  restoreXMLHttpRequest() {
    if (this.originalXHR) {
      g.XMLHttpRequest = this.originalXHR;
      this.originalXHR = null;
    }
  }
  // ── Native-level network monitor ─────────────────────────────────────────
  listenForNativeNetworkEvents() {
    if (!ExamGuardNative4) return;
    const emitter = new import_react_native4.NativeEventEmitter(ExamGuardNative4);
    const netSub = emitter.addListener("onSuspiciousNetworkCall", (event) => {
      const { url, packageName } = event != null ? event : {};
      violationBus.emit(
        "AI_API_CALL_DETECTED",
        `Suspicious network call from ${packageName != null ? packageName : "unknown app"}: ${url}`,
        event,
        "critical"
      );
    });
    this.nativeEventSubscriptions.push(netSub);
    if (ExamGuardNative4.startNetworkMonitor) {
      ExamGuardNative4.startNetworkMonitor(this.getAllBlockedDomains());
    }
  }
};

// src/guards/DevToolsGuard.ts
var import_react_native5 = require("react-native");

// src/utils/isDevBuild.ts
var isDevBuild = typeof __DEV__ !== "undefined" && __DEV__ === true;

// src/guards/DevToolsGuard.ts
var { ExamGuardNative: ExamGuardNative5 } = import_react_native5.NativeModules;
var DevToolsGuard = class {
  constructor() {
    this.nativeEventSubscriptions = [];
    this.checkInterval = null;
    this.runInitialChecks = async () => {
      var _a, _b, _c, _d;
      if (!ExamGuardNative5) return;
      try {
        if (import_react_native5.Platform.OS === "android" && !isDevBuild) {
          const isDebuggable = await ((_a = ExamGuardNative5.isUsbDebuggingEnabled) == null ? void 0 : _a.call(ExamGuardNative5));
          if (isDebuggable) {
            violationBus.emit(
              "USB_DEBUG_ENABLED",
              "USB debugging is enabled on this device",
              void 0,
              "high"
            );
          }
          const isAdbConnected = await ((_b = ExamGuardNative5.isAdbConnected) == null ? void 0 : _b.call(ExamGuardNative5));
          if (isAdbConnected) {
            violationBus.emit(
              "ADB_CONNECTION_DETECTED",
              "ADB connection is active on this device",
              void 0,
              "critical"
            );
          }
          const hasDeveloperOptions = await ((_c = ExamGuardNative5.isDeveloperOptionsEnabled) == null ? void 0 : _c.call(ExamGuardNative5));
          if (hasDeveloperOptions) {
            violationBus.emit(
              "DEVELOPER_OPTIONS_ENABLED",
              "Developer options are enabled on this device",
              void 0,
              "high"
            );
          }
        }
        const isDeviceSecure = await ((_d = ExamGuardNative5.isDeviceSecure) == null ? void 0 : _d.call(ExamGuardNative5));
        if (isDeviceSecure === false) {
          violationBus.emit(
            "DEVICE_NOT_SECURE",
            "Device does not have a secure lock screen set up",
            void 0,
            "medium"
          );
        }
      } catch (e) {
      }
    };
  }
  async start() {
    await this.runInitialChecks();
    this.checkInterval = setInterval(this.runInitialChecks, 1e4);
    if (ExamGuardNative5 && !isDevBuild) {
      const emitter = new import_react_native5.NativeEventEmitter(ExamGuardNative5);
      const adbSub = emitter.addListener("onAdbConnectionChange", (event) => {
        if (event == null ? void 0 : event.connected) {
          violationBus.emit(
            "ADB_CONNECTION_DETECTED",
            "ADB / USB debug connection established during exam",
            event,
            "critical"
          );
        }
      });
      const devOptSub = emitter.addListener("onDeveloperOptionsEnabled", () => {
        violationBus.emit(
          "DEVELOPER_OPTIONS_ENABLED",
          "Developer options were enabled during the exam",
          void 0,
          "high"
        );
      });
      this.nativeEventSubscriptions.push(adbSub, devOptSub);
    }
  }
  stop() {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
    this.nativeEventSubscriptions.forEach((s) => s.remove());
    this.nativeEventSubscriptions = [];
  }
};

// src/guards/AccessibilityGuard.ts
var import_react_native6 = require("react-native");
var { ExamGuardNative: ExamGuardNative6 } = import_react_native6.NativeModules;
var SUSPICIOUS_ACCESSIBILITY_SERVICES = [
  "com.openai",
  "com.google.android.apps.bard",
  "com.anthropic",
  "com.microsoft.cortana",
  "com.samsung.android.bixby",
  "com.huawei.vassistant",
  "voiceassist",
  "screenreaderplus",
  "aiassistant",
  "talkback"
  // Flag for awareness; may be legitimate
];
var AccessibilityGuard = class {
  constructor() {
    this.screenReaderSubscription = null;
    this.checkInterval = null;
    this.handleScreenReaderChange = (isEnabled) => {
      if (isEnabled) {
        violationBus.emit(
          "AI_ACCESSIBILITY_SERVICE",
          "Screen reader was enabled during the exam",
          { isEnabled },
          "high"
        );
      }
    };
    this.checkActiveAccessibilityServices = async () => {
      if (!(ExamGuardNative6 == null ? void 0 : ExamGuardNative6.getActiveAccessibilityServices)) return;
      try {
        const services = await ExamGuardNative6.getActiveAccessibilityServices();
        if (!services || !Array.isArray(services)) return;
        for (const service of services) {
          const isSuspicious = SUSPICIOUS_ACCESSIBILITY_SERVICES.some(
            (name) => service.toLowerCase().includes(name.toLowerCase())
          );
          if (isSuspicious) {
            violationBus.emit(
              "AI_ACCESSIBILITY_SERVICE",
              `Suspicious accessibility service detected: ${service}`,
              { service },
              "critical"
            );
          }
        }
      } catch (e) {
      }
    };
  }
  async start() {
    await this.checkActiveAccessibilityServices();
    this.checkInterval = setInterval(this.checkActiveAccessibilityServices, 5e3);
    this.screenReaderSubscription = import_react_native6.AccessibilityInfo.addEventListener(
      "screenReaderChanged",
      this.handleScreenReaderChange
    );
  }
  stop() {
    var _a;
    (_a = this.screenReaderSubscription) == null ? void 0 : _a.remove();
    this.screenReaderSubscription = null;
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
  }
};

// src/guards/VoiceAssistantGuard.ts
var import_react_native7 = require("react-native");
var { ExamGuardNative: ExamGuardNative7 } = import_react_native7.NativeModules;
var VOICE_ASSISTANT_PACKAGES = [
  "com.google.android.googlequicksearchbox",
  "com.samsung.android.bixby.agent",
  "com.samsung.android.bixby.service",
  "com.huawei.vassistant",
  "com.microsoft.cortana",
  "com.amazon.alexa"
];
var VoiceAssistantGuard = class {
  constructor() {
    this.nativeEventSubscriptions = [];
    this.pollInterval = null;
    this.checkForegroundForAssistant = async () => {
      if (!(ExamGuardNative7 == null ? void 0 : ExamGuardNative7.getForegroundApp)) return;
      try {
        const packageName = await ExamGuardNative7.getForegroundApp();
        if (!packageName) return;
        const isAssistant = VOICE_ASSISTANT_PACKAGES.some(
          (pkg) => packageName.toLowerCase().includes(pkg.toLowerCase())
        );
        if (isAssistant) {
          violationBus.emit(
            "VOICE_ASSISTANT_TRIGGERED",
            "Voice assistant detected in foreground: " + packageName,
            { packageName },
            "critical"
          );
          this.bringToForeground();
        }
      } catch (e) {
      }
    };
  }
  start() {
    this.listenForNativeEvents();
    this.pollInterval = setInterval(this.checkForegroundForAssistant, 2e3);
  }
  stop() {
    this.nativeEventSubscriptions.forEach((s) => s.remove());
    this.nativeEventSubscriptions = [];
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }
  bringToForeground() {
    if (ExamGuardNative7 == null ? void 0 : ExamGuardNative7.bringToForeground) {
      ExamGuardNative7.bringToForeground();
    }
  }
  listenForNativeEvents() {
    if (!ExamGuardNative7) return;
    const emitter = new import_react_native7.NativeEventEmitter(ExamGuardNative7);
    const assistSub = emitter.addListener("onVoiceAssistantTriggered", (event) => {
      var _a;
      violationBus.emit(
        "VOICE_ASSISTANT_TRIGGERED",
        "Voice assistant triggered: " + ((_a = event == null ? void 0 : event.packageName) != null ? _a : "unknown"),
        event,
        "critical"
      );
      this.bringToForeground();
    });
    this.nativeEventSubscriptions.push(assistSub);
    if (ExamGuardNative7.startAssistMonitor) {
      ExamGuardNative7.startAssistMonitor();
    }
  }
};

// src/guards/CallDetectionGuard.ts
var import_react_native8 = require("react-native");
var { ExamGuardNative: ExamGuardNative8 } = import_react_native8.NativeModules;
var CallDetectionGuard = class {
  constructor(config = {}) {
    this.nativeEventSubscriptions = [];
    this.voipPollInterval = null;
    this.voipCallFlagged = false;
    this.rejectedCallPollInterval = null;
    this.checkVoipCall = async () => {
      try {
        const active = await ExamGuardNative8.isVoipCallActive();
        if (active && !this.voipCallFlagged) {
          this.voipCallFlagged = true;
          violationBus.emit(
            "VOIP_CALL_DETECTED",
            "VoIP call (WhatsApp/Slack/Zoom/etc.) detected during exam",
            void 0,
            "high"
          );
        } else if (!active) {
          this.voipCallFlagged = false;
        }
      } catch (e) {
      }
    };
    this.checkRejectedCalls = async () => {
      try {
        const count = await ExamGuardNative8.getAndClearRejectedCallCount();
        if (count > 0) {
          violationBus.emit(
            "PHONE_CALL_DETECTED",
            `${count} incoming call(s) auto-rejected during exam`,
            { autoRejected: true, count },
            "high"
          );
        }
      } catch (e) {
      }
    };
    this.config = config;
  }
  start() {
    if (!ExamGuardNative8) return;
    const emitter = new import_react_native8.NativeEventEmitter(ExamGuardNative8);
    const callSub = emitter.addListener("onPhoneCallStateChange", (event) => {
      var _a, _b;
      const state = event == null ? void 0 : event.state;
      if (state === "RINGING") {
        violationBus.emit(
          "PHONE_CALL_DETECTED",
          "Incoming call detected during exam",
          __spreadValues({ state }, event),
          "high"
        );
      } else if (state === "OFFHOOK") {
        violationBus.emit(
          "PHONE_CALL_DETECTED",
          "Phone call active during exam",
          __spreadValues({ state }, event),
          "high"
        );
      }
      if (state === "RINGING" || state === "OFFHOOK" || state === "IDLE") {
        (_b = (_a = this.config).onCallStateChange) == null ? void 0 : _b.call(_a, state);
      }
    });
    this.nativeEventSubscriptions.push(callSub);
    if (ExamGuardNative8.startCallMonitor) {
      ExamGuardNative8.startCallMonitor();
    }
    if (import_react_native8.Platform.OS === "android") {
      if (ExamGuardNative8.isVoipCallActive) {
        this.voipPollInterval = setInterval(this.checkVoipCall, 3e3);
      }
      if (this.config.autoRejectIncomingCalls !== false && ExamGuardNative8.setExamCallScreeningActive) {
        ExamGuardNative8.setExamCallScreeningActive(true);
        this.rejectedCallPollInterval = setInterval(this.checkRejectedCalls, 3e3);
      }
    }
  }
  stop() {
    this.nativeEventSubscriptions.forEach((s) => s.remove());
    this.nativeEventSubscriptions = [];
    if (ExamGuardNative8 == null ? void 0 : ExamGuardNative8.stopCallMonitor) {
      ExamGuardNative8.stopCallMonitor();
    }
    if (this.voipPollInterval) {
      clearInterval(this.voipPollInterval);
      this.voipPollInterval = null;
    }
    this.voipCallFlagged = false;
    if (this.rejectedCallPollInterval) {
      clearInterval(this.rejectedCallPollInterval);
      this.rejectedCallPollInterval = null;
    }
    if (ExamGuardNative8 == null ? void 0 : ExamGuardNative8.setExamCallScreeningActive) {
      ExamGuardNative8.setExamCallScreeningActive(false);
    }
  }
};

// src/guards/SystemStateGuard.ts
var import_react_native9 = require("react-native");
var { ExamGuardNative: ExamGuardNative9 } = import_react_native9.NativeModules;
var OVERLAY_PACKAGES = [
  "com.openai.chatgpt",
  "com.google.android.googlequicksearchbox",
  "com.anthropic.claude",
  "com.microsoft.copilot",
  "com.perplexity.app",
  "com.facebook.orca",
  // Messenger bubbles
  "com.google.android.talk"
  // Google Chat bubbles
];
var SCREEN_SHARING_PACKAGES = [
  "com.google.android.apps.meetings",
  // Google Meet
  "us.zoom.videomeetings",
  // Zoom
  "com.microsoft.teams",
  // Teams
  "com.discord",
  // Discord
  "com.anydesk.anydeskandroid",
  // AnyDesk
  "com.teamviewer.teamviewer"
  // TeamViewer
];
var APP_CLONER_PACKAGES = [
  "com.lbe.parallel.intl",
  // Parallel Space
  "com.excelliance.dualaid",
  // Dual Space
  "com.ludashi.dualspace",
  // Dual Space
  "com.polestar.cloner",
  // App Cloner
  "com.applisto.appcloner",
  // App Cloner
  "com.fenomen.cloner"
];
var SystemStateGuard = class {
  constructor() {
    this.pollInterval = null;
    this.nativeEventSubscriptions = [];
    this.wifiInitiallyEnabled = null;
    this.wifiDisabledFlagged = false;
    this.runChecks = async () => {
      var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k;
      if (!ExamGuardNative9) return;
      try {
        const splitScreen = await ((_a = ExamGuardNative9.isInSplitScreenMode) == null ? void 0 : _a.call(ExamGuardNative9));
        if (splitScreen) {
          violationBus.emit("SPLIT_SCREEN_DETECTED", "App is in split screen / multi-window mode", void 0, "critical");
        }
      } catch (e) {
      }
      try {
        const vpn = await ((_b = ExamGuardNative9.isVpnActive) == null ? void 0 : _b.call(ExamGuardNative9));
        if (vpn) {
          violationBus.emit("VPN_DETECTED", "VPN connection detected during exam", void 0, "high");
        }
      } catch (e) {
      }
      try {
        const hotspot = await ((_c = ExamGuardNative9.isHotspotEnabled) == null ? void 0 : _c.call(ExamGuardNative9));
        if (hotspot) {
          violationBus.emit("HOTSPOT_SHARING_DETECTED", "Mobile hotspot is enabled during exam", void 0, "medium");
        }
      } catch (e) {
      }
      try {
        const mockLocation = await ((_d = ExamGuardNative9.isMockLocationEnabled) == null ? void 0 : _d.call(ExamGuardNative9));
        if (mockLocation) {
          violationBus.emit("MOCK_LOCATION_DETECTED", "Mock location app is active", void 0, "high");
        }
      } catch (e) {
      }
      try {
        const keyboardConnected = await ((_e = ExamGuardNative9.isPhysicalKeyboardConnected) == null ? void 0 : _e.call(ExamGuardNative9));
        if (keyboardConnected) {
          violationBus.emit("PHYSICAL_KEYBOARD_DETECTED", "Physical keyboard connected during exam", void 0, "medium");
        }
      } catch (e) {
      }
      if (import_react_native9.Platform.OS === "android") {
        try {
          const wifiEnabled = await ((_f = ExamGuardNative9.isWifiEnabled) == null ? void 0 : _f.call(ExamGuardNative9));
          if (this.wifiInitiallyEnabled === null) {
            this.wifiInitiallyEnabled = wifiEnabled;
          } else if (wifiEnabled) {
            this.wifiDisabledFlagged = false;
          } else if (this.wifiInitiallyEnabled && !this.wifiDisabledFlagged) {
            this.wifiDisabledFlagged = true;
            violationBus.emit("WIFI_DISABLED_DURING_EXAM", "Wi-Fi was disabled during the exam", void 0, "medium");
          }
        } catch (e) {
        }
      }
      try {
        const packageName = await ((_g = ExamGuardNative9.getForegroundApp) == null ? void 0 : _g.call(ExamGuardNative9));
        if (!packageName) return;
        const isOverlay = OVERLAY_PACKAGES.some((p) => packageName.includes(p));
        if (isOverlay) {
          violationBus.emit("OVERLAY_APP_DETECTED", "Overlay/floating app detected: " + packageName, { packageName }, "critical");
        }
        const isScreenSharing = SCREEN_SHARING_PACKAGES.some((p) => packageName.includes(p));
        if (isScreenSharing) {
          violationBus.emit("SCREEN_SHARING_DETECTED", "Screen sharing app detected: " + packageName, { packageName }, "critical");
        }
        const isCloner = APP_CLONER_PACKAGES.some((p) => packageName.includes(p));
        if (isCloner) {
          violationBus.emit("APP_CLONER_DETECTED", "App cloner detected: " + packageName, { packageName }, "critical");
        }
      } catch (e) {
      }
      if (import_react_native9.Platform.OS === "ios") {
        try {
          const micInUse = await ((_h = ExamGuardNative9.isMicrophoneInUse) == null ? void 0 : _h.call(ExamGuardNative9));
          if (micInUse) {
            violationBus.emit("OVERLAY_APP_DETECTED", "Another app is using the microphone during exam", void 0, "critical");
          }
        } catch (e) {
        }
        try {
          const screenRecording = await ((_i = ExamGuardNative9.isScreenBeingRecorded) == null ? void 0 : _i.call(ExamGuardNative9));
          if (screenRecording) {
            violationBus.emit("SCREEN_RECORD_STARTED", "Screen is being recorded during exam", void 0, "critical");
          }
        } catch (e) {
        }
      }
      try {
        const installedPackages = (_k = await ((_j = ExamGuardNative9.getInstalledPackages) == null ? void 0 : _j.call(ExamGuardNative9))) != null ? _k : [];
        const cloner = installedPackages.find((p) => APP_CLONER_PACKAGES.some((c) => p.includes(c)));
        if (cloner) {
          violationBus.emit("APP_CLONER_DETECTED", "App cloner installed on device: " + cloner, { packageName: cloner }, "critical");
        }
      } catch (e) {
      }
    };
  }
  start() {
    this.runChecks();
    this.pollInterval = setInterval(this.runChecks, 3e3);
    this.listenForNativeEvents();
    if (import_react_native9.Platform.OS === "ios") {
      this.startIOSMonitors();
    }
  }
  stop() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
    this.nativeEventSubscriptions.forEach((s) => s.remove());
    this.nativeEventSubscriptions = [];
    if (ExamGuardNative9 == null ? void 0 : ExamGuardNative9.stopSystemMonitor) {
      ExamGuardNative9.stopSystemMonitor();
    }
  }
  listenForNativeEvents() {
    if (!ExamGuardNative9) return;
    const emitter = new import_react_native9.NativeEventEmitter(ExamGuardNative9);
    const splitSub = emitter.addListener("onSplitScreenDetected", () => {
      violationBus.emit("SPLIT_SCREEN_DETECTED", "Split screen / multi-window mode detected", void 0, "critical");
    });
    const displaySub = emitter.addListener("onExternalDisplayConnected", (e) => {
      violationBus.emit("EXTERNAL_DISPLAY_DETECTED", "External display connected during exam", e, "critical");
    });
    const bluetoothSub = emitter.addListener("onBluetoothDeviceConnected", (e) => {
      var _a;
      violationBus.emit("BLUETOOTH_DEVICE_CONNECTED", "Bluetooth device connected: " + ((_a = e == null ? void 0 : e.name) != null ? _a : "unknown"), e, "medium");
    });
    this.nativeEventSubscriptions.push(splitSub, displaySub, bluetoothSub);
    if (ExamGuardNative9.startSystemMonitor) {
      ExamGuardNative9.startSystemMonitor();
    }
  }
  startIOSMonitors() {
    if (!ExamGuardNative9) return;
    if (ExamGuardNative9.startBluetoothMonitor) ExamGuardNative9.startBluetoothMonitor();
  }
};

// src/guards/KioskGuard.ts
var import_react_native10 = require("react-native");
var { ExamGuardNative: ExamGuardNative10 } = import_react_native10.NativeModules;
var TICK_MS = 500;
var ENGAGE_COOLDOWN_MS = 5e3;
var EXIT_ATTEMPTS = 8;
var EXIT_RETRY_MS = 250;
var KioskGuard = class {
  constructor(config = {}) {
    this.config = config;
    this.tickInterval = null;
    this.appStateSub = null;
    this.stopped = false;
    /** Last reason reported, so a persistent loss doesn't spam the callback every tick. */
    this.reported = null;
    /** True once the pin has actually been established at least once (isInKioskMode returned true).
     *  Until then, isInKioskMode being false is the EXPECTED "waiting for the student to confirm the
     *  system 'Screen pinning → Got it' prompt" state — NOT the student unpinning. Reporting UNPINNED
     *  in that window is a self-inflicted CRITICAL violation on every entry (Android, non-Device-
     *  Owner), so we gate the UNPINNED report on this. A real unpin (everPinned already true) still
     *  reports. */
    this.everPinned = false;
    /** Timestamp (ms) of the last enterKioskMode ATTEMPT — throttles re-engagement so a
     *  non-Device-Owner consent prompt isn't re-fired every tick (see ENGAGE_COOLDOWN_MS). */
    this.lastEngageAt = 0;
  }
  start() {
    this.stopped = false;
    if (this.config.disableKiosk) return;
    this.engage();
    this.tickInterval = setInterval(() => {
      if (ExamGuardNative10 == null ? void 0 : ExamGuardNative10.collapseNotificationPanel) {
        ExamGuardNative10.collapseNotificationPanel();
      }
      void this.reassert();
    }, TICK_MS);
    this.appStateSub = import_react_native10.AppState.addEventListener("change", (s) => {
      if (s === "active") void this.reassert();
    });
  }
  engage() {
    var _a, _b, _c, _d;
    if (this.stopped || ((_b = (_a = this.config).isExamEnding) == null ? void 0 : _b.call(_a))) return;
    const now = Date.now();
    if (now - this.lastEngageAt < ENGAGE_COOLDOWN_MS) return;
    this.lastEngageAt = now;
    if (ExamGuardNative10 == null ? void 0 : ExamGuardNative10.enterKioskModeWithAdmin) {
      try {
        (_d = (_c = this.config).onKioskPrompt) == null ? void 0 : _d.call(_c);
      } catch (e) {
      }
      ExamGuardNative10.enterKioskModeWithAdmin();
    }
  }
  /** Report a lost lockdown once per episode (cleared when it's restored). */
  report(reason) {
    var _a, _b;
    if (this.reported === reason) return;
    this.reported = reason;
    violationBus.emit(
      "KIOSK_DISABLED",
      reason === "GUIDED_ACCESS_OFF" ? "Guided Access was turned off during the exam" : reason === "DEVICE_ADMIN_OFF" ? "Device Admin was revoked \u2014 the exam can no longer be pinned" : "The exam was unpinned from the screen",
      { reason },
      "critical"
    );
    (_b = (_a = this.config).onLockdownLost) == null ? void 0 : _b.call(_a, reason);
  }
  /** Lockdown is back in force — tell the app (so it can drop any blocking UI) and re-arm
   *  reporting for a future loss. */
  clearReport() {
    var _a, _b;
    if (this.reported === null) return;
    this.reported = null;
    (_b = (_a = this.config).onLockdownRestored) == null ? void 0 : _b.call(_a);
  }
  /** Re-assert the lockdown if it's no longer in force. Never throws.
   *  Skipped entirely while the exam is finishing (see config.isExamEnding): on a device that
   *  is NOT Device Owner, startLockTask() shows the system "Screen pinning → Got it" prompt
   *  instead of pinning immediately. If that prompt is raised as the test auto-submits, the
   *  student can confirm it AFTER we've navigated away — pinning them on the results screen.
   *  NOTE the `stopped` re-checks after every await: stop() can land mid-flight (the student
   *  submitted / navigated away), and acting on a stale reading would re-pin the app AFTER
   *  exitKioskMode() — leaving it pinned on whatever screen came next. */
  async reassert() {
    var _a, _b, _c, _d, _e;
    if (this.stopped || !ExamGuardNative10) return;
    if ((_b = (_a = this.config).isExamEnding) == null ? void 0 : _b.call(_a)) return;
    try {
      if (import_react_native10.Platform.OS === "ios") {
        const active = await ((_c = ExamGuardNative10.isGuidedAccessEnabled) == null ? void 0 : _c.call(ExamGuardNative10));
        if (this.stopped) return;
        if (active) this.clearReport();
        else this.report("GUIDED_ACCESS_OFF");
        return;
      }
      const pinned = await ((_d = ExamGuardNative10.isInKioskMode) == null ? void 0 : _d.call(ExamGuardNative10));
      if (this.stopped) return;
      if (pinned) {
        this.everPinned = true;
        this.clearReport();
        return;
      }
      const adminActive = await ((_e = ExamGuardNative10.isDeviceAdminActive) == null ? void 0 : _e.call(ExamGuardNative10));
      if (this.stopped) return;
      if (adminActive) {
        if (this.everPinned) this.report("UNPINNED");
        this.engage();
      } else {
        this.report("DEVICE_ADMIN_OFF");
      }
    } catch (e) {
    }
  }
  stop() {
    var _a;
    this.stopped = true;
    this.reported = null;
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
    (_a = this.appStateSub) == null ? void 0 : _a.remove();
    this.appStateSub = null;
    if (!this.config.disableKiosk) void this.forceExit();
  }
  /**
   * Leave the lockdown and VERIFY it actually happened, retrying if not.
   *
   * A single fire-and-forget exitKioskMode() is not enough. Native does:
   *     Activity a = getCurrentActivity(); if (a == null) return;   // silent no-op
   * so if the activity is momentarily unavailable during the submit/navigation transition,
   * the exit is dropped and the app stays PINNED on the next screen with nothing left running
   * to correct it (the tick + AppState listener are gone by now). A queued startLockTask from
   * a re-pin that was in flight when stop() ran can also land after the exit.
   *
   * So: exit, confirm with isInKioskMode, and retry a few times. Idempotent — stopLockTask on
   * an already-unpinned activity is a no-op.
   */
  async forceExit() {
    var _a;
    if (!(ExamGuardNative10 == null ? void 0 : ExamGuardNative10.exitKioskMode)) return;
    for (let attempt = 0; attempt < EXIT_ATTEMPTS; attempt += 1) {
      try {
        ExamGuardNative10.exitKioskMode();
        if (import_react_native10.Platform.OS === "ios") return;
        await new Promise((r) => setTimeout(r, EXIT_RETRY_MS));
        const stillPinned = await ((_a = ExamGuardNative10.isInKioskMode) == null ? void 0 : _a.call(ExamGuardNative10));
        if (!stillPinned) return;
      } catch (e) {
        return;
      }
    }
  }
};

// src/guards/ProcessMonitorGuard.ts
var import_react_native11 = require("react-native");
var { ExamGuardNative: ExamGuardNative11 } = import_react_native11.NativeModules;
var AI_APP_BLACKLIST = [
  // AI Chatbots
  "com.openai.chatgpt",
  "com.anthropic.claude",
  "com.google.android.googlequicksearchbox",
  "com.google.android.apps.bard",
  "com.microsoft.copilot",
  "com.perplexity.app",
  "com.inflection.pi",
  "com.character.ai",
  // AI Writing
  "com.grammarly.android.keyboard",
  "com.wordtune.editor",
  "com.jasper.ai",
  // AI Search
  "com.you.browser",
  "com.opera.browser",
  // Screen sharing / Remote access
  "com.anydesk.anydeskandroid",
  "com.teamviewer.teamviewer",
  "com.realvnc.viewer.android",
  "com.logmein.rescuereceiver",
  // AI Assistants
  "com.amazon.alexa",
  "com.samsung.android.bixby.agent",
  "com.huawei.vassistant",
  // Cheating tools
  "com.lbe.parallel.intl",
  "com.excelliance.dualaid",
  "com.ludashi.dualspace"
];
var ProcessMonitorGuard = class {
  constructor() {
    this.pollInterval = null;
    this.detectedProcesses = /* @__PURE__ */ new Set();
    this.detectedServices = /* @__PURE__ */ new Set();
    this.runChecks = async () => {
      await this.checkRunningProcesses();
      await this.checkRunningServices();
    };
    this.checkRunningProcesses = async () => {
      if (!(ExamGuardNative11 == null ? void 0 : ExamGuardNative11.getRunningProcesses)) return;
      try {
        const processes = await ExamGuardNative11.getRunningProcesses();
        for (const process of processes) {
          const matched = AI_APP_BLACKLIST.find(
            (app) => process.processName.toLowerCase().includes(app.toLowerCase())
          );
          if (matched && !this.detectedProcesses.has(process.processName)) {
            this.detectedProcesses.add(process.processName);
            violationBus.emit(
              "SUSPICIOUS_APP_FOREGROUND",
              "AI app detected in running processes: " + process.processName,
              { processName: process.processName, importance: process.importance },
              "critical"
            );
          }
        }
      } catch (e) {
      }
    };
    this.checkRunningServices = async () => {
      if (!(ExamGuardNative11 == null ? void 0 : ExamGuardNative11.getRunningServices)) return;
      try {
        const services = await ExamGuardNative11.getRunningServices();
        for (const service of services) {
          const matched = AI_APP_BLACKLIST.find(
            (app) => service.service.toLowerCase().includes(app.toLowerCase()) || service.process.toLowerCase().includes(app.toLowerCase())
          );
          if (matched && !this.detectedServices.has(service.service)) {
            this.detectedServices.add(service.service);
            violationBus.emit(
              "SUSPICIOUS_APP_FOREGROUND",
              "AI app service running in background: " + service.service,
              { service: service.service, process: service.process, foreground: service.foreground },
              "high"
            );
          }
        }
      } catch (e) {
      }
    };
  }
  start() {
    this.runChecks();
    this.pollInterval = setInterval(this.runChecks, 5e3);
  }
  stop() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
    this.detectedProcesses.clear();
    this.detectedServices.clear();
  }
};

// src/guards/IntegrityGuard.ts
var import_react_native12 = require("react-native");
var { ExamGuardNative: ExamGuardNative12 } = import_react_native12.NativeModules;
var IntegrityGuard = class {
  constructor(config) {
    this.checkInterval = null;
    this.runChecks = async () => {
      var _a, _b, _c;
      if (!ExamGuardNative12) return;
      try {
        const isEmulator = await ((_a = ExamGuardNative12.isRunningOnEmulator) == null ? void 0 : _a.call(ExamGuardNative12));
        if (isEmulator) {
          violationBus.emit(
            "EMULATOR_DETECTED",
            "Exam is running on an emulator or virtual device",
            void 0,
            "critical"
          );
        }
      } catch (e) {
      }
      const expectedHashes = this.config.expectedSignatureHashes;
      if (import_react_native12.Platform.OS === "android" && expectedHashes && expectedHashes.length > 0) {
        try {
          const actualHashes = (_c = await ((_b = ExamGuardNative12.getAppSignatureHashes) == null ? void 0 : _b.call(ExamGuardNative12))) != null ? _c : [];
          const normalizedExpected = expectedHashes.map((h) => h.toLowerCase());
          const matches = actualHashes.some((h) => normalizedExpected.includes(h.toLowerCase()));
          if (actualHashes.length > 0 && !matches) {
            violationBus.emit(
              "APP_INTEGRITY_COMPROMISED",
              "Installed app signature does not match the expected build \u2014 app may have been repackaged",
              { actualHashes },
              "critical"
            );
          }
        } catch (e) {
        }
      }
    };
    this.config = config;
  }
  start() {
    this.runChecks();
    this.checkInterval = setInterval(this.runChecks, 3e4);
  }
  stop() {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
  }
};

// src/ExamSessionGuard.tsx
function ExamSessionGuard({
  children,
  examId,
  candidateId,
  config = {}
}) {
  const guardsRef = (0, import_react2.useRef)(null);
  (0, import_react2.useEffect)(() => {
    violationBus.clearLog();
    const guards = {
      app: new AppMonitorGuard(config),
      screen: new ScreenLockGuard(),
      clipboard: new ClipboardGuard(),
      network: new NetworkMonitorGuard(config),
      devtools: new DevToolsGuard(),
      accessibility: new AccessibilityGuard(),
      voiceAssistant: new VoiceAssistantGuard(),
      call: new CallDetectionGuard(config),
      system: new SystemStateGuard(),
      // Needs the config: it re-asserts the lockdown, reports losses via onLockdownLost,
      // and honours disableKiosk / isExamEnding.
      kiosk: new KioskGuard(config),
      process: new ProcessMonitorGuard(),
      integrity: new IntegrityGuard(config)
    };
    guardsRef.current = guards;
    guards.screen.start();
    guards.kiosk.start();
    if (!config.disableMonitoring) {
      guards.app.start();
      guards.clipboard.start();
      guards.network.start();
      guards.devtools.start();
      guards.accessibility.start();
      guards.voiceAssistant.start();
      guards.call.start();
      guards.system.start();
      guards.process.start();
      guards.integrity.start();
    }
    return () => {
      guards.app.stop();
      guards.screen.stop();
      guards.clipboard.stop();
      guards.network.stop();
      guards.devtools.stop();
      guards.accessibility.stop();
      guards.voiceAssistant.stop();
      guards.call.stop();
      guards.system.stop();
      guards.kiosk.stop();
      guards.process.stop();
      guards.integrity.stop();
    };
  }, [examId]);
  return /* @__PURE__ */ import_react2.default.createElement(ExamGuardProvider, { examId, candidateId, config }, /* @__PURE__ */ import_react2.default.createElement(import_react_native13.View, { style: styles.container }, children));
}
var styles = import_react_native13.StyleSheet.create({
  container: {
    flex: 1
  }
});

// src/ViolationBanner.tsx
var import_react3 = __toESM(require("react"));
var import_react_native14 = require("react-native");
var SEVERITY_COLORS = {
  low: "#F59E0B",
  medium: "#F97316",
  high: "#EF4444",
  critical: "#7C3AED"
};
var SEVERITY_LABELS = {
  low: "Notice",
  medium: "Warning",
  high: "Alert",
  critical: "\u26A0 Critical Violation"
};
function ViolationBanner({
  autoDismissMs = 4e3,
  showCount = true
}) {
  const { violations, criticalCount } = useExamSession();
  const [currentAlert, setCurrentAlert] = (0, import_react3.useState)(null);
  const translateY = (0, import_react3.useRef)(new import_react_native14.Animated.Value(-100)).current;
  const dismissTimer = (0, import_react3.useRef)(null);
  const lastShownId = (0, import_react3.useRef)(null);
  const dismissBanner = (0, import_react3.useCallback)(() => {
    import_react_native14.Animated.timing(translateY, {
      toValue: -120,
      duration: 250,
      useNativeDriver: true
    }).start(() => setCurrentAlert(null));
  }, [translateY]);
  (0, import_react3.useEffect)(() => {
    if (violations.length === 0) return;
    const latest = violations[violations.length - 1];
    if (latest.id === lastShownId.current) return;
    lastShownId.current = latest.id;
    setCurrentAlert(latest);
    import_react_native14.Animated.spring(translateY, {
      toValue: 0,
      useNativeDriver: true,
      tension: 100,
      friction: 8
    }).start();
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    dismissTimer.current = setTimeout(dismissBanner, autoDismissMs);
  }, [violations, autoDismissMs, dismissBanner, translateY]);
  if (!currentAlert) return null;
  const color = SEVERITY_COLORS[currentAlert.severity];
  const label = SEVERITY_LABELS[currentAlert.severity];
  return /* @__PURE__ */ import_react3.default.createElement(
    import_react_native14.Animated.View,
    {
      style: [styles2.container, { borderLeftColor: color, transform: [{ translateY }] }]
    },
    /* @__PURE__ */ import_react3.default.createElement(import_react_native14.View, { style: styles2.header }, /* @__PURE__ */ import_react3.default.createElement(import_react_native14.Text, { style: [styles2.severityLabel, { color }] }, label), showCount && violations.length > 1 && /* @__PURE__ */ import_react3.default.createElement(import_react_native14.Text, { style: styles2.count }, violations.length, " total violations"), /* @__PURE__ */ import_react3.default.createElement(import_react_native14.TouchableOpacity, { onPress: dismissBanner, style: styles2.dismissButton }, /* @__PURE__ */ import_react3.default.createElement(import_react_native14.Text, { style: styles2.dismissText }, "\u2715"))),
    /* @__PURE__ */ import_react3.default.createElement(import_react_native14.Text, { style: styles2.description, numberOfLines: 2 }, currentAlert.description),
    criticalCount > 0 && /* @__PURE__ */ import_react3.default.createElement(import_react_native14.Text, { style: styles2.warningFooter }, criticalCount, " critical violation", criticalCount > 1 ? "s" : "", " recorded. This exam may be flagged for review.")
  );
}
var styles2 = import_react_native14.StyleSheet.create({
  container: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: "#1a1a2e",
    borderLeftWidth: 4,
    paddingHorizontal: 16,
    paddingVertical: 12,
    zIndex: 9999,
    elevation: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4
  },
  severityLabel: {
    fontSize: 13,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    flex: 1
  },
  count: {
    fontSize: 11,
    color: "#94A3B8",
    marginRight: 8
  },
  dismissButton: {
    padding: 4
  },
  dismissText: {
    color: "#64748B",
    fontSize: 14,
    fontWeight: "600"
  },
  description: {
    color: "#E2E8F0",
    fontSize: 13,
    lineHeight: 18
  },
  warningFooter: {
    color: "#F87171",
    fontSize: 11,
    marginTop: 6,
    fontStyle: "italic"
  }
});

// src/utils/PreFlightCheck.ts
var import_react_native15 = require("react-native");
var { ExamGuardNative: ExamGuardNative13 } = import_react_native15.NativeModules;
async function runPreFlightCheck(options = {}) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _A;
  const failures = [];
  if (!ExamGuardNative13) return { passed: true, failures };
  try {
    const [callActive, voipActive] = await Promise.all([
      (_a = ExamGuardNative13.isCallActive) == null ? void 0 : _a.call(ExamGuardNative13),
      (_b = ExamGuardNative13.isVoipCallActive) == null ? void 0 : _b.call(ExamGuardNative13)
    ]);
    if (callActive || voipActive) {
      failures.push({
        code: "CALL_IN_PROGRESS",
        message: "A phone or VoIP call is currently active",
        instruction: "End your current call before starting the exam"
      });
    }
  } catch (e) {
  }
  try {
    const isEmulator = await ((_c = ExamGuardNative13.isRunningOnEmulator) == null ? void 0 : _c.call(ExamGuardNative13));
    if (isEmulator) failures.push({
      code: "EMULATOR_DETECTED",
      message: "This exam cannot be taken on an emulator or virtual device",
      instruction: "Please use a physical device to take this exam"
    });
  } catch (e) {
  }
  if (import_react_native15.Platform.OS === "android" && options.expectedSignatureHashes && options.expectedSignatureHashes.length > 0) {
    try {
      const actualHashes = (_e = await ((_d = ExamGuardNative13.getAppSignatureHashes) == null ? void 0 : _d.call(ExamGuardNative13))) != null ? _e : [];
      const normalizedExpected = options.expectedSignatureHashes.map((h) => h.toLowerCase());
      const matches = actualHashes.some((h) => normalizedExpected.includes(h.toLowerCase()));
      if (actualHashes.length > 0 && !matches) {
        failures.push({
          code: "APP_INTEGRITY_COMPROMISED",
          message: "This app does not match the official signed build",
          instruction: "Reinstall the exam app from the official store link"
        });
      }
    } catch (e) {
    }
  }
  if (!isDevBuild) {
    try {
      const usbDebug = await ((_f = ExamGuardNative13.isUsbDebuggingEnabled) == null ? void 0 : _f.call(ExamGuardNative13));
      if (usbDebug) failures.push({ code: "USB_DEBUG_ON", message: "USB Debugging is enabled", instruction: "Settings > Developer Options > turn off USB Debugging" });
    } catch (e) {
    }
    try {
      const devOpts = await ((_g = ExamGuardNative13.isDeveloperOptionsEnabled) == null ? void 0 : _g.call(ExamGuardNative13));
      if (devOpts) failures.push({ code: "DEV_OPTIONS_ON", message: "Developer Options is enabled", instruction: "Settings > Developer Options > turn it off" });
    } catch (e) {
    }
    try {
      const adb = await ((_h = ExamGuardNative13.isAdbConnected) == null ? void 0 : _h.call(ExamGuardNative13));
      if (adb) failures.push({ code: "ADB_CONNECTED", message: "ADB connection is active", instruction: "Disconnect USB cable or disable ADB" });
    } catch (e) {
    }
  }
  try {
    const secure = await ((_i = ExamGuardNative13.isDeviceSecure) == null ? void 0 : _i.call(ExamGuardNative13));
    if (!secure) failures.push({ code: "NO_LOCK_SCREEN", message: "Device has no secure lock screen", instruction: "Settings > Security > Screen Lock > set PIN or password" });
  } catch (e) {
  }
  try {
    const oemSettings = await ((_j = ExamGuardNative13.getOemAssistantSettings) == null ? void 0 : _j.call(ExamGuardNative13));
    if (oemSettings) {
      const voiceService = oemSettings.voice_interaction_service || "";
      const assistant = oemSettings.assistant || "";
      const assistGesture = oemSettings.assist_gesture === "1";
      const pixelSqueeze = oemSettings.pixel_squeeze === "1";
      const samsungHome = oemSettings.samsung_home_long_press === "1";
      const samsungSideKey = oemSettings.samsung_side_key === "android.app.role.ASSISTANT";
      const isGoogleAssistant = voiceService.includes("googlequicksearchbox") || assistant.includes("googlequicksearchbox");
      if (samsungSideKey) failures.push({
        code: "SAMSUNG_SIDE_KEY",
        message: "Samsung side key is set to open Google Assistant",
        instruction: "Settings > Advanced Features > Side key > Press and hold > change to Power off menu"
      });
      if (samsungHome) failures.push({
        code: "SAMSUNG_HOME_KEY",
        message: "Samsung home button long press opens Google Assistant",
        instruction: "Settings > Advanced Features > turn off Hold Home button for assistant"
      });
      if (assistGesture && isGoogleAssistant) failures.push({
        code: "OEM_ASSIST_GESTURE",
        message: "Device gesture is set to open Google Assistant (Motorola/Pixel/OnePlus)",
        instruction: "Settings > System > Gestures > System navigation > disable Assistant gesture"
      });
      if (pixelSqueeze && isGoogleAssistant) failures.push({
        code: "PIXEL_SQUEEZE",
        message: "Squeeze gesture (Active Edge) is set to open Google Assistant",
        instruction: "Settings > System > Gestures > Active Edge > disable or reassign"
      });
    }
  } catch (e) {
  }
  try {
    const sideKey = await ((_k = ExamGuardNative13.isSideKeyGemini) == null ? void 0 : _k.call(ExamGuardNative13));
    if (sideKey) failures.push({ code: "GEMINI_SIDE_KEY", message: "Side key is set to open Gemini or Google Assistant", instruction: "Settings > Advanced Features > Side key > Press and hold > change to Power off menu" });
  } catch (e) {
  }
  try {
    const defaultAssist = await ((_l = ExamGuardNative13.isGeminiDefaultAssistant) == null ? void 0 : _l.call(ExamGuardNative13));
    const sideKey = await ((_m = ExamGuardNative13.isSideKeyGemini) == null ? void 0 : _m.call(ExamGuardNative13));
    if (defaultAssist && sideKey) failures.push({
      code: "GEMINI_DEFAULT_ASSISTANT",
      message: "Google Assistant is active via both default assistant and side key",
      instruction: "Settings > Advanced Features > Side key > Press and hold > change to Power off menu"
    });
  } catch (e) {
  }
  try {
    const qsTiles = (_o = await ((_n = ExamGuardNative13.getQuickSettingsTiles) == null ? void 0 : _n.call(ExamGuardNative13))) != null ? _o : "";
    const aiTiles = ["com.openai.chatgpt", "com.anthropic.claude", "com.perplexity.app"];
    const foundTile = aiTiles.find((tile) => qsTiles.includes(tile));
    if (foundTile) failures.push({ code: "AI_QUICK_SETTINGS_TILE", message: "AI app tile found in Quick Settings panel", instruction: "Pull down notification panel > hold the AI tile > drag it out to remove it" });
  } catch (e) {
  }
  try {
    const vpn = await ((_p = ExamGuardNative13.isVpnActive) == null ? void 0 : _p.call(ExamGuardNative13));
    if (vpn) failures.push({ code: "VPN_ACTIVE", message: "VPN is active on this device", instruction: "Disconnect your VPN before starting the exam" });
  } catch (e) {
  }
  try {
    const mock = await ((_q = ExamGuardNative13.isMockLocationEnabled) == null ? void 0 : _q.call(ExamGuardNative13));
    if (mock) failures.push({ code: "MOCK_LOCATION", message: "Mock location is enabled", instruction: "Settings > Developer Options > disable Mock location app" });
  } catch (e) {
  }
  try {
    const installedPackages = (_s = await ((_r = ExamGuardNative13.getInstalledPackages) == null ? void 0 : _r.call(ExamGuardNative13))) != null ? _s : [];
    const clonerPackages = ["com.lbe.parallel.intl", "com.excelliance.dualaid", "com.ludashi.dualspace", "com.polestar.cloner", "com.applisto.appcloner"];
    const found = installedPackages.find((p) => clonerPackages.some((c) => p.includes(c)));
    if (found) failures.push({ code: "APP_CLONER_INSTALLED", message: "App cloner is installed on this device", instruction: "Uninstall app cloner apps before taking the exam" });
  } catch (e) {
  }
  try {
    const processes = (_u = await ((_t = ExamGuardNative13.getRunningProcesses) == null ? void 0 : _t.call(ExamGuardNative13))) != null ? _u : [];
    const aiBlacklist = ["com.openai.chatgpt", "com.anthropic.claude", "com.google.android.apps.bard", "com.microsoft.copilot", "com.perplexity.app", "com.character.ai"];
    const foundProcess = processes.find((p) => aiBlacklist.some((a) => {
      var _a2;
      return (_a2 = p.processName) == null ? void 0 : _a2.includes(a);
    }));
    if (foundProcess) failures.push({
      code: "AI_PROCESS_RUNNING",
      message: "AI app is currently running: " + foundProcess.processName,
      instruction: "Close and force stop the AI app before starting the exam. Settings > Apps > [App Name] > Force Stop"
    });
  } catch (e) {
  }
  try {
    const services = (_w = await ((_v = ExamGuardNative13.getRunningServices) == null ? void 0 : _v.call(ExamGuardNative13))) != null ? _w : [];
    const aiBlacklist = ["com.openai.chatgpt", "com.anthropic.claude", "com.google.android.apps.bard", "com.microsoft.copilot", "com.perplexity.app"];
    const foundService = services.find((s) => aiBlacklist.some((a) => {
      var _a2, _b2;
      return ((_a2 = s.service) == null ? void 0 : _a2.includes(a)) || ((_b2 = s.process) == null ? void 0 : _b2.includes(a));
    }));
    if (foundService) failures.push({
      code: "AI_SERVICE_RUNNING",
      message: "AI app service is active in background: " + foundService.service,
      instruction: "Force stop the AI app. Settings > Apps > [App Name] > Force Stop"
    });
  } catch (e) {
  }
  if (import_react_native15.Platform.OS === "ios") {
    try {
      const guidedAccess = await ((_x = ExamGuardNative13.isGuidedAccessEnabled) == null ? void 0 : _x.call(ExamGuardNative13));
      if (!guidedAccess) failures.push({
        code: "GUIDED_ACCESS_OFF",
        message: "Guided Access is not enabled",
        instruction: "Settings > Accessibility > Guided Access > turn ON. Then triple-click the side button when starting exam to lock the app"
      });
    } catch (e) {
    }
    try {
      const recording = await ((_y = ExamGuardNative13.isScreenBeingRecorded) == null ? void 0 : _y.call(ExamGuardNative13));
      if (recording) failures.push({
        code: "SCREEN_RECORDING",
        message: "Screen is currently being recorded",
        instruction: "Stop screen recording before starting the exam"
      });
    } catch (e) {
    }
  } else {
    try {
      const adminActive = await ((_z = ExamGuardNative13.isDeviceAdminActive) == null ? void 0 : _z.call(ExamGuardNative13));
      if (!adminActive) failures.push({ code: "DEVICE_ADMIN_OFF", message: "Exam Guard Device Admin is not enabled", instruction: "Tap the Grant Admin button to enable kiosk mode for secure exam taking" });
    } catch (e) {
    }
    try {
      const dndAccess = await ((_A = ExamGuardNative13.isNotificationPolicyAccessGranted) == null ? void 0 : _A.call(ExamGuardNative13));
      if (!dndAccess) failures.push({
        code: "DND_ACCESS_MISSING",
        message: "Do Not Disturb access is not granted",
        instruction: "Settings > Apps > Special app access > Do Not Disturb access > allow this app, so incoming calls are fully silenced instead of just vibrating"
      });
    } catch (e) {
    }
  }
  return { passed: failures.length === 0, failures };
}

// src/utils/requestExamAdmin.ts
var import_react_native16 = require("react-native");
var { ExamGuardNative: ExamGuardNative14 } = import_react_native16.NativeModules;
function requestExamAdmin() {
  var _a;
  if (import_react_native16.Platform.OS === "android") {
    (_a = ExamGuardNative14 == null ? void 0 : ExamGuardNative14.requestDeviceAdmin) == null ? void 0 : _a.call(ExamGuardNative14);
  }
}

// src/utils/requestPermissions.ts
var import_react_native17 = require("react-native");
var { ExamGuardNative: ExamGuardNative15 } = import_react_native17.NativeModules;
async function isDndAccessGranted() {
  var _a;
  if (import_react_native17.Platform.OS !== "android") return true;
  try {
    return !!await ((_a = ExamGuardNative15 == null ? void 0 : ExamGuardNative15.isNotificationPolicyAccessGranted) == null ? void 0 : _a.call(ExamGuardNative15));
  } catch (e) {
    return true;
  }
}
function requestDndAccess() {
  var _a;
  if (import_react_native17.Platform.OS === "android") {
    (_a = ExamGuardNative15 == null ? void 0 : ExamGuardNative15.requestNotificationPolicyAccess) == null ? void 0 : _a.call(ExamGuardNative15);
  }
}
async function isGuidedAccessActive() {
  var _a;
  if (import_react_native17.Platform.OS !== "ios") return false;
  try {
    return !!await ((_a = ExamGuardNative15 == null ? void 0 : ExamGuardNative15.isGuidedAccessEnabled) == null ? void 0 : _a.call(ExamGuardNative15));
  } catch (e) {
    return false;
  }
}
function requestCallScreeningRole() {
  var _a;
  if (import_react_native17.Platform.OS === "android") {
    (_a = ExamGuardNative15 == null ? void 0 : ExamGuardNative15.requestCallScreeningRole) == null ? void 0 : _a.call(ExamGuardNative15);
  }
}
function onGuidedAccessChange(listener) {
  var _a;
  if (import_react_native17.Platform.OS !== "ios" || !ExamGuardNative15) return () => {
  };
  try {
    const emitter = new import_react_native17.NativeEventEmitter(ExamGuardNative15);
    const sub = emitter.addListener(
      "onGuidedAccessStatusChange",
      (e) => listener(!!(e == null ? void 0 : e.active))
    );
    (_a = ExamGuardNative15.startGuidedAccessMonitor) == null ? void 0 : _a.call(ExamGuardNative15);
    return () => {
      var _a2;
      sub.remove();
      (_a2 = ExamGuardNative15.stopGuidedAccessMonitor) == null ? void 0 : _a2.call(ExamGuardNative15);
    };
  } catch (e) {
    return () => {
    };
  }
}

// src/utils/screenCapture.ts
var import_react_native18 = require("react-native");
var { ExamGuardNative: ExamGuardNative16 } = import_react_native18.NativeModules;
function setScreenCaptureBlocked(blocked) {
  var _a;
  (_a = ExamGuardNative16 == null ? void 0 : ExamGuardNative16.enableSecureWindow) == null ? void 0 : _a.call(ExamGuardNative16, blocked);
}
//# sourceMappingURL=index.js.map
