// Objective test endpoints (OBJECTIVE_TEST_API_HANDOFF). Three separate API-gateway
// hosts; the stage (test/prod) comes from environments.ts (env.environment.appEnvironment) —
// bound via apiFor(...) so the Bearer token + in-body-error → ApiError + global
// offline/error handling still apply (modules never touch raw axios). DTO→VM mapping
// happens here so screens stay thin; mappers are null-safe (they run inside the
// query promise chain — a raw throw would surface as a confusing "unknown" error).
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import type { ViolationType } from 'react-native-exam-guard';

import { apiFor } from '@core/api';
import { env } from '@core/config/env';
import { toDirectImageUrl } from '@core/utils';

import { labelForViolation } from '../proctorLog';
import type { ObjComputed } from '../results/compute';
import type {
  ObjAnswerPayload,
  ObjDetailsDTO,
  ObjEnvelope,
  ObjProctorAction,
  ObjProctorActionResult,
  ObjProctorEventCode,
  ObjQuestionDTO,
  ObjQuestionsDTO,
  ObjQuestionsVM,
  ObjResultQuestionDTO,
  ObjResultsDTO,
  ObjShowAnswers,
  ObjSubmitResponseDTO,
  ObjTestVM,
  ObjResultData,
  ProctorEvent,
  ResultObjQuestion,
} from '../types';

/** Results view model: the two objects the ObjectiveResultsScreen consumes (`A` + `d`)
 *  built from the API's authoritative aggregates, plus the show_answers mode. */
export interface ObjResultVM {
  result: ObjResultData; // the screen's `A`
  computed: ObjComputed; // the screen's `d`
  showAnswers: ObjShowAnswers;
}

// One gateway host per id; the stage (test/prod) is the single source in environments.ts
// (env.environment.appEnvironment). Endpoint paths are relative to this base.
const host = (id: string) =>
  apiFor(`https://${id}.execute-api.ap-south-1.amazonaws.com/${env.environment.appEnvironment}`);

const core = host('3zvffaau81'); // details · questions · per-answer save · final submission

/** One reportable proctoring event: the `action` string sent to recordProctorAction, the
 *  `proctoring_events` event_code its REQUIRED proctor_event_id is resolved from (at runtime,
 *  via the details catalog — ids differ per environment, never hardcode them), and the
 *  canonical `detail` token sent as `extra_details`.
 *
 *  ⚠️ `detail` is MATCHED SERVER-SIDE, so it must stay the exact canonical token — the
 *  ViolationType name for a device detection, or one of PROCTOR_DETAIL below. Never append
 *  free text (package names, counts); that context goes to Datadog + the on-device log. */
export interface ObjProctorReport {
  action: ObjProctorAction;
  eventCode: ObjProctorEventCode;
  detail: string;
}

const report = (
  action: ObjProctorAction,
  eventCode: ObjProctorEventCode,
  detail = '',
): ObjProctorReport => ({ action, eventCode, detail });

/** "Student left the exam" — reported as the legacy `tab_switch` action (unchanged wire shape,
 *  so the backend's tab-switch bookkeeping / threshold keeps working). Deduped into ONE report
 *  per away-period by the screen. */
const AWAY: ObjProctorReport = report('tab_switch', 'tabHidden');
/** The catalog has no code for most device-integrity detections (VPN, USB debug, app cloner,
 *  AI apps, overlays…) — they all land on the generic `warningIssued` code. The specific
 *  violation travels in `extra_details` (stamped from the map key where VIOLATION_PROCTOR is
 *  built below), since the `action` of every one of them is just `warningIssued` too. */
const warn = (action: ObjProctorAction): ObjProctorReport => report(action, 'warningIssued');

/** Canonical `extra_details` tokens for the reports that aren't a device violation (so they
 *  have no ViolationType name to carry). Server-matched — keep in sync with the backend list. */
export const PROCTOR_DETAIL = {
  // autoSubmitTriggered — WHY the attempt was submitted for the student.
  timerExpired: 'TIMER_EXPIRED',
  timerExpiredWhileAway: 'TIMER_EXPIRED_WHILE_AWAY',
  tabSwitchLimit: 'TAB_SWITCH_LIMIT',
  callAnswered: 'CALL_ANSWERED',
  facultyEnded: 'FACULTY_ENDED',
  // warningIssued — a proctoring permission revoked mid-exam (not a library violation).
  permissionRevokedDnd: 'PERMISSION_REVOKED_DND',
  permissionRevokedPhoneState: 'PERMISSION_REVOKED_PHONE_STATE',
} as const;

/**
 * exam-guard violation → recordProctorAction report. Every ViolationType the SDK can raise is
 * mapped, so nothing detected on device is silently dropped. A violation whose resolved
 * event_code isn't in the test's `proctoring_events` catalog is skipped by the caller (an
 * unknown proctor_event_id would 400).
 */
const VIOLATION_PROCTOR_BASE: Record<ViolationType, ObjProctorReport> = {
  // ── left the exam ──
  APP_BACKGROUNDED: AWAY,
  HOME_BUTTON_PRESSED: AWAY,
  RECENT_APPS_PRESSED: AWAY,
  SPLIT_SCREEN_DETECTED: AWAY,
  // ── navigation / capture / display ──
  BACK_BUTTON_PRESSED: report('navigationAttempted', 'navigationAttempted'),
  SCREENSHOT_TAKEN: report('screenCaptureAttempted', 'screenCaptureAttempted'),
  SCREEN_RECORD_STARTED: report('screenCaptureAttempted', 'screenCaptureAttempted'),
  SCREEN_MIRROR_DETECTED: report('screenCaptureAttempted', 'screenCaptureAttempted'),
  SCREEN_SHARING_DETECTED: report('screenCaptureAttempted', 'screenCaptureAttempted'),
  EXTERNAL_DISPLAY_DETECTED: report('multiMonitorDetected', 'multiMonitorDetected'),
  WIFI_DISABLED_DURING_EXAM: report('networkDisconnected', 'networkDisconnected'),
  // ── device integrity / environment (no dedicated catalog code → warningIssued) ──
  SUSPICIOUS_APP_FOREGROUND: warn('warningIssued'),
  AI_APP_DETECTED: warn('warningIssued'),
  AI_API_CALL_DETECTED: warn('warningIssued'),
  AI_CLIPBOARD_CONTENT: warn('warningIssued'),
  AI_ACCESSIBILITY_SERVICE: warn('warningIssued'),
  USB_DEBUG_ENABLED: warn('warningIssued'),
  ADB_CONNECTION_DETECTED: warn('warningIssued'),
  DEVELOPER_OPTIONS_ENABLED: warn('warningIssued'),
  MULTI_TOUCH_SUSPICIOUS: warn('warningIssued'),
  DEVICE_NOT_SECURE: warn('warningIssued'),
  VOICE_ASSISTANT_TRIGGERED: warn('warningIssued'),
  PHONE_CALL_DETECTED: warn('warningIssued'),
  OVERLAY_APP_DETECTED: warn('warningIssued'),
  VPN_DETECTED: warn('warningIssued'),
  BLUETOOTH_DEVICE_CONNECTED: warn('warningIssued'),
  PHYSICAL_KEYBOARD_DETECTED: warn('warningIssued'),
  MOCK_LOCATION_DETECTED: warn('warningIssued'),
  APP_CLONER_DETECTED: warn('warningIssued'),
  HOTSPOT_SHARING_DETECTED: warn('warningIssued'),
  // New device-integrity detections (emulator, tampered/repackaged APK, VoIP call). No
  // dedicated catalog code → warningIssued, like the rest of the integrity family.
  EMULATOR_DETECTED: warn('warningIssued'),
  APP_INTEGRITY_COMPROMISED: warn('warningIssued'),
  VOIP_CALL_DETECTED: warn('warningIssued'),
  // Lockdown dropped mid-exam (unpinned / Device Admin revoked / Guided Access ended). No
  // dedicated catalog code, so it lands as warningIssued — faculty still sees it in the log.
  KIOSK_DISABLED: warn('warningIssued'),
};

/** Stamp each report's `detail` with its own ViolationType name, so `extra_details` always
 *  carries the exact detection even though ~23 of them share the `warningIssued` code (and
 *  action). Derived from the key so a new ViolationType can never be added without one. */
export const VIOLATION_PROCTOR = Object.fromEntries(
  Object.entries(VIOLATION_PROCTOR_BASE).map(([type, rep]) => [type, { ...rep, detail: type }]),
) as Record<ViolationType, ObjProctorReport>;

/** Lifecycle reports the screen fires itself (not violations): the guard engaging, and any
 *  automatic submission (timer / tab-switch limit / faculty end). The auto-submit REASON isn't
 *  known here — the screen passes it as the `detail` override (see PROCTOR_DETAIL). */
export const PROCTOR_MONITORING_STARTED: ObjProctorReport = report(
  'monitoringStarted',
  'monitoringStarted',
);
export const PROCTOR_AUTO_SUBMIT: ObjProctorReport = report(
  'autoSubmitTriggered',
  'autoSubmitTriggered',
);

// Mobile device values sent to the session/submission endpoints (web uses '2'/browser).
const DEVICE = Constants.deviceName ?? Platform.OS;
const DEVICE_DETAILS = `${Platform.OS} ${String(Platform.Version)}; EdwiselyStudent`;

/** Runs a mapper; if it throws, log WHICH mapper + the raw error before rethrowing —
 *  otherwise a mapper TypeError surfaces only as "errors.unknown". */
const safeMap = <T>(label: string, fn: () => T): T => {
  try {
    return fn();
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error(`[objective:${label}] mapping failed`, e);
    throw e;
  }
};

// `attempts` is a string that's either a positive integer ("1", "2", …) or the literal
// "unlimited". Unlimited → Infinity so `canReenter` (attempts − opens > 0) is always true;
// any other value coerces to a number, falling back to 1 (Number("unlimited") would be NaN).
const parseAttempts = (raw: string | undefined): number =>
  String(raw ?? '')
    .trim()
    .toLowerCase() === 'unlimited'
    ? Infinity
    : Number(raw ?? 1) || 1;

// ── mappers (null-safe) ──────────────────────────────────────────────────────
const mapDetails = (d: ObjDetailsDTO): ObjTestVM => ({
  testId: d?.test_id ?? 0,
  title: d?.name ?? '',
  subject: d?.subject_name ?? '',
  faculty: d?.faculty_name ?? '',
  description: d?.description ?? '',
  durationSec: d?.effective_timelimit ?? d?.timelimit ?? 0,
  remainingSec: d?.remaining_test_duration ?? d?.effective_timelimit ?? 0,
  totalMarks: d?.total_marks ?? 0,
  totalQuestions: d?.total_questions ?? 0,
  attempts: parseAttempts(d?.attempts),
  openedCount: d?.opened_count ?? 0,
  testStatus: d?.test_status ?? '',
  studentStatus: d?.student_status ?? '',
  resume: d?.resume_test === 1,
  alreadySubmitted: d?.already_submitted === true,
  startTime: d?.start_time ?? null,
  doe: d?.doe ?? '',
  sections: (d?.sections ?? []).map((s) => ({
    id: s?.id ?? 0,
    name: s?.name ?? '',
    marks: s?.marks ?? 0,
    negativeMarks: s?.negative_marks ?? 0,
    questionCount: s?.question_count ?? s?.total_questions ?? 0,
  })),
  proctoring: {
    mode: d?.proctoring?.mode ?? '',
    // OPEN BOOK when the backend disables tab-switch monitoring. Same derivation as the
    // subjective module (`monitored = !disable_tab_switch`). Backend sends it as `true` or
    // `1`, so coerce. Everything else on this object is a flag too — `mode` is never gated on.
    tabMonitored: !d?.proctoring?.disable_tab_switch,
    lockTab: d?.proctoring?.lock_tab === 1,
    forceFullscreen: d?.proctoring?.force_fullscreen === 1,
    disableCopyPaste: d?.proctoring?.disable_copy_paste === 1,
    webcamSnapshots: d?.proctoring?.webcam_snapshots === 1,
    similarityDetection: d?.proctoring?.similarity_detection === 1,
    tabSwitchThreshold: d?.proctoring?.tab_switch_threshold ?? 0,
  },
  // Canonical proctoring event catalog → { event_code: id }. Resolved at RUNTIME so
  // proctor_event_id (REQUIRED by recordProctorAction) is never hardcoded — the seed ids
  // differ per environment. Empty when the backend didn't send it.
  proctorEventIds: (d?.proctoring_events ?? []).reduce<Record<string, number>>((acc, e) => {
    if (e?.event_code && typeof e.id === 'number') acc[e.event_code] = e.id;
    return acc;
  }, {}),
});

const mapQuestion = (q: ObjQuestionDTO): ObjQuestionsVM['questions'][number] => {
  const options = (q?.test_questions_options ?? []).map((o) => ({
    id: o?.id ?? 0,
    text: o?.name ?? '',
    image: toDirectImageUrl(o?.option_img),
  }));
  // Restore prior selection (resume): first option flagged selected_option === 1.
  const selIdx = (q?.test_questions_options ?? []).findIndex((o) => o?.selected_option === 1);
  return {
    id: q?.id ?? 0,
    text: q?.name ?? '',
    image: toDirectImageUrl(q?.question_img),
    fieldType: q?.field_type ?? 1,
    sectionId: q?.section_id ?? 0,
    sectionName: q?.section_name ?? '',
    marks: q?.marks ?? 0,
    negativeMarks: q?.negative_marks ?? 0,
    options,
    selectedIndex: selIdx >= 0 ? selIdx : null,
  };
};

const mapQuestions = (d: ObjQuestionsDTO): ObjQuestionsVM => ({
  testId: d?.test_id ?? 0,
  resume: d?.resume_test === 1,
  remainingSec: d?.remaining_test_duration ?? 0,
  totalQuestions: d?.total_questions ?? (d?.questions ?? []).length,
  // Keep the server order (already ordered by `order`).
  questions: (d?.questions ?? []).map(mapQuestion),
});

// Results → the two objects the ObjectiveResultsScreen consumes. The API already computes
// the aggregates (summary/sections/topics/blooms/time), so we feed those straight into the
// `computed` (`d`) shape rather than re-deriving; per-question data drives the Review/Time
// tabs. Null-safe throughout. Correct-answer index is only present when show_answers =
// with_answers (is_correct populated); otherwise it's -1 and the Review tab is hidden.
const median = (nums: number[]): number => {
  const s = [...nums].sort((a, b) => a - b);
  if (s.length === 0) return 0;
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
};

// getObjectiveTestResults `proctor_events` → the Integrity event log (ProctorEvent[]). Server shape:
// { kind (code), msg (label), at (timestamp), severity: LOW|MEDIUM|HIGH }. We show the server's
// `msg` verbatim (falling back to a code→label map / humanized `kind` if it's ever empty), keep the
// `at` timestamp, and colour the dot amber for MEDIUM/HIGH (grey for LOW).
const OBJ_EVENT_LABEL: Record<string, string> = {
  monitoringStarted: 'Monitoring started',
  fullscreenEntered: 'Entered full-screen',
  fullscreenExited: 'Exited full-screen',
  windowFocused: 'Window focused',
  windowBlurred: 'Window lost focus',
  tabVisible: 'Returned to the app',
  tabHidden: 'Left the app',
  tab_switch: 'Left the app',
  full_screen: 'Full-screen change',
  navigationAttempted: 'Navigation attempt',
  networkDisconnected: 'Network lost',
  networkReconnected: 'Network restored',
  screenCaptureAttempted: 'Screen capture attempt',
  multiMonitorDetected: 'External display detected',
  sessionExpired: 'Session expired',
  warningIssued: 'Security warning',
  autoSubmitTriggered: 'Auto-submitted',
};
const WARN_EVENTS = new Set([
  'tabHidden',
  'tab_switch',
  'navigationAttempted',
  'screenCaptureAttempted',
  'multiMonitorDetected',
  'networkDisconnected',
  'warningIssued',
  'autoSubmitTriggered',
  'sessionExpired',
]);
const humanizeEvent = (s: string): string =>
  s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
/** `extra_details` → the label shown beside the action text. The token is either a
 *  ViolationType (LABELS has a friendly name for every one) or a PROCTOR_DETAIL constant,
 *  which humanizes cleanly (TIMER_EXPIRED → "Timer expired"). Empty/absent ⇒ no detail, so
 *  a response from a backend that doesn't send the field yet renders exactly as before. */
const detailLabel = (raw?: string): string | undefined => {
  const token = (raw ?? '').trim();
  return token ? labelForViolation(token as ViolationType) : undefined;
};
const mapProctorEvents = (raw?: ObjResultsDTO['proctor_events']): ProctorEvent[] =>
  (raw ?? []).map((p) => {
    const kind = (p.kind ?? '').trim();
    const txt =
      (p.msg ?? '').trim() ||
      OBJ_EVENT_LABEL[kind] ||
      (kind ? humanizeEvent(kind) : 'Proctoring event');
    // For a COLLAPSED row `last_seen_at` is the row's time; `at` is what a per-occurrence row
    // carries. Prefer the former and fall back, so both response shapes render correctly.
    const when = (p.last_seen_at ?? p.at ?? '').trim();
    const firstWhen = (p.first_seen_at ?? '').trim() || undefined;
    const count = typeof p.occurrence_count === 'number' ? p.occurrence_count : undefined;
    const sevRaw = (p.severity ?? '').toUpperCase();
    const sev: 'warn' | 'info' =
      sevRaw === 'HIGH' || sevRaw === 'MEDIUM' || sevRaw === 'CRITICAL' || WARN_EVENTS.has(kind)
        ? 'warn'
        : 'info';
    return { txt, when, sev, detail: detailLabel(p.extra_details), count, firstWhen };
  });

const mapResults = (d: ObjResultsDTO): ObjResultVM => {
  const qs = [...(d?.questions ?? [])].sort((a, b) => (a?.order ?? 0) - (b?.order ?? 0));
  const summary = d?.summary;

  const questions: ResultObjQuestion[] = qs.map((q: ObjResultQuestionDTO) => ({
    q: q?.question_text ?? '',
    options: (q?.options ?? []).map((o) => o?.text ?? ''),
    answer: (q?.options ?? []).findIndex((o) => o?.is_correct === true), // -1 when hidden
    topic: q?.section_name ?? '',
    bloom: q?.blooms_label ?? '',
    sol: q?.solution ?? '',
    // Actual awarded mark (server value) → the review row's +X / −Y tag. Skipped rows carry 0 but
    // render "Skipped" instead (status is null there).
    marksScored: q?.answer_status === -1 ? null : (q?.marks_scored ?? null),
  }));
  const answers: (number | null)[] = qs.map((q) => {
    if (q?.answer_status === -1) return null;
    const sel = (q?.options ?? []).findIndex((o) => o?.is_selected === true);
    return sel >= 0 ? sel : null;
  });
  const perQ = qs.map((q) => q?.time_spent ?? 0);
  const status = qs.map((q) => q?.answer_status ?? -1);
  // Question NUMBER per bar, from the backend `order` (the Time chart's x-axis label). Falls back
  // to the 1-based position when the API omits it.
  const orders = qs.map((q, i) => q?.order ?? i + 1);
  // Per-question marking for the "+X / −Y" note. The results API returns NO marking scheme, so we
  // OBSERVE it from what was actually scored: a CORRECT question's marks_scored IS its positive
  // value; a WRONG question's negative marks_scored IS its penalty. Show the exact value, or a
  // min–max range when they vary. (The old code used total÷N — a misleading average — for the
  // positive, and the first negative-scored question for the penalty, which read "−0" whenever the
  // student had no wrong answers.)
  const totalMarks = d?.test?.total_marks ?? summary?.total ?? 0;
  const posScored = qs
    .filter((q) => q?.answer_status === 1 && (q?.marks_scored ?? 0) > 0)
    .map((q) => q?.marks_scored ?? 0);
  const negScored = qs
    .filter((q) => q?.answer_status === 0 && (q?.marks_scored ?? 0) < 0)
    .map((q) => Math.abs(q?.marks_scored ?? 0));
  // Positive: observed correct-question marks; fall back to the average ONLY if nothing was correct
  // (so it's never blank on an all-wrong attempt).
  const marksPerQ = posScored.length
    ? Math.min(...posScored)
    : qs.length
      ? +(totalMarks / qs.length).toFixed(2)
      : 0;
  const marksPerQMax = posScored.length ? Math.max(...posScored) : marksPerQ;
  // Negative: observed penalties. 0 ⇒ no negative marking seen → the note hides the "−Y" clause.
  const negativeMark = negScored.length ? Math.min(...negScored) : 0;
  const negativeMarkMax = negScored.length ? Math.max(...negScored) : 0;

  const result: ObjResultData = {
    title: d?.test?.name ?? 'Test',
    course: '',
    marksPerQ,
    marksPerQMax,
    negativeMark,
    negativeMarkMax,
    totalMarks,
    passPct: d?.test?.pass_pct ?? 0,
    durationMin: Math.round((d?.test?.timelimit ?? 0) / 60),
    sections: [], // not read directly by the screen (bySection is precomputed below)
    questions,
    answers,
    perQ,
    proctor: {
      flagged: (summary?.flags ?? 0) > 0,
      warnings: summary?.flags ?? 0,
      events: mapProctorEvents(d?.proctor_events),
    },
  };

  const byTopic = (d?.topics ?? [])
    .map((t) => ({
      k: t?.topic_name ?? '',
      total: t?.total ?? 0,
      correct: t?.correct ?? 0,
      pct: Math.round(t?.pct ?? 0),
    }))
    .sort((a, b) => b.pct - a.pct);
  const answeredTimes = perQ.filter((t, i) => status[i] !== -1 && t > 0);
  const fastestI = (d?.time?.fastest?.order ?? 0) - 1;
  const slowestI = (d?.time?.slowest?.order ?? 0) - 1;

  const computed: ObjComputed = {
    N: qs.length,
    correct: summary?.correct ?? 0,
    wrong: summary?.wrong ?? 0,
    skipped: summary?.skipped ?? 0,
    marks: summary?.score ?? 0,
    pct: Math.round(summary?.score_pct ?? 0),
    passed: (summary?.score_pct ?? 0) >= (d?.test?.pass_pct ?? 0),
    // Accuracy is shown verbatim from the server (it already sends a sensible decimal), so keep
    // the decimals instead of rounding to a whole number.
    accAtt: summary?.accuracy_pct ?? 0,
    timeUsed: summary?.time_spent ?? d?.time?.total ?? 0,
    bySection: (d?.sections ?? []).map((s) => ({
      name: s?.name ?? '',
      total: s?.total ?? 0,
      correct: s?.correct ?? 0,
      // Keep up to 2 decimals so a fractional section score shows its decimals (e.g. 2.5%) instead
      // of rounding to a whole number; a whole result stays "50%" (no trailing 0).
      pct: Math.round((s?.pct ?? 0) * 100) / 100,
    })),
    byTopic,
    // Sort by cognitive level (Remember→Create) so the tab reads in pedagogical order,
    // regardless of the order the API returns them.
    byBloom: [...(d?.blooms ?? [])]
      .sort((a, b) => (a?.level ?? 0) - (b?.level ?? 0))
      .map((b) => ({
        k: b?.label ?? '',
        // Blooms report MARKS, not a correct/total question count — map marks_scored/total_marks
        // into the row's correct/total so the "1/2" sub shows real data (was "0/0" reading fields
        // the API doesn't send). pct already comes from the API.
        total: b?.total_marks ?? 0,
        correct: b?.marks_scored ?? 0,
        pct: Math.round(b?.pct ?? 0),
      })),
    weakTopic: byTopic.length ? [...byTopic].sort((a, b) => a.pct - b.pct)[0] : undefined,
    avgT: d?.time?.avg_per_question ?? 0,
    median: median(answeredTimes),
    slowestI: slowestI >= 0 ? slowestI : -1,
    fastestI: fastestI >= 0 ? fastestI : -1,
    // Fastest / slowest from the API `time` block verbatim — the time (seconds) + question order.
    // The Time tiles show these directly (perQ[order-1] was misaligned → "undefineds").
    fastestSec: d?.time?.fastest?.time ?? 0,
    fastestOrder: d?.time?.fastest?.order ?? 0,
    slowestSec: d?.time?.slowest?.time ?? 0,
    slowestOrder: d?.time?.slowest?.order ?? 0,
    maxPerQ: Math.max(1, ...perQ),
    perQ,
    orders,
    ans: answers,
    penalty: Math.abs(summary?.penalty ?? 0),
    status,
  };

  const show = d?.test?.show_answers;
  const showAnswers: ObjShowAnswers =
    show === 'none' || show === 'score_only' ? show : 'with_answers';
  return { result, computed, showAnswers };
};

export const objectiveApi = {
  /** API 1 — pre-test overview / session state. */
  getDetails: (testId: number): Promise<ObjTestVM> =>
    core
      .get<ObjEnvelope<ObjDetailsDTO>>('/getObjectiveTestDetails', { params: { test_id: testId } })
      .then((res) => safeMap('details', () => mapDetails(res.data))),

  /** Results — GET /getObjectiveTestResults (same host). 403 when results aren't released. */
  getResults: (testId: number): Promise<ObjResultVM> =>
    core
      .get<ObjEnvelope<ObjResultsDTO>>('/getObjectiveTestResults', { params: { test_id: testId } })
      .then((res) => safeMap('results', () => mapResults(res.data))),

  /** API 2 — opens the session (mints/reuses UUID) and returns questions + resume state. */
  getQuestions: (testId: number): Promise<ObjQuestionsVM> =>
    core
      .get<ObjQuestionsDTO>('/getObjectiveTestQuestions', {
        params: { test_id: testId, device_type: 1, device: DEVICE, deviceInfo: DEVICE_DETAILS },
      })
      .then((res) => safeMap('questions', () => mapQuestions(res))),

  /** API 3 — save/update a single question's answer (called on every select/change). */
  saveAnswer: (questionnaireId: number, answer: ObjAnswerPayload): Promise<unknown> =>
    core.post('/submitObjectiveQuestionAnswer', {
      questionnaire_id: questionnaireId,
      question_answers: [answer],
    }),

  /** Final submission — POST /submitObjectiveTest on the same host as details/questions
   *  (replaces the old /testsubmission gateway, which errored). Device fields + `device: 2`
   *  per answer.
   *
   *  ⚠️ The server SUMS `total_timetaken`, so every answer here carries only its UNREPORTED
   *  time (see ObjAnswerPayload) — normally 0, because the screen saves the current question
   *  immediately before submitting. Web sends just the one question it submits from; we still
   *  re-send every answered question so an answer whose mid-test save failed is recovered, and
   *  those extra entries now add 0 seconds instead of re-adding the running total. */
  submitTest: (input: {
    questionnaireId: number;
    submissionType: number; // 1 timer · 2 interruption · 3 manual · 4 tab-switch (old codes)
    answers: ObjAnswerPayload[];
    reason?: string;
  }): Promise<ObjSubmitResponseDTO> =>
    core.post<ObjSubmitResponseDTO>('/submitObjectiveTest', {
      questionnaire_id: input.questionnaireId,
      test_submission_type: input.submissionType,
      question_answers: input.answers.map((a) => ({ ...a, device: 2 })),
      device: DEVICE,
      device_details: DEVICE_DETAILS,
      reason: input.reason ?? '',
    }),

  /** API 5 — POST /objective/recordProctorAction: append ONE proctoring event for this
   *  student+test. `proctorEventId` MUST come from the details `proctorEventIds` catalog
   *  (never hardcoded). Same Lambda/host as getObjectiveTestDetails. Pass `adaptiveTest` = true
   *  for an ADAPTIVE test — the endpoint is shared, distinguished only by `adaptive_test: 1`
   *  (the adaptive runner has no dedicated per-event endpoint; it reuses this one).
   *
   *  `extraDetails` carries WHICH detection/reason this event was (see ObjProctorReport.detail).
   *  ~23 different device detections share the single `warningIssued` code — and all five
   *  auto-submit paths share `autoSubmitTriggered` — so without it the server log can't tell
   *  them apart. Always sent (empty string when there's nothing to add) so the body shape is
   *  constant, and matched server-side, so only canonical tokens go in it. */
  recordProctorAction: (
    questionnaireId: number,
    action: ObjProctorAction,
    proctorEventId: number,
    adaptiveTest = false,
    extraDetails = '',
  ): Promise<ObjProctorActionResult> =>
    core
      .post<ObjEnvelope<ObjProctorActionResult>>(
        '/objective/recordProctorAction',
        {
          questionnaire_id: questionnaireId,
          action,
          proctor_event_id: proctorEventId,
          random_test: 0,
          adaptive_test: adaptiveTest ? 1 : 0,
          extra_details: extraDetails,
        },
        // Background telemetry — a persistent 401 must fail this call only, never end the
        // student's session mid-exam.
        { skipAuthLogout: true },
      )
      .then((res) => res.data),
};
