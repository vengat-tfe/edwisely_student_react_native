// Objective-exam proctoring log — a per-attempt list of the proctoring events tracked on device,
// shown on the Submitted screen. Unlike the SUBJECTIVE flow (whose log comes from the server's
// getStudentSubjectiveTestResults.proctor_actions), the objective results API is release-gated, so
// its per-event list isn't available at submit time. We therefore accumulate the events on the
// client and persist them in MMKV keyed by test_id — so the log survives the app being killed and
// the exam resumed (the events from before the kill are still there on the Submitted screen).
//
// Lifecycle: cleared at the start of a FRESH attempt (Intro, non-resume); appended to during the
// exam; read on the Submitted screen. A resume keeps the pre-kill events (no clear).
import type { ViolationType } from 'react-native-exam-guard';

import { storage } from '@core/storage';

export interface ObjProctorLogEntry {
  /** Human-readable event label, e.g. "Screenshot taken" / "Left the app #2". */
  label: string;
  /** Formatted time this was LAST seen, e.g. "03:49:52 PM". */
  at: string;
  /** How many times this exact label has occurred. Absent on entries written before the
   *  collapse existed (a resumed attempt across an app update) — treat as 1. */
  count?: number;
  /** Formatted time this was FIRST seen. Equals `at` until it repeats. */
  firstAt?: string;
}

type ProctorScope = 'obj' | 'adp';
const key = (scope: ProctorScope, testId: number): string => `proctor:log:${scope}:${testId}`;
// Bound MMKV growth; beyond this the oldest are dropped. Poll-driven detections are COLLAPSED
// into one counted row (see appendLog), so a chatty detector now occupies a single slot however
// long it persists and can no longer exhaust the cap, pushing the real events out. Discrete
// events still take one slot each, which is the point — they're separate occurrences.
const MAX = 300;

// ViolationType → log label. The AWAY family (app backgrounded / home / recent-apps / split-screen)
// is logged as "Left the app #N" at the call site (it carries the away counter), so it's omitted
// here. Anything not listed falls back to a humanized form of the enum name.
const LABELS: Partial<Record<ViolationType, string>> = {
  BACK_BUTTON_PRESSED: 'Back button pressed',
  SCREENSHOT_TAKEN: 'Screenshot taken',
  SCREEN_RECORD_STARTED: 'Screen recording started',
  SCREEN_MIRROR_DETECTED: 'Screen mirroring detected',
  SCREEN_SHARING_DETECTED: 'Screen sharing detected',
  EXTERNAL_DISPLAY_DETECTED: 'External display connected',
  WIFI_DISABLED_DURING_EXAM: 'Wi-Fi turned off',
  SUSPICIOUS_APP_FOREGROUND: 'Suspicious app opened',
  AI_APP_DETECTED: 'AI app detected',
  AI_API_CALL_DETECTED: 'AI service call detected',
  AI_CLIPBOARD_CONTENT: 'AI content on clipboard',
  AI_ACCESSIBILITY_SERVICE: 'AI accessibility service active',
  USB_DEBUG_ENABLED: 'USB debugging enabled',
  ADB_CONNECTION_DETECTED: 'ADB connection detected',
  DEVELOPER_OPTIONS_ENABLED: 'Developer options enabled',
  MULTI_TOUCH_SUSPICIOUS: 'Suspicious multi-touch',
  DEVICE_NOT_SECURE: 'Device not secured',
  VOICE_ASSISTANT_TRIGGERED: 'Voice assistant triggered',
  PHONE_CALL_DETECTED: 'Incoming call',
  OVERLAY_APP_DETECTED: 'Screen overlay detected',
  VPN_DETECTED: 'VPN detected',
  BLUETOOTH_DEVICE_CONNECTED: 'Bluetooth device connected',
  PHYSICAL_KEYBOARD_DETECTED: 'External keyboard connected',
  MOCK_LOCATION_DETECTED: 'Mock location detected',
  APP_CLONER_DETECTED: 'App cloner detected',
  HOTSPOT_SHARING_DETECTED: 'Hotspot sharing detected',
  EMULATOR_DETECTED: 'Emulator detected',
  APP_INTEGRITY_COMPROMISED: 'App integrity compromised',
  VOIP_CALL_DETECTED: 'VoIP call detected',
  KIOSK_DISABLED: 'Exam lockdown disabled',
};

const humanize = (t: string): string =>
  t
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase());

/** The display label for a device violation. */
export const labelForViolation = (t: ViolationType): string => LABELS[t] ?? humanize(t);

/**
 * Violations the exam-guard library raises from a POLL — it re-checks a device condition on a
 * timer and re-raises for as long as that condition holds, so one VPN produces hundreds of
 * identical violations over an exam. These are the ONLY ones collapsed into a counted row.
 *
 * Everything NOT in this set is a discrete occurrence — a back-button press, a screenshot, a
 * paste, each tab switch — and every one of those stays its own row, because two presses are
 * two events, not one event twice.
 *
 * Derived from the guards' actual behaviour, not from severity: a violation belongs here only
 * if its guard has no internal "already reported" flag.
 *   • SystemStateGuard   (3 s)  VPN · hotspot · mock location · physical keyboard · overlay ·
 *                               screen sharing · app cloner · split screen · iOS screen record
 *   • AppMonitorGuard    (3 s)  AI app · suspicious foreground app
 *   • VoiceAssistantGuard(2 s)  voice assistant in foreground
 *   • AccessibilityGuard (5 s)  suspicious accessibility service
 *   • DevToolsGuard     (10 s)  USB debug · ADB · developer options · no lock screen
 *   • IntegrityGuard    (30 s)  emulator · tampered build
 *   • iOS Bluetooth            re-fires per BLE device DISCOVERED, so it repeats like a poll
 *
 * Deliberately excluded (their guards already report once per episode, or they're genuinely
 * one-off): Wi-Fi disabled, VoIP call, phone call, kiosk/lockdown lost, AI clipboard content,
 * AI API call, back button, screenshot, screen mirror, external display, and the away family.
 */
const POLLED_VIOLATIONS = new Set<ViolationType>([
  'VPN_DETECTED',
  'HOTSPOT_SHARING_DETECTED',
  'MOCK_LOCATION_DETECTED',
  'PHYSICAL_KEYBOARD_DETECTED',
  'OVERLAY_APP_DETECTED',
  'SCREEN_SHARING_DETECTED',
  'APP_CLONER_DETECTED',
  'SPLIT_SCREEN_DETECTED',
  'SCREEN_RECORD_STARTED',
  'AI_APP_DETECTED',
  'SUSPICIOUS_APP_FOREGROUND',
  'VOICE_ASSISTANT_TRIGGERED',
  'AI_ACCESSIBILITY_SERVICE',
  'USB_DEBUG_ENABLED',
  'ADB_CONNECTION_DETECTED',
  'DEVELOPER_OPTIONS_ENABLED',
  'DEVICE_NOT_SECURE',
  'EMULATOR_DETECTED',
  'APP_INTEGRITY_COMPROMISED',
  'BLUETOOTH_DEVICE_CONNECTED',
]);

/** True when this violation comes from a poll and so repeats for as long as the condition
 *  holds — the only case where the log collapses repeats into one counted row. */
export const isPolledViolation = (t: ViolationType): boolean => POLLED_VIOLATIONS.has(t);

/** Violation metadata with anything PRIVATE to the student stripped, for telemetry.
 *
 *  ⚠️ ClipboardGuard puts `contentPreview` — the first 100 characters of whatever is on the
 *  student's CLIPBOARD — into an AI_CLIPBOARD_CONTENT violation's metadata. That must never
 *  leave the device: it can hold a password, a message, anything they copied. The length and
 *  source are kept (that's what the detection is actually about); the text is dropped. Always
 *  pass violation metadata through this before reporting it anywhere off-device. */
export const safeViolationMeta = (
  meta?: Record<string, unknown>,
): Record<string, unknown> | undefined => {
  if (!meta || !('contentPreview' in meta)) return meta;
  const { contentPreview: _dropped, ...rest } = meta;
  return rest;
};

const pad2 = (n: number): string => String(n).padStart(2, '0');
const nowLabel = (): string => {
  const d = new Date();
  const ap = d.getHours() >= 12 ? 'PM' : 'AM';
  const h12 = d.getHours() % 12 || 12;
  return `${pad2(h12)}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())} ${ap}`;
};

/**
 * Append one event. Newest-first, and POLL-driven events are collapsed into a counted row.
 *
 * `repeating` (see isPolledViolation) is what decides it, and ONLY poll-driven detections set
 * it. A persistent device condition — VPN up, hotspot on, no lock screen — is re-detected every
 * few seconds for as long as it holds, so appended raw it produced hundreds of identical rows
 * that pushed the real events out of the MAX cap. Collapsed, a repeat bumps `count`, refreshes
 * `at`, and moves the row back to the top, keeping `firstAt` so it reads "on since X, last Y".
 *
 * Everything else appends a NEW row every time, because each occurrence is its own event: two
 * back-button presses are two presses, two screenshots are two screenshots. Collapsing those
 * would hide exactly the behaviour faculty need to see.
 *
 * Entries written before this existed have no `count`/`firstAt` (a resumed attempt across an app
 * update); they read as count 1 and sit below the newer ones. Harmless, and gone next attempt.
 */
const appendLog = (scope: ProctorScope, testId: number, label: string, repeating = false): void => {
  if (!testId || !label) return;
  const k = key(scope, testId);
  const list = storage.getObject<ObjProctorLogEntry[]>(k) ?? [];
  const at = nowLabel();
  const i = repeating ? list.findIndex((e) => e.label === label) : -1;
  if (i >= 0) {
    const [prev] = list.splice(i, 1);
    list.unshift({ label, at, count: (prev?.count ?? 1) + 1, firstAt: prev?.firstAt ?? prev?.at });
  } else {
    list.unshift({ label, at, count: 1, firstAt: at });
  }
  // Newest-first, so the OLDEST now live at the tail — trim from there.
  if (list.length > MAX) list.length = MAX;
  storage.setObject<ObjProctorLogEntry[]>(k, list);
};
const readLog = (scope: ProctorScope, testId: number): ObjProctorLogEntry[] =>
  storage.getObject<ObjProctorLogEntry[]>(key(scope, testId)) ?? [];
const clearLog = (scope: ProctorScope, testId: number): void => storage.remove(key(scope, testId));

// ── Objective ──
/** Append one proctoring event to this OBJECTIVE attempt's log (stamped with the current time).
 *  Pass `repeating` only for a POLL-driven detection — `isPolledViolation(v.type)` — so it
 *  collapses into a counted row instead of adding one row per poll tick. */
export const appendObjProctorLog = (testId: number, label: string, repeating = false): void =>
  appendLog('obj', testId, label, repeating);
/** Read this OBJECTIVE attempt's proctoring log (empty when none / open-book / cleared). */
export const readObjProctorLog = (testId: number): ObjProctorLogEntry[] => readLog('obj', testId);
/** Clear the OBJECTIVE log — at the start of a FRESH attempt (not on resume). */
export const clearObjProctorLog = (testId: number): void => clearLog('obj', testId);

// ── Adaptive (same storage/format, separate key so ids can't collide with objective) ──
export const appendAdpProctorLog = (testId: number, label: string, repeating = false): void =>
  appendLog('adp', testId, label, repeating);
export const readAdpProctorLog = (testId: number): ObjProctorLogEntry[] => readLog('adp', testId);
export const clearAdpProctorLog = (testId: number): void => clearLog('adp', testId);
