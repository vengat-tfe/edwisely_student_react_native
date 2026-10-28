import { Platform } from 'react-native';
import type { ViolationType } from 'react-native-exam-guard';

import { api } from '@core/api';

import type {
  CodingTest,
  CodingTestItem,
  Difficulty,
  Language,
  Problem,
  ProblemResult,
  ProctoringConfig,
  SubmissionRecord,
} from '../types';

// ─── Sphere Engine compiler IDs for endpoint 241fe65b ────────────────────────
export const COMPILER_IDS: Record<Language, number> = {
  JavaScript: 112,
  Python: 116,
  Java: 10,
  'C++': 44,
  C: 11,
};

/** Judge0 takes a language NAME, not the Sphere Engine compiler id (code-execution
 *  handoff §3.1). COMPILER_IDS is still used for `allowed_language_ids` filtering. */
export const JUDGE0_LANGUAGES: Record<Language, string> = {
  JavaScript: 'javascript',
  Python: 'python',
  Java: 'java',
  'C++': 'cpp',
  C: 'c',
};

const ALL_LANGUAGES: Language[] = ['JavaScript', 'Python', 'Java', 'C++', 'C'];

/** JUDGE0_LANGUAGES inverted — getSubmissionHistory reports the compiler by that same lowercase
 *  name (`"python"`, `"cpp"`), so this turns a stored submission back into our own label. */
const LANGUAGE_BY_COMPILER_NAME: Record<string, Language> = Object.fromEntries(
  (Object.entries(JUDGE0_LANGUAGES) as [Language, string][]).map(([lang, name]) => [name, lang]),
);

/** Undefined for a name we don't recognise — `SubmissionRecord.lang` is display-only and the
 *  history row simply omits it, which beats mislabelling someone's submission. */
const languageFromCompilerName = (name: string | undefined): Language | undefined =>
  name ? LANGUAGE_BY_COMPILER_NAME[name.trim().toLowerCase()] : undefined;

// getTestDetails' `allowed_language_ids` restricts a specific test to a subset of
// compilers — filters ALL_LANGUAGES down to just those (in our canonical order),
// rather than trusting the API's own array order or its `allowed_languages[].name`
// labels (which don't match our Language strings exactly, e.g. "Python 3.x").
function languagesFromAllowedIds(allowedIds: number[] | undefined): Language[] {
  if (!allowedIds || allowedIds.length === 0) return ALL_LANGUAGES;
  const allowed = new Set(allowedIds);
  return ALL_LANGUAGES.filter((lang) => allowed.has(COMPILER_IDS[lang]));
}

function difficultyFromLevel(level: number): Difficulty {
  if (level === 1) return 'Easy';
  if (level === 3) return 'Hard';
  return 'Medium';
}

// ─── API response shapes ──────────────────────────────────────────────────────

interface ApiEnvelope<T> {
  status: string;
  message: string;
  data?: T;
}

interface TestDetailsData {
  id: number;
  name: string;
  subject_name: string;
  timeLimit: string; // seconds as string, e.g. "5400"
  no_of_questions: number;
  total_marks: number;
  college_subject_mapping_id: number;
  start_time: string;
  doe: string;
  server_time: string;
  already_started?: boolean;
  remaining_time_seconds?: number;
  // Sphere Engine compiler ids this specific test allows (see COMPILER_IDS below) —
  // absent/empty means no restriction, so every language stays available.
  allowed_language_ids?: number[];
  /** The same allowed languages with the backend's own display names ("Python 3.x", "C").
   *  Documented for completeness but deliberately NOT rendered — the names carry compiler
   *  versions. `allowed_language_ids` → COMPILER_IDS → our own `Language` labels is the
   *  single source for what a student sees (see languagesFromAllowedIds). */
  allowed_languages?: { id: number; name: string }[];
  attempts_used?: number;
  max_attempts?: number;
  /** Attempts left INCLUDING the one about to be started — so `1` means this is the last
   *  one (see the last-attempt banner on the Instructions screen). */
  attempts_remaining?: number;
  /** Faculty reopened the assessment after the student had spent every attempt. Sent on the
   *  403 refusal as `false`; a reopened test has simply been observed WITHOUT the field, which
   *  is why the mapping below also infers it (see `reopened`). */
  is_reopen?: boolean;
  proctoring_config?: {
    mode: string;
    disable_copy_paste: number | boolean;
    disable_tab_switch: number | boolean;
    force_fullscreen: number | boolean;
    lock_tab: number | boolean;
    tab_switch_threshold: number;
    webcam_snapshots: number | boolean;
  };
  /** 0/false ⇒ this test isn't proctored at all, so nothing is reported (the catalog is still
   *  sent). Absent on older responses — treated as enabled, since a proctored test that
   *  predates the field must keep logging. */
  proctoring_enabled?: number | boolean;
  /** Canonical proctoring event catalog — `recordProctorAction`'s REQUIRED `proctor_event_id`
   *  is resolved from this by `event_code` at RUNTIME. Never hardcode an id: the seed values
   *  differ per environment (staging's `monitoringStarted` is 20 — production's need not be). */
  proctoring_events?: { id: number; event_code: string; severity?: string; description?: string }[];
}

// ─── Proctoring event log (recordProctorAction) ──────────────────────────────
// Same contract the web app uses: POST test_id + action + proctor_event_id, one call per
// event. `action` is a free string server-side; `proctor_event_id` is what actually links the
// row to the catalog, so the two must agree (see PROCTOR_* below, where each pairs its own code).

/** The `proctoring_events` catalog codes. Identical union to the objective module's — it's the
 *  same backend catalog, seeded per test, not a coding-specific list. */
export type CodingProctorEventCode =
  | 'fullscreenEntered'
  | 'fullscreenExited'
  | 'tabHidden'
  | 'tabVisible'
  | 'windowFocused'
  | 'windowBlurred'
  | 'navigationAttempted'
  | 'copyAttempted'
  | 'pasteAttempted'
  | 'cutAttempted'
  | 'rightClickAttempted'
  | 'networkDisconnected'
  | 'networkReconnected'
  | 'sessionExpired'
  | 'keyboardShortcutBlocked'
  | 'screenCaptureAttempted'
  | 'multiMonitorDetected'
  | 'autoSubmitTriggered'
  | 'warningIssued'
  | 'monitoringStarted'
  | 'windowResized'
  /** MOBILE-ONLY (id 23; there is no id 22 in the observed catalog). Seeded for the app: the
   *  student dropped the device lockdown mid-test. Named after iOS Guided Access, but it is
   *  equally the code for Android's screen-pinning being switched off — the SDK raises one
   *  KIOSK_DISABLED for both. */
  | 'guidedAccessExited';

/** `action` sent to recordProctorAction — the catalog code itself, matching what the web sends
 *  (`action: "windowBlurred"`, `action: "monitoringStarted"`, …). */
export type CodingProctorAction = CodingProctorEventCode;

/** One reportable event: the `action` string plus the `event_code` its REQUIRED
 *  proctor_event_id is resolved from (at runtime, via the details catalog). */
export interface CodingProctorReport {
  action: CodingProctorAction;
  eventCode: CodingProctorEventCode;
  /** Canonical token sent as `extra_details` — the ViolationType name for an SDK detection
   *  (stamped from the map key below), or a caller-supplied reason for a lifecycle report.
   *  MATCHED SERVER-SIDE, so it stays the exact token; never append free text. */
  detail?: string;
  /**
   * `'once'` — a PERSISTENT device STATE, not a discrete action: no secure lock screen, a VPN
   * up, developer options on, an external display plugged in. The SDK re-raises these on every
   * poll for as long as the condition holds, so a time-window throttle doesn't collapse them —
   * it just spaces the same fact out across the whole test (which is exactly what happened:
   * `DEVICE_NOT_SECURE` logged itself again and again). Reported once per attempt instead; the
   * condition either held or it didn't, and repeats tell faculty nothing new.
   */
  dedupe?: 'once';
}

const report = (code: CodingProctorEventCode): CodingProctorReport => ({
  action: code,
  eventCode: code,
});

/** A persistent-state variant of `report` — see CodingProctorReport.dedupe. */
const stateReport = (code: CodingProctorEventCode): CodingProctorReport => ({
  action: code,
  eventCode: code,
  dedupe: 'once',
});

/** The catalog has no code for the device-integrity family (VPN, USB debug, app cloner, AI
 *  apps, overlays…), so they land as the generic `warningIssued` — the specific violation is
 *  still visible in the log's `action`… which is why THIS one keeps its own action string.
 *
 *  All of them are polled device STATE, hence `dedupe: 'once'`. The reporter keys that on
 *  action + event_code, so a VPN warning still can't be swallowed by an earlier USB-debug one
 *  just because both are filed under `warningIssued`. */
const warn = (action: string): CodingProctorReport => ({
  action: action as CodingProctorAction,
  eventCode: 'warningIssued',
  dedupe: 'once',
});

/**
 * exam-guard violation → recordProctorAction report, or `null` for events reported elsewhere.
 *
 * ⚠️ The APP_BACKGROUNDED family is deliberately `null`: the screen's own AppState listener
 * owns `windowBlurred`/`windowFocused` because it can see BOTH edges (the SDK raises nothing on
 * the way back), and reporting from both places would double-log every tab switch.
 */
const VIOLATION_PROCTOR_BASE: Record<ViolationType, CodingProctorReport | null> = {
  // ── left the exam — see the note above; AppState reports these as windowBlurred/Focused ──
  APP_BACKGROUNDED: null,
  HOME_BUTTON_PRESSED: null,
  RECENT_APPS_PRESSED: null,
  // Split screen doesn't background the app, so AppState never sees it — and shrinking the app
  // to half the display IS the mobile `windowResized`.
  SPLIT_SCREEN_DETECTED: report('windowResized'),
  // ── navigation / capture / display ──
  BACK_BUTTON_PRESSED: report('navigationAttempted'),
  SCREENSHOT_TAKEN: report('screenCaptureAttempted'),
  SCREEN_RECORD_STARTED: report('screenCaptureAttempted'),
  SCREEN_MIRROR_DETECTED: report('screenCaptureAttempted'),
  SCREEN_SHARING_DETECTED: report('screenCaptureAttempted'),
  // Both are polled STATE (a display stays plugged in, Wi-Fi stays off) — once per attempt, or
  // they repeat for as long as the condition lasts. There's no `networkReconnected` violation
  // to pair the second one with, so the log records that it happened, not for how long.
  EXTERNAL_DISPLAY_DETECTED: stateReport('multiMonitorDetected'),
  WIFI_DISABLED_DURING_EXAM: stateReport('networkDisconnected'),
  // Kiosk lockdown dropped mid-test (unpinned / Device Admin revoked / Guided Access ended) —
  // the ONLY real "left full screen" on mobile. Same split as the Subjective exam: iOS has its
  // own catalog code for Guided Access; Android's screen pinning has none, so it goes up as
  // warningIssued with the detection named in extra_details (it used to be labelled "Guided
  // Access exited" on Android too).
  KIOSK_DISABLED: Platform.OS === 'ios' ? report('guidedAccessExited') : warn('KIOSK_DISABLED'),
  // ── device integrity / environment (no dedicated catalog code → warningIssued) ──
  AI_CLIPBOARD_CONTENT: warn('AI_CLIPBOARD_CONTENT'),
  SUSPICIOUS_APP_FOREGROUND: warn('SUSPICIOUS_APP_FOREGROUND'),
  AI_APP_DETECTED: warn('AI_APP_DETECTED'),
  AI_API_CALL_DETECTED: warn('AI_API_CALL_DETECTED'),
  AI_ACCESSIBILITY_SERVICE: warn('AI_ACCESSIBILITY_SERVICE'),
  USB_DEBUG_ENABLED: warn('USB_DEBUG_ENABLED'),
  ADB_CONNECTION_DETECTED: warn('ADB_CONNECTION_DETECTED'),
  DEVELOPER_OPTIONS_ENABLED: warn('DEVELOPER_OPTIONS_ENABLED'),
  MULTI_TOUCH_SUSPICIOUS: warn('MULTI_TOUCH_SUSPICIOUS'),
  DEVICE_NOT_SECURE: warn('DEVICE_NOT_SECURE'),
  VOICE_ASSISTANT_TRIGGERED: warn('VOICE_ASSISTANT_TRIGGERED'),
  PHONE_CALL_DETECTED: warn('PHONE_CALL_DETECTED'),
  OVERLAY_APP_DETECTED: warn('OVERLAY_APP_DETECTED'),
  VPN_DETECTED: warn('VPN_DETECTED'),
  BLUETOOTH_DEVICE_CONNECTED: warn('BLUETOOTH_DEVICE_CONNECTED'),
  PHYSICAL_KEYBOARD_DETECTED: warn('PHYSICAL_KEYBOARD_DETECTED'),
  MOCK_LOCATION_DETECTED: warn('MOCK_LOCATION_DETECTED'),
  APP_CLONER_DETECTED: warn('APP_CLONER_DETECTED'),
  HOTSPOT_SHARING_DETECTED: warn('HOTSPOT_SHARING_DETECTED'),
  EMULATOR_DETECTED: warn('EMULATOR_DETECTED'),
  APP_INTEGRITY_COMPROMISED: warn('APP_INTEGRITY_COMPROMISED'),
  VOIP_CALL_DETECTED: warn('VOIP_CALL_DETECTED'),
};

/** Stamp each report's `detail` with its own ViolationType name, so `extra_details` always
 *  carries the exact detection — including the few whose `action` is a catalog code that hides
 *  it (SPLIT_SCREEN_DETECTED → windowResized, KIOSK_DISABLED → guidedAccessExited). Derived
 *  from the key, so a new ViolationType can never be added without one. */
export const VIOLATION_PROCTOR = Object.fromEntries(
  Object.entries(VIOLATION_PROCTOR_BASE).map(([type, rep]) => [
    type,
    rep && { ...rep, detail: type },
  ]),
) as Record<ViolationType, CodingProctorReport | null>;

/** Lifecycle reports the screen fires itself (they are not SDK violations). The web fires the
 *  same set: monitoringStarted on entering the test, the fullscreen pair around full-screen
 *  mode, the window pair around focus, autoSubmitTriggered when the attempt ends itself. */
export const PROCTOR_MONITORING_STARTED = report('monitoringStarted');
export const PROCTOR_FULLSCREEN_ENTERED = report('fullscreenEntered');
export const PROCTOR_FULLSCREEN_EXITED = report('fullscreenExited');
export const PROCTOR_WINDOW_FOCUSED = report('windowFocused');
/** The student left the app (Home / recent apps / another app) — one per away period. */
export const PROCTOR_TAB_HIDDEN = report('tabHidden');
export const PROCTOR_WINDOW_BLURRED = report('windowBlurred');
export const PROCTOR_AUTO_SUBMIT = report('autoSubmitTriggered');
/** A paste the editor blocked (long-press Paste, the keyboard clipboard strip, drag-drop). */
export const PROCTOR_PASTE_ATTEMPTED = report('pasteAttempted');

/**
 * A getTestDetails timestamp → epoch ms. ISO strings (with a zone) parse as-is; the bare
 * "YYYY-MM-DD HH:MM:SS" form is IST wall clock, which Hermes can't parse at all — so it is read
 * explicitly as +05:30. Null when absent or unparseable.
 */
export const parseServerTime = (raw?: string | null): number | null => {
  if (!raw) return null;
  const s = raw.trim();
  const hasZone = /[zZ]|[+-]\d{2}:?\d{2}$/.test(s);
  const ms = new Date(hasZone ? s : `${s.replace(' ', 'T')}+05:30`).getTime();
  return Number.isNaN(ms) ? null : ms;
};

function parseProctoringConfig(
  raw: TestDetailsData['proctoring_config'],
): ProctoringConfig | undefined {
  if (!raw) return undefined;
  const openBook = (raw.mode ?? '').toLowerCase() === 'open_book';
  // OPEN BOOK is unconditionally the most relaxed mode — no kiosk lock, no forced fullscreen —
  // regardless of what force_fullscreen/lock_tab the backend sends (verified inconsistent: a
  // real open_book response had disable_tab_switch=true but force_fullscreen/lock_tab left at
  // their default 0, and the guard wasn't reading either anyway — see
  // CodingAssessmentTestScreen's ExamSessionGuard config). Same override subjective's
  // buildExam() applies for the identical reason.
  return {
    mode: raw.mode,
    disableCopyPaste: !!raw.disable_copy_paste,
    disableTabSwitch: !!raw.disable_tab_switch,
    forceFullscreen: !openBook && !!raw.force_fullscreen,
    lockTab: !openBook && !!raw.lock_tab,
    tabSwitchThreshold: raw.tab_switch_threshold,
    webcamSnapshots: !!raw.webcam_snapshots,
  };
}

// timeLimit is seconds-as-string from the API; convert to whole minutes for CodingTest.durationMin.
function durationMinFromTimeLimit(timeLimit: string | undefined): number {
  return timeLimit ? Math.max(1, Math.round(parseInt(timeLimit, 10) / 60)) : 90;
}

interface ApiProblem {
  id: number;
  name: string;
  body: string; // HTML
  language_id: number | null;
  sphere_engine_problem_id: number;
  difficulty_level: number;
  marks: number;
  sample_test_cases: { test_case_no: number; input: string; output: string }[];
  grand_topics: { id: number; code: string; name: string }[];
  topics: { id: number; code: string; name: string }[];
  sub_topics?: { id: number; code: string; name: string }[];
}

function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<\/h[1-6]>/gi, '\n\n')
    .replace(/<li>/gi, '• ')
    .replace(/<\/li>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

interface ProblemsData {
  message?: string;
  problems: ApiProblem[];
  status?: string;
}

// `inprogress` is set implicitly server-side on Start — never sent from the client.
export type TestSubmissionType =
  | 'user_submission'
  | 'timeout_submission'
  | 'interrupted_submission';

/** Judge0 async execution: what `POST /codingAssessment/judge0/submitCode` hands back.
 *  The real result arrives later on the ticket's realtime channel (see judge0Execution.ts). */
export interface Judge0Ticket {
  ticketId: string;
  executing: boolean;
}

/** The execution result object — `payload.data` on the realtime `result` event, and the
 *  identical `data` from `getSubmissionStatus` (handoff §3.3/§3.4). */
export interface Judge0ResultData {
  ticket_id: string;
  submission_type: string;
  date?: string;
  problem_id?: number;
  marks_assigned?: number;
  marks_scored?: number;
  result?: {
    status?: { code?: number; name?: string };
    score?: number;
    system_error?: string | null;
  };
  testcases?: {
    number: number;
    status_code: number;
    status_name: string;
    score?: number;
    error_message?: string | null;
  }[];
  /** Only present for run-custom (submission_type 3). */
  stream_descriptions?: { output?: string; input?: string };
}

/** Judge0's terminal status code for a passing test case / overall run. */
export const JUDGE0_ACCEPTED = 15;

/** Judge0 result → the module's existing SubmitCodeResult, so result rendering and
 *  `mapSubmitResult` stay untouched. NOTE: the judge0 payload carries no runtime/memory
 *  figures (the old Sphere Engine response did), so those are left undefined rather than
 *  reported as a fake 0 ms / 0 MB. */
export function mapJudge0Result(d: Judge0ResultData): SubmitCodeResult {
  const testcases = d.testcases ?? [];
  const systemError = d.result?.system_error ?? '';
  // A compile/system error has no per-test output; surface the first test's message so the
  // student sees something actionable instead of an empty error pane.
  const firstTcError = testcases.find((tc) => tc.error_message)?.error_message ?? '';
  return {
    submissionId: 0, // judge0 identifies a run by ticket, not a numeric submission id
    ticketId: d.ticket_id,
    submissionType: parseInt(d.submission_type, 10) || 0,
    marksAssigned: d.marks_assigned ?? 0,
    statusCode: d.result?.status?.code ?? 0,
    statusName: d.result?.status?.name ?? '',
    runtimeMs: undefined,
    memMb: undefined,
    testcases: testcases.map((tc) => ({
      statusCode: tc.status_code,
      statusName: tc.status_name,
      number: tc.number,
    })),
    output: d.stream_descriptions?.output ?? '',
    error: systemError || firstTcError,
    cmpinfo: systemError,
  };
}

export interface SubmitCodeResult {
  submissionId: number;
  /** Judge0's per-run handle. This is the only UNIQUE id a run has (judge0 returns no
   *  numeric submission id), so the submissions list keys/expands on it. */
  ticketId: string;
  submissionType: number;
  marksAssigned: number;
  statusCode: number;
  statusName: string;
  /** Judge0 doesn't report these — undefined means "not measured", not zero. */
  runtimeMs?: number;
  memMb?: number;
  testcases: { statusCode: number; statusName: string; number: number }[];
  output: string;
  error: string;
  cmpinfo: string;
}

function parseProblems(problems: ApiProblem[]): Problem[] {
  return [...problems]
    .sort((a, b) => a.id - b.id)
    .map((p) => ({
      id: String(p.id),
      title: p.name,
      sphereEngineProblemId: p.sphere_engine_problem_id,
      languageId: p.language_id ?? 0,
      difficulty: difficultyFromLevel(p.difficulty_level),
      marks: p.marks,
      topic: [...p.grand_topics, ...p.topics].map((t) => t.name).join(' · ') || 'General',
      statement: htmlToText(p.body),
      starter: STARTER_TEMPLATES,
      tests: p.sample_test_cases.map((tc) => ({ in: tc.input, exp: tc.output })),
      examples: p.sample_test_cases.map((tc) => ({ in: tc.input, out: tc.output })),
    }));
}

// Update this to switch which test the list screen shows.
export const TEST_ID = '809';

// ─── Default starter templates ────────────────────────────────────────────────

const STARTER_TEMPLATES: Record<Language, string> = {
  // prettier-ignore
  JavaScript:
    "process.stdin.resume();\n" +
    "process.stdin.setEncoding('utf8');\n" +
    "let input = [];\n" +
    "process.stdin.on('data', d => input.push(d));\n" +
    "process.stdin.on('end', () => {\n" +
    "  const lines = input.join('').trim().split('\\n');\n" +
    "  // Your solution here\n" +
    "});",

  // prettier-ignore
  Python:
    "import sys\n" +
    "input = sys.stdin.readline\n" +
    "\n" +
    "# Your solution here",

  // prettier-ignore
  Java:
    "import java.util.*;\n" +
    "import java.io.*;\n" +
    "\n" +
    "public class Main {\n" +
    "    public static void main(String[] args) throws Exception {\n" +
    "        Scanner sc = new Scanner(System.in);\n" +
    "        // Your solution here\n" +
    "    }\n" +
    "}",

  // prettier-ignore
  'C++':
    "#include <bits/stdc++.h>\n" +
    "using namespace std;\n" +
    "\n" +
    "int main() {\n" +
    "    ios_base::sync_with_stdio(false);\n" +
    "    cin.tie(NULL);\n" +
    "\n" +
    "    // Your solution here\n" +
    "\n" +
    "    return 0;\n" +
    "}",

  // prettier-ignore
  C:
    "#include <stdio.h>\n" +
    "#include <stdlib.h>\n" +
    "\n" +
    "int main() {\n" +
    "    // Your solution here\n" +
    "\n" +
    "    return 0;\n" +
    "}",
};

// ─── API calls ────────────────────────────────────────────────────────────────

const CORE_INSTRUCTIONS = [
  'This coding test has problems to be solved in the in-app editor.',
  'Run your code against the sample tests as often as you like; Submit to run the full test suite.',
  'Each problem is auto-graded on correctness and shows how many test cases passed.',
  'You may switch languages per problem. Your code is auto-saved as you type.',
];
// Only applies when the test is actually proctored — an open-book test isn't
// monitored/flagged, so stating that it is would be misleading.
const MONITORED_INSTRUCTION = 'The editor is timed and monitored — tab switches are flagged.';

export const codingAssessmentApi = {
  list: async (): Promise<CodingTestItem[]> => {
    const env = await api.get<ApiEnvelope<TestDetailsData>>(
      `/codingAssessment/getTestDetails?test_id=${TEST_ID}`,
    );
    const d = env.data;
    const testId = d?.id != null ? String(d.id) : TEST_ID;
    return [
      {
        id: testId,
        title: d?.name ?? 'Coding Assessment',
        course: d?.subject_name ?? 'Assessment',
        code: `TEST-${testId}`,
        durationMin: durationMinFromTimeLimit(d?.timeLimit),
        totalMarks: d?.total_marks ?? 0,
        totalProblems: d?.no_of_questions ?? 0,
        languages: languagesFromAllowedIds(d?.allowed_language_ids),
      },
    ];
  },

  // API 1 ONLY — test metadata for the Instructions screen.
  //
  // ⚠️ Deliberately does NOT fetch getTestProblems (API 2). That endpoint OPENS the test
  // server-side (it publishes `in_progress` and counts against the student's attempts), so
  // pairing it with the details call meant merely LOOKING at the instructions burned an
  // attempt. Problems are fetched once the student actually taps Start (see getTestProblems
  // below, which seeds them into this same query's cache) — so `problems` is [] here.
  detail: async (id: string): Promise<CodingTest> => {
    const detailsEnv = await api.get<ApiEnvelope<TestDetailsData>>(
      `/codingAssessment/getTestDetails?test_id=${id}`,
    );

    // When the student has already started, getTestDetails returns the full
    // TestDetailsData with already_started: true (data is never emptied). A response
    // with NO usable `id` means something actually went wrong (e.g. max attempts
    // exceeded, which comes back with no `data` at all) — surface that as a real
    // error instead of silently falling through every `??` below into a fake
    // "0 problems / 0 marks" screen.
    const rawData = detailsEnv.data as (TestDetailsData & { message?: string }) | undefined;
    if (rawData?.id == null) {
      throw new Error(detailsEnv.message || 'Unable to load this test.');
    }
    const alreadyStarted =
      rawData?.already_started === true ||
      rawData?.message === 'Student has already started this test!';
    const details = rawData;

    const languages = languagesFromAllowedIds(details?.allowed_language_ids);
    const proctoringConfig = parseProctoringConfig(details?.proctoring_config);

    const testId = details?.id != null ? String(details.id) : id;
    const durationMin = durationMinFromTimeLimit(details?.timeLimit);

    return {
      id: testId,
      title: details?.name ?? 'Coding Assessment',
      course: details?.subject_name ?? 'Assessment',
      code: `TEST-${testId}`,
      durationMin,
      totalMarks: details?.total_marks ?? 0,
      totalProblems: details?.no_of_questions ?? 0,
      languages,
      attemptsUsed: details?.attempts_used,
      maxAttempts: details?.max_attempts,
      // Server's own count when it sends one; otherwise the same arithmetic the attempts stat
      // chip already displays (max − used), so the last-attempt warning still fires on a
      // response that predates the field. Left undefined when there's no limit at all.
      // REOPENED — faculty granted entry past the limit. Three signals, most authoritative
      // first:
      //   • `is_reopen` from the server, when it sends it;
      //   • used > max — the count only exceeds the limit because entry was granted past it;
      //   • remaining === 0 on a SUCCESSFUL fetch — without a reopen this endpoint answers 403
      //     ("max_attempts_reached"), so a 200 that reports nothing left can only be a reopen.
      reopened:
        details?.is_reopen === true ||
        (details?.attempts_used != null &&
          details?.max_attempts != null &&
          details.attempts_used > details.max_attempts) ||
        details?.attempts_remaining === 0,
      attemptsRemaining:
        details?.attempts_remaining ??
        (details?.max_attempts != null
          ? Math.max(0, details.max_attempts - (details.attempts_used ?? 0))
          : undefined),
      collegeSubjectMappingId: details?.college_subject_mapping_id,
      startTime: details?.start_time,
      endTime: details?.doe,
      serverOffsetMs: (() => {
        const server = parseServerTime(details?.server_time);
        return server == null ? undefined : server - Date.now();
      })(),
      alreadyStarted,
      remainingTimeSecs: details?.remaining_time_seconds,
      proctoringConfig,
      proctoringEnabled: details?.proctoring_enabled == null || !!details.proctoring_enabled,
      // event_code → id, for recordProctorAction. An empty object simply means this test sent
      // no catalog, and every proctor report is then skipped rather than sent with a guessed id.
      proctorEventIds: (details?.proctoring_events ?? []).reduce<Record<string, number>>(
        (acc, e) => {
          if (e?.event_code && typeof e.id === 'number') acc[e.event_code] = e.id;
          return acc;
        },
        {},
      ),
      instructions:
        proctoringConfig?.mode === 'open_book'
          ? CORE_INSTRUCTIONS
          : [...CORE_INSTRUCTIONS, MONITORED_INSTRUCTION],
      // Populated by getTestProblems when the student taps Start — see the note above.
      problems: [],
    };
  },

  // API 2 alone — re-fetched right when the student taps Start/Resume on
  // Instructions, so the Test screen gets the freshest problem set rather than
  // whatever was cached at Instructions' mount (which may be a while earlier).
  // Deliberately does NOT touch getTestDetails (API 1), which counts toward the
  // student's attempt limit server-side — that's fetched once per Instructions
  // focus, never again for the same attempt (see useCodingAssessmentDetail).
  getTestProblems: async (id: string): Promise<Problem[]> => {
    const env = await api.get<ApiEnvelope<ProblemsData>>(
      `/codingAssessment/getTestProblems?test_id=${id}`,
    );
    const data = env.data;
    // The coding API sends `status` as a STRING in the body ("404" on a test that isn't open),
    // which the shared client treats as success — so check the envelope here. It used to check
    // only the inner object, so a refusal came back as an empty problem list and the test screen
    // opened on "Not found".
    if (String(env.status ?? '200') !== '200' || (data?.status && data.status !== '200')) {
      throw new Error(env.message || data?.message || 'This test can’t be opened right now.');
    }
    const problems = parseProblems(data?.problems ?? []);
    if (problems.length === 0) {
      throw new Error('This test has no problems available yet. Please try again later.');
    }
    return problems;
  },

  // API 3: fire-and-forget activity tracking (multipart/form-data)
  trackActivity: async (params: {
    testId: number;
    problemId: number;
    actionType: 1 | 2 | 3 | 4 | 5 | 6;
    timeSpent: number;
  }): Promise<void> => {
    const form = new FormData();
    form.append('test_id', String(params.testId));
    form.append('problem_id', String(params.problemId));
    form.append('action_type', String(params.actionType));
    form.append('time_spent', String(Math.min(params.timeSpent, 3600)));
    await api.post<ApiEnvelope<unknown>>('/codingAssessment/trackStudentCodingActivity', form, {
      headers: { 'Content-Type': null },
    });
  },

  /** POST recordProctorAction — append ONE proctoring event for this student+test, exactly as
   *  the web app does (`test_id` / `action` / `proctor_event_id`, multipart like every other
   *  form endpoint in this module).
   *
   *  `proctorEventId` MUST come from the details catalog (`CodingTest.proctorEventIds`) resolved
   *  by event_code — an id that isn't in this test's catalog is rejected. Best-effort telemetry:
   *  callers swallow the error, since a proctor log must never interrupt a timed test. */
  recordProctorAction: async (
    testId: number,
    action: CodingProctorAction,
    proctorEventId: number,
    extraDetails = '',
  ): Promise<void> => {
    const form = new FormData();
    form.append('test_id', String(testId));
    form.append('action', action);
    form.append('proctor_event_id', String(proctorEventId));
    // WHICH detection/reason this event was — see CodingProctorReport.detail. Always sent
    // (empty when there's nothing to add) so the body shape is constant.
    form.append('extra_details', extraDetails);
    await api.post<ApiEnvelope<unknown>>('/codingAssessment/recordProctorAction', form, {
      headers: { 'Content-Type': null },
    });
  },

  // Marks the test-level submission status (fire-and-forget, multipart/form-data) —
  // called once per exit path (manual submit / leave without submitting / timer
  // auto-submit) so the backend knows how the attempt actually ended.
  updateTestSubmissionType: async (
    testId: number,
    submissionType: TestSubmissionType,
  ): Promise<void> => {
    const form = new FormData();
    form.append('test_id', String(testId));
    form.append('submission_type', submissionType);
    await api.post<ApiEnvelope<unknown>>('/codingAssessment/updateTestSubmissionType', form, {
      headers: { 'Content-Type': null },
    });
  },

  /** API 4a — start an execution. Returns IMMEDIATELY with a ticket; the graded result
   *  arrives on the ticket's realtime channel (code-execution handoff §3.1). Callers should
   *  use `runCodeAndAwaitResult` in judge0Execution.ts rather than calling this directly. */
  judge0SubmitCode: async (params: {
    testId: number;
    problemId: number;
    language: string;
    sourceCode: string;
    submissionType: 1 | 2 | 3;
    inputData?: string;
  }): Promise<Judge0Ticket> => {
    const env = await api.post<
      ApiEnvelope<{ ticket_id: string; executing: boolean; submission_type: string }>
    >('/codingAssessment/judge0/submitCode', {
      test_id: params.testId,
      problem_id: params.problemId,
      language: params.language,
      source_code: params.sourceCode,
      submission_type: params.submissionType,
      // Only meaningful for run-custom (type 3), but the endpoint documents it as always present.
      input_data: params.inputData ?? '',
    });

    const ticketId = env.data?.ticket_id;
    if (!ticketId) throw new Error(env.message || 'Could not start the run. Please try again.');
    return { ticketId, executing: env.data?.executing !== false };
  },

  /** API 4b — one-shot status read for the late-subscribe race (handoff §3.4). The result can
   *  be published BEFORE our subscribe lands, and Centrifugo replays no history, so this is
   *  the safety net. Call it ONCE on `subscribed` — never poll it in a loop. */
  judge0GetSubmissionStatus: async (
    ticketId: string,
  ): Promise<{ executing: boolean; data: Judge0ResultData | null }> => {
    const env = await api.get<{
      status?: string;
      executing?: boolean;
      data?: Judge0ResultData | null;
    }>(`/codingAssessment/judge0/getSubmissionStatus/${ticketId}`);
    return { executing: env.executing !== false, data: env.data ?? null };
  },

  /** API 7 — every stored submission for one problem, newest first, as the Submissions panel's
   *  own record type. Read-only: it neither opens the test nor counts an attempt (unlike
   *  getTestProblems), and it's only ever called from inside an already-started attempt.
   *
   *  A response carries entries the CURRENT session knows nothing about (an earlier attempt, or
   *  the same attempt before the app was reopened) — which is why the panel used to read "No
   *  submissions yet" on a resume: nothing ever loaded them (SGC-16). */
  getSubmissionHistory: async (testId: number, problemId: number): Promise<SubmissionRecord[]> => {
    const env = await api.get<ApiEnvelope<SubmissionHistoryData>>(
      `/codingAssessment/getSubmissionHistory?test_id=${testId}&problem_id=${problemId}`,
    );
    return (env.data?.submissions ?? []).map(mapHistoryEntry);
  },
};

interface SubmissionHistoryEntry {
  submission_id: number;
  source: string;
  compiler_name: string;
  compiler_version: string;
  status_code: number;
  status_name: string;
  submission_type: string;
  submitted_at: string;
  marks_scored: number;
  score_percentage: number;
  error: string;
  compilation_data: string;
  executing: boolean;
  input: string;
  output: string;
  /** Seconds here (the result API's `total_timetaken` is ms — don't confuse them). */
  time_taken: number;
  /** KB, as everywhere else in this API (see the result screen's `memory / 1024`). */
  memory: number;
  /** Per-case verdicts. Observed EMPTY on real records even for graded submissions, hence the
   *  0/0 fallback below. Typed loosely because a populated one hasn't been seen yet. */
  test_cases: { status_code?: number }[];
}

interface SubmissionHistoryData {
  marks_assigned: number;
  submissions: SubmissionHistoryEntry[];
}

function mapHistoryEntry(s: SubmissionHistoryEntry): SubmissionRecord {
  const cases = s.test_cases ?? [];
  return {
    // The real numeric id — stable across app restarts, so it can't collide with an in-session
    // record (those key on judge0's ticket) and the expand/collapse state stays per-attempt.
    id: String(s.submission_id),
    // `submit_code` is the only type that counts as a real Submit — everything else
    // (run_test_cases / run_code) is the student trying things out.
    kind: s.submission_type === 'submit_code' ? 'submit' : 'run',
    scorePercent: typeof s.score_percentage === 'number' ? s.score_percentage : undefined,
    lang: languageFromCompilerName(s.compiler_name),
    // 0/0 when the API sends no per-case detail. The panel already treats 0/0 as NOT accepted
    // (SGC-11), so an ungraded row can't masquerade as a pass.
    passed: cases.filter((tc) => tc.status_code === JUDGE0_ACCEPTED).length,
    total: cases.length,
    // The server's own verdict ("Wrong Answer", "Compilation Error") — the panel prefers this
    // over its derived label.
    verdict: s.status_name || undefined,
    // 0 means "not measured" (judge0 reports neither), NOT a 0 ms / 0 MB result — so leave both
    // undefined and let the meta line drop them rather than printing a fake zero.
    runtimeMs: s.time_taken > 0 ? Math.round(s.time_taken * 1000) : undefined,
    memMb: s.memory > 0 ? parseFloat((s.memory / 1024).toFixed(1)) : undefined,
    code: s.source ?? '',
  };
}

// ─── Result API types ─────────────────────────────────────────────────────────

export interface AssessmentResultProblem {
  id: number;
  number: number;
  title: string;
  difficulty: string;
  topics: string;
  marksScored: number;
  totalMarks: number;
  status: string;
}

export interface AssessmentTopicAnalysis {
  topic: string;
  percentage: number;
}

export interface AssessmentResult {
  acceptedCount: number;
  evaluationType: string;
  grade: string;
  marksScored: number;
  percentage: number;
  testId: string;
  testName: string;
  subjectName: string;
  releasedAt: string;
  totalMarks: number;
  totalProblems: number;
  problems: AssessmentResultProblem[];
  topicAnalysis: AssessmentTopicAnalysis[];
}

export interface AssessmentSubmission {
  id: number;
  isFinal: boolean;
  language: string;
  sourceCode: string;
  status: string;
  submittedAt: string;
  testsPassed: number;
  testsTotal: number;
  timeTaken: number;
  // NOTE: memory per submission not returned by the API — only best_submission has memory
}

export interface AssessmentRubricCategory {
  name: string;
  description: string;
  level: string;
  scored: number;
  total: number;
}

export interface AssessmentRubrics {
  categories: AssessmentRubricCategory[];
  strengths: string[];
  areasToImprove: string[];
  marking: { scored: number; total: number };
}

export interface AssessmentProblemResult {
  problem: {
    id: number;
    number: number;
    title: string;
    difficulty: string;
    topics: string;
    marksScored: number;
    totalMarks: number;
  };
  result: {
    label: string;
    marksScored: number;
    memory: number;
    percentage: number;
    status: string;
    testsPassed: number;
    testsTotal: number;
    /** Already in ms (unlike the submissions' `time_taken`, which is seconds) — the API's own
     *  `total_timetaken`, not derived. */
    totalTimeTakenMs: number;
    totalMarks: number;
  };
  body: string;
  examples: { in: string; out: string }[];
  allSubmissions: AssessmentSubmission[];
  bestSubmission: {
    id: number;
    language: string;
    memory: number;
    sourceCode: string;
    status: string;
    testsPassed: number;
    testsTotal: number;
    timeTaken: number;
  } | null;
  rubrics: AssessmentRubrics | null;
}

// Appended to codingAssessmentApi object below.
// getResult — flat response (no data envelope)
export async function getAssessmentResult(testId: string): Promise<AssessmentResult> {
  const raw = await api.get<{
    accepted_count: number;
    evaluation_type: string;
    grade: string;
    marks_scored: number;
    percentage: number;
    problems: {
      difficulty: string;
      id: number;
      marks_scored: number;
      number: number;
      status: string;
      title: string;
      topics: string;
      total_marks: number;
    }[];
    released_at: string;
    subject_name: string;
    test_id: string;
    test_name: string;
    topic_analysis: { percentage: number; topic: string }[];
    total_marks: number;
    total_problems: number;
  }>(`/codingAssessment/getCodingAssessmentResults?test_id=${testId}`);
  // Null-safe: a partial/late result payload (seen on Android) left `problems` or
  // `topic_analysis` undefined, so the screen crashed to blank instead of opening
  // (SGC-18). Guard every field. Also recompute percentage from marks when the API's
  // own `percentage` disagrees with marks_scored/total_marks, so the ring and the
  // "X / Y" score can't show two different numbers.
  const problems = raw.problems ?? [];
  const marksScored = raw.marks_scored ?? 0;
  const totalMarks = raw.total_marks ?? 0;
  const marksPct = totalMarks > 0 ? Math.round((marksScored / totalMarks) * 100) : 0;
  const apiPct = raw.percentage ?? marksPct;
  return {
    acceptedCount: raw.accepted_count ?? 0,
    evaluationType: raw.evaluation_type ?? '',
    grade: raw.grade ?? '',
    marksScored,
    percentage: Math.abs(apiPct - marksPct) > 1 ? marksPct : apiPct,
    testId: raw.test_id,
    testName: raw.test_name ?? '',
    subjectName: raw.subject_name ?? '',
    releasedAt: raw.released_at ?? '',
    totalMarks,
    totalProblems: raw.total_problems ?? problems.length,
    problems: problems.map((p) => ({
      id: p.id,
      number: p.number,
      // Titles can arrive as HTML (a title taken from an authored prompt is "<p>…</p>") —
      // shown as one plain line.
      title: htmlToText(p.title ?? '').replace(/\s+/g, ' '),
      difficulty: p.difficulty,
      topics: p.topics,
      marksScored: p.marks_scored ?? 0,
      totalMarks: p.total_marks ?? 0,
      status: p.status,
    })),
    topicAnalysis: (raw.topic_analysis ?? []).map((t) => ({
      topic: t.topic,
      percentage: t.percentage,
    })),
  };
}

// getProblemResult — standard data envelope
export async function getAssessmentProblemResult(
  testId: string,
  problemId: number,
): Promise<AssessmentProblemResult> {
  const env = await api.get<
    ApiEnvelope<{
      all_submissions: {
        id: number;
        is_final: boolean;
        language: string;
        source_code: string;
        status: string;
        submitted_at: string;
        tests_passed: number;
        tests_total: number;
        time_taken: number;
      }[];
      best_submission: {
        id: number;
        language: string;
        memory: number;
        source_code: string;
        status: string;
        tests_passed: number;
        tests_total: number;
        time_taken: number;
      } | null;
      body: string;
      examples: { in?: string; input?: string; out?: string; output?: string }[];
      problem: {
        difficulty: string;
        id: number;
        marks_scored: number;
        number: number;
        title: string;
        topics: string;
        total_marks: number;
      };
      result: {
        label: string;
        marks_scored: number;
        memory: number;
        percentage: number;
        status: string;
        tests_passed: number;
        tests_total: number;
        total_timetaken: number;
        total_marks: number;
      };
      rubrics?: {
        areas_to_improve: string[];
        categories: {
          description: string;
          level: string;
          name: string;
          scored: number;
          total: number;
        }[];
        marking: { scored: number; total: number };
        strengths: string[];
      } | null;
    }>
  >(`/codingAssessment/getCodingAssessmentProblemDetail?test_id=${testId}&problem_id=${problemId}`);

  const d = env.data;
  if (!d) throw new Error(env.message ?? 'Failed to load problem result');

  return {
    problem: {
      id: d.problem.id,
      number: d.problem.number,
      title: htmlToText(d.problem.title ?? '').replace(/\s+/g, ' '),
      difficulty: d.problem.difficulty,
      topics: d.problem.topics,
      marksScored: d.problem.marks_scored,
      totalMarks: d.problem.total_marks,
    },
    result: {
      label: d.result.label,
      marksScored: d.result.marks_scored,
      memory: d.result.memory,
      percentage: d.result.percentage,
      status: d.result.status,
      testsPassed: d.result.tests_passed,
      testsTotal: d.result.tests_total,
      totalTimeTakenMs: d.result.total_timetaken,
      totalMarks: d.result.total_marks,
    },
    // The statement is authored HTML — converted the same way the test screen shows it, so the
    // result's Problem tab no longer prints raw "<p>" tags.
    body: htmlToText(d.body ?? ''),
    examples: d.examples.map((e) => ({
      in: e.in ?? e.input ?? '',
      out: e.out ?? e.output ?? '',
    })),
    allSubmissions: d.all_submissions.map((s) => ({
      id: s.id,
      isFinal: s.is_final,
      language: s.language,
      sourceCode: s.source_code,
      status: s.status,
      submittedAt: s.submitted_at,
      testsPassed: s.tests_passed,
      testsTotal: s.tests_total,
      timeTaken: s.time_taken,
    })),
    bestSubmission: d.best_submission
      ? {
          id: d.best_submission.id,
          language: d.best_submission.language,
          memory: d.best_submission.memory,
          sourceCode: d.best_submission.source_code,
          status: d.best_submission.status,
          testsPassed: d.best_submission.tests_passed,
          testsTotal: d.best_submission.tests_total,
          timeTaken: d.best_submission.time_taken,
        }
      : null,
    rubrics: d.rubrics
      ? {
          categories: d.rubrics.categories.map((c) => ({
            name: c.name,
            description: c.description,
            level: c.level,
            scored: c.scored,
            total: c.total,
          })),
          strengths: d.rubrics.strengths,
          areasToImprove: d.rubrics.areas_to_improve,
          marking: d.rubrics.marking,
        }
      : null,
  };
}

// ─── Map a submitCode result to a Redux ProblemResult ────────────────────────
export function mapSubmitResult(
  r: SubmitCodeResult,
  mode: 'run' | 'submit' | 'custom',
  customInput?: string,
): ProblemResult {
  if (mode === 'custom') {
    return {
      submitted: false,
      passed: 0,
      total: 0,
      mode: 'custom',
      custom: {
        input: customInput ?? '',
        output: r.output || r.error || null,
        simulated: false,
        needsCode: false,
      },
    };
  }

  const passed = r.testcases.filter((tc) => tc.statusCode === JUDGE0_ACCEPTED).length;
  const total = r.testcases.length;

  return {
    submitted: mode === 'submit',
    passed,
    total,
    runtimeMs: r.runtimeMs,
    memMb: r.memMb,
    mode,
    // Carry the REAL verdict + compiler output through. A compile error comes back as every
    // test case failing with status "Compilation Error", which on its own rendered as a bare
    // "0 passed · N failed" — the student could see THAT it failed but never WHY.
    verdict: r.statusName || undefined,
    errorMessage: r.error || r.cmpinfo || undefined,
    ran: r.testcases.map((tc) => ({
      in: '',
      exp: '',
      pass: tc.statusCode === JUDGE0_ACCEPTED,
      num: tc.number,
    })),
  };
}
