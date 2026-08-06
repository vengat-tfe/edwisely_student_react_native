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
  /** Formatted capture time, e.g. "03:49:52 PM". */
  at: string;
}

type ProctorScope = 'obj' | 'adp';
const key = (scope: ProctorScope, testId: number): string => `proctor:log:${scope}:${testId}`;
// Bound MMKV growth. We keep every raw occurrence (a chatty detector included) up to this many;
// beyond it the oldest are dropped so a runaway signal can't grow the store without limit.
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

const pad2 = (n: number): string => String(n).padStart(2, '0');
const nowLabel = (): string => {
  const d = new Date();
  const ap = d.getHours() >= 12 ? 'PM' : 'AM';
  const h12 = d.getHours() % 12 || 12;
  return `${pad2(h12)}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())} ${ap}`;
};

const appendLog = (scope: ProctorScope, testId: number, label: string): void => {
  if (!testId || !label) return;
  const k = key(scope, testId);
  const list = storage.getObject<ObjProctorLogEntry[]>(k) ?? [];
  list.push({ label, at: nowLabel() });
  if (list.length > MAX) list.splice(0, list.length - MAX);
  storage.setObject<ObjProctorLogEntry[]>(k, list);
};
const readLog = (scope: ProctorScope, testId: number): ObjProctorLogEntry[] =>
  storage.getObject<ObjProctorLogEntry[]>(key(scope, testId)) ?? [];
const clearLog = (scope: ProctorScope, testId: number): void => storage.remove(key(scope, testId));

// ── Objective ──
/** Append one proctoring event to this OBJECTIVE attempt's log (stamped with the current time). */
export const appendObjProctorLog = (testId: number, label: string): void =>
  appendLog('obj', testId, label);
/** Read this OBJECTIVE attempt's proctoring log (empty when none / open-book / cleared). */
export const readObjProctorLog = (testId: number): ObjProctorLogEntry[] => readLog('obj', testId);
/** Clear the OBJECTIVE log — at the start of a FRESH attempt (not on resume). */
export const clearObjProctorLog = (testId: number): void => clearLog('obj', testId);

// ── Adaptive (same storage/format, separate key so ids can't collide with objective) ──
export const appendAdpProctorLog = (testId: number, label: string): void =>
  appendLog('adp', testId, label);
export const readAdpProctorLog = (testId: number): ObjProctorLogEntry[] => readLog('adp', testId);
export const clearAdpProctorLog = (testId: number): void => clearLog('adp', testId);
