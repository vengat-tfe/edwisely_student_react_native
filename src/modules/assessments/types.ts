// Assessments data model (fake — no API yet). Mirrors the prototype's OBJ/ADP.
import type { FacultyEndedVariant } from '@core/components';

import type { ToneKey } from './theme';

export type AssessKind = ToneKey; // 'obj' | 'adp'

export interface ObjectiveQuestion {
  q: string;
  options: string[];
  /** 0-based index of the correct option */
  answer: number;
  topic: string;
}
export interface ObjectiveSection {
  name: string;
  /** inclusive question-index range */
  from: number;
  to: number;
}
export interface ObjectiveAssessment {
  kind: 'obj';
  kindLabel: string;
  title: string;
  course: string;
  code: string;
  from: string;
  due: string;
  durationMin: number;
  totalMarks: number;
  marksPerQ: number;
  negativeMark: number;
  passPct: number;
  instructions: string[];
  sections: ObjectiveSection[];
  questions: ObjectiveQuestion[];
}

export type Difficulty = 'Easy' | 'Medium' | 'Hard';
export interface AdaptiveQuestion {
  d: Difficulty;
  q: string;
  options: string[];
  answer: number;
  topic: string;
}
export interface AdaptiveAssessment {
  kind: 'adp';
  kindLabel: string;
  title: string;
  course: string;
  code: string;
  from: string;
  due: string;
  durationMin: number;
  startDifficulty: Difficulty;
  marksPerQ: number;
  negativeMark: number;
  instructions: string[];
  pool: AdaptiveQuestion[];
}

export type Assessment = ObjectiveAssessment | AdaptiveAssessment;

export interface AdaptiveHistoryEntry {
  q: AdaptiveQuestion;
  picked: number;
  correct: boolean;
  d: Difficulty;
  topic: string;
  bloom: string;
  timeMs: number;
}

// ── results (a fixed sample graded attempt — the "Results ready" tiles are static) ──
export interface ProctorEvent {
  txt: string;
  when: string;
  sev: 'warn' | 'info';
  /** WHICH detection/reason this event was, from the server's `extra_details` — shown beside
   *  `txt` so a generic "Security warning" / "Auto-submitted" row says what actually happened.
   *  Undefined when the backend didn't send the field (then the row renders as it always did). */
  detail?: string;
  /** How many times this event occurred, when the backend collapses repeats into one row.
   *  Undefined or 1 ⇒ a single occurrence and no count is shown. */
  count?: number;
  /** When it was FIRST seen, for a collapsed row — `when` is then the LAST time, so the two
   *  together give the duration the condition held. */
  firstWhen?: string;
}
export interface Proctor {
  flagged: boolean;
  warnings: number;
  events: ProctorEvent[];
}
export interface ResultObjQuestion {
  q: string;
  options: string[];
  answer: number;
  topic: string;
  bloom: string;
  sol: string;
  /** Actual mark awarded for this question (correct → +ve, wrong → −ve/0, skipped → 0). Null when
   *  the source doesn't provide per-question marks (e.g. the demo flow). Drives the review row's
   *  +X / −Y / Skipped tag. */
  marksScored?: number | null;
}
export interface ObjResultData {
  title: string;
  course: string;
  /** Per-question positive mark (min observed). `marksPerQMax` > this when marks vary → show a range. */
  marksPerQ: number;
  marksPerQMax?: number;
  /** Per-question penalty (min observed). 0 ⇒ no negative marking → hide the "−Y per wrong" note.
   *  `negativeMarkMax` > this when penalties vary → show a range. */
  negativeMark: number;
  negativeMarkMax?: number;
  totalMarks: number;
  passPct: number;
  durationMin: number;
  sections: ObjectiveSection[];
  questions: ResultObjQuestion[];
  answers: (number | null)[];
  perQ: number[];
  proctor: Proctor;
}
export interface AdaResultEntry {
  d: Difficulty;
  bloom: string;
  correct: boolean;
  picked: number;
  timeMs: number;
  topic: string;
  q: string;
  options: string[];
  answer: number;
  sol: string;
}
export interface AdaResultData {
  title: string;
  course: string;
  durationMin: number;
  history: AdaResultEntry[];
  startDifficulty: Difficulty;
  proctor: Proctor;
}

// ── Adaptive ability model (IRT-style theta) — the centrepiece of the adaptive
// result. An adaptive test measures ABILITY and how much it grew, not percent
// correct. Rebuilt from what the engine served (difficulty = the target it aimed
// at). Ported 1:1 from the prototype's abilityModel(). ──
export interface AbilityMastery {
  // mastery_band labels + the newer mastery_level scale (Expert … Struggling, handoff §2.5).
  label:
    | 'Unknown'
    | 'Beginning'
    | 'Developing'
    | 'Proficient'
    | 'Advanced'
    | 'Expert'
    | 'Intermediate'
    | 'Beginner'
    | 'Struggling';
  tone: string; // resolved theme colour (not a CSS var)
}
export interface AbilityPathEntry {
  order: number;
  thetaValue: number; // difficulty the test aimed at (Easy −1 · Medium 0 · Hard +1)
  isCorrect: boolean;
  state: 'correct' | 'wrong' | 'skipped'; // skipped = unanswered (is_correct -1)
  timeSec: number;
  classSec: number; // class-average seconds for that difficulty
  h?: AdaResultEntry; // full question — only present in the mock model, not the real API
}
export interface AbilityBoardEntry {
  id: string;
  name: string;
  abilityScore: number;
  served: number;
  you: boolean;
  rank: number;
  rollNumber?: string; // real leaderboard only
}
export interface AbilityTopic {
  topic: string;
  served: number;
  correct: number;
  initialTheta: number;
  finalTheta: number;
  delta: number;
  mastery: AbilityMastery;
  acc: number;
}
export interface AbilityModel {
  trend: number[]; // theta after each answer (starts with the initial estimate)
  path: AbilityPathEntry[];
  initialTheta: number;
  finalTheta: number;
  growth: number;
  abilityScore: number; // theta mapped to 0–100
  mastery: AbilityMastery;
  correctCount: number;
  wrongCount: number;
  servedCount: number;
  totalTimeSec: number;
  rank: number;
  percentile: number;
  board: AbilityBoardEntry[];
  classAvgAbility: number;
  topics: AbilityTopic[];
}

export type AssessmentsStackParamList = {
  AssessmentsHome: undefined;
  // `testId` present for real objective tests (from an external list); the fake
  // adaptive flow omits it. `origin` = the ROOT route that launched this flow (e.g.
  // 'activitywall' | 'dashboard'); threaded through to Submitted so its "Back to
  // assessments" returns to where the user came from instead of popToTop()'ing the
  // inner stack. Absent for the internal inbox flow → that keeps popping to the inbox.
  AssessmentsIntro: { kind: AssessKind; testId?: number; origin?: string };
  // `title` + `doe` (deadline) passed from the Intro (already fetched) so the exam doesn't
  // re-fetch details. `doe` caps the timer: effective time = min(remaining_test_duration,
  // time-until-doe).
  // `details` is the ObjTestVM the Intro already fetched (proctoring config + proctor-event catalog
  // + attempts). Passed forward so the exam screen does NOT re-hit getObjectiveTestDetails — that
  // endpoint is an attempt-counting "session open", and a 2nd call sometimes 409s.
  ObjectiveExam: {
    testId: number;
    title?: string;
    doe?: string;
    origin?: string;
    details?: ObjTestVM;
  };
  AdaptiveExam: { testId: number; origin?: string };
  // `title` = the real assessment name (from the exam), so the receipt shows THIS test's name
  // rather than the fake OBJ/ADP prototype title. Optional — the fake/demo flow omits it.
  AssessmentsSubmitted: {
    kind: AssessKind;
    answered: number;
    origin?: string;
    title?: string;
    /** Objective only — read this attempt's device proctoring log (stored by test_id). */
    testId?: number;
    /** Set when a faculty realtime event brought us here → shows the FacultyEndedNotice banner.
     *  'removed' = only this student; 'ended' = the whole session. Absent on a normal submit. */
    endedByFaculty?: FacultyEndedVariant;
  };
  ObjectiveResults: { testId: number };
  AdaptiveResults: { testId?: number } | undefined;
};

// ───────────────────────────────────────────────────────────────────────────
// Objective test API (OBJECTIVE_TEST_API_HANDOFF). DTOs mirror the saved response
// bodies; VMs are what the screens consume. Mappers (in services) MUST be null-safe.
// ───────────────────────────────────────────────────────────────────────────
export interface ObjEnvelope<T> {
  status: number;
  message: string;
  data: T;
}

/** getObjectiveTestDetails → `proctoring`. Faculty picks a MODE preset in the web app
 *  (Open book / Standard / Restricted / Strict / Custom) and the backend resolves it into
 *  these individual flags. The app drives every behaviour off the FLAGS, never off `mode` —
 *  "Custom" lets faculty hand-tune each control, so the preset name isn't authoritative. */
export interface ObjProctoringDTO {
  /** Preset label only (display/debug) — never gate behaviour on this. */
  mode: string;
  lock_tab: number;
  disable_copy_paste: number;
  force_fullscreen: number;
  webcam_snapshots: number;
  similarity_detection: number;
  tab_switch_threshold: number;
  /** Truthy (`true` or `1`) = tab-switch monitoring OFF (open book). Same field/semantics as
   *  the subjective module's proctoring_config.disable_tab_switch. */
  disable_tab_switch?: number | boolean;
}
/** One row of the canonical proctoring event catalog (getObjectiveTestDetails
 *  `proctoring_events`). `proctor_event_id` is resolved from this by `event_code` at
 *  RUNTIME — never hardcode the id (seed values differ per environment). */
export interface ObjProctoringEventDTO {
  id: number;
  event_code: string;
  severity?: string;
  description?: string;
}
export interface ObjSectionDTO {
  id: number;
  name: string;
  marks: number;
  negative_marks: number;
  instructions: string | null;
  partial_credit?: number;
  question_count?: number;
  total_questions?: number;
}
/** GET /getObjectiveTestDetails → data */
export interface ObjDetailsDTO {
  test_id: number;
  name: string;
  description: string;
  subject_name: string;
  faculty_name: string;
  start_time: string | null;
  doe: string;
  timelimit: number;
  effective_timelimit: number;
  total_marks: number;
  /** Total opens allowed for this test — a numeric string (e.g. "1") OR the literal "unlimited". */
  attempts: string;
  /** How many times the student has already OPENED the test. Together with `attempts` this
   *  tells us whether leaving mid-test still permits re-entry. */
  opened_count?: number;
  reopen_count?: number;
  partial_credit: number;
  test_status: string; // draft | scheduled | live | ended | released
  student_status: string; // not_started | in_progress | submitted
  resume_test: number;
  remaining_test_duration: number;
  already_submitted: boolean;
  sections: ObjSectionDTO[];
  total_sections: number;
  total_questions: number;
  proctoring: ObjProctoringDTO;
  /** Canonical proctoring event catalog — resolve proctor_event_id by event_code. */
  proctoring_events?: ObjProctoringEventDTO[];
}

// ── recordProctorAction (POST /objective/recordProctorAction) ──
/** The canonical `proctoring_events` catalog codes (recordProctorAction handoff). The backend
 *  takes `action` as a free string, and `proctor_event_id` is resolved from the details
 *  catalog BY THIS CODE at runtime — so the union is the catalog, not a hand-picked subset.
 *  Which device violations map onto which code lives in VIOLATION_PROCTOR (objectiveApi). */
export type ObjProctorEventCode =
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
  | 'windowResized';

/** `action` sent to recordProctorAction. `tab_switch` / `full_screen` are the legacy
 *  semantic actions (kept so the backend's tab-switch bookkeeping is unchanged); every other
 *  event is reported under its catalog code. */
export type ObjProctorAction = 'tab_switch' | 'full_screen' | ObjProctorEventCode;

/** recordProctorAction 200 `data`.
 *  ⚠️ BACKEND TODO: unlike the SUBJECTIVE version, this does NOT return cumulative counts
 *  (`tab_switch_count`), so it can't drive the auto-submit threshold. The old /logTabSwitch
 *  (which supplied the server's `allow_test`) was REMOVED — it 401'd on every call — so the
 *  threshold is now counted client-side in ObjectiveExamScreen against
 *  proctoring.tab_switch_threshold. If a count is added here, prefer it: server-authoritative
 *  and it survives an app restart, which the local count does not. */
export interface ObjProctorActionResult {
  action?: string;
  proctor_event_id?: number;
  timestamp_ist?: string;
}

export interface ObjOptionDTO {
  id: number;
  name: string;
  media: number;
  option_img: string;
  is_answer: number; // always 0 (correct answer never sent)
  question_id: number;
  selected_option: number; // 1 if previously chosen (resume)
}
export interface ObjQuestionDTO {
  id: number;
  name: string;
  math_type: number;
  field_type: number; // 1 MCQ · 2 multi-select · 3 ordering
  media: number;
  question_img: string;
  section_id: number;
  section_name: string;
  marks: number;
  negative_marks: number;
  order: number;
  option_order: number;
  test_questions_options: ObjOptionDTO[];
}
/** GET /getObjectiveTestQuestions → top-level (NOT wrapped in `data`) */
export interface ObjQuestionsDTO {
  status: number;
  message: string;
  test_id: number;
  resume_test: number;
  remaining_test_duration: number;
  total_questions: number;
  sections: ObjSectionDTO[];
  questions: ObjQuestionDTO[];
}

/** `test_submission_type` sent to submitObjectiveTest. Mirrors the web student app's
 *  handleAutoSubmit codes (and the subjective module's SubmissionType). */
export const ObjSubmissionType = {
  timerExpired: 1,
  interruption: 2, // student removed by faculty / session interrupted
  manual: 3,
  tabSwitch: 4,
  facultySubmitted: 5, // faculty ended the test / force-submitted over realtime
} as const;
export type ObjSubmissionTypeValue = (typeof ObjSubmissionType)[keyof typeof ObjSubmissionType];

/** POST /testsubmission → top-level */
export interface ObjSubmitResponseDTO {
  status: number;
  message: string;
  submission_id: string;
  submitted_questions_count: number;
  test_submission_type: number;
}

// ── view models ──
export interface ObjTestVM {
  testId: number;
  title: string;
  subject: string;
  faculty: string;
  description: string;
  durationSec: number; // effective_timelimit
  remainingSec: number; // remaining_test_duration
  totalMarks: number;
  totalQuestions: number;
  /** Total opens allowed — `Infinity` when the test allows unlimited attempts. */
  attempts: number;
  /** Opens already used. `attempts - max(openedCount, 1) > 0` ⇒ the student can leave and
   *  re-enter; otherwise leaving ends their only remaining open (see the exit sheet copy).
   *  Unlimited attempts ⇒ `attempts` is Infinity ⇒ always re-enterable. */
  openedCount: number;
  testStatus: string;
  studentStatus: string;
  resume: boolean;
  alreadySubmitted: boolean;
  startTime: string | null;
  doe: string;
  sections: {
    id: number;
    name: string;
    marks: number;
    negativeMarks: number;
    questionCount: number;
  }[];
  /** Resolved proctoring controls. Every behaviour is driven by these FLAGS, not by `mode`. */
  proctoring: {
    /** Preset label — display/debug only. Never gate on it (Custom hand-tunes the flags). */
    mode: string;
    /** false ⇒ OPEN BOOK: no tab-switch reporting, no threshold auto-submit, and the Intro
     *  skips the Device-Admin pre-flight (so kiosk never engages). Screenshot-blocking still
     *  applies at all times — it needs no permission and is not part of the mode presets. */
    tabMonitored: boolean;
    lockTab: boolean;
    forceFullscreen: boolean;
    /** Block text selection/copy in questions. */
    disableCopyPaste: boolean;
    /** ⚠️ NOT IMPLEMENTED on mobile — a Strict test will NOT capture webcam snapshots. */
    webcamSnapshots: boolean;
    /** Server-side only; no app behaviour. */
    similarityDetection: boolean;
    tabSwitchThreshold: number;
  };
  /** proctoring_events catalog mapped event_code → id. Used to resolve the REQUIRED
   *  proctor_event_id at runtime. Empty when the backend didn't send the catalog — the
   *  caller then SKIPS the report rather than sending an invalid id (it would 400). */
  proctorEventIds: Record<string, number>;
}
export interface ObjOptionVM {
  id: number;
  text: string;
  image: string | null;
}
export interface ObjQuestionVM {
  id: number;
  text: string;
  image: string | null;
  fieldType: number; // 1 = MCQ (2/3 not supported by the UI yet)
  sectionId: number;
  sectionName: string;
  marks: number;
  negativeMarks: number;
  options: ObjOptionVM[];
  /** 0-based option index the student had selected (resume), or null. */
  selectedIndex: number | null;
}
export interface ObjQuestionsVM {
  testId: number;
  resume: boolean;
  remainingSec: number;
  totalQuestions: number;
  questions: ObjQuestionVM[];
}

/** One answer save (API 3 body row); also reused inside the final submission. */
export interface ObjAnswerPayload {
  question_id: number;
  question_option_id: number[];
  field_type: number;
  option_order: number;
  /** Seconds NOT YET REPORTED for this question — a DELTA, never a running total. The server
   *  SUMS this across every call (confirmed with the backend), exactly as the web client relies
   *  on: web posts one visit's time per question-leave. */
  total_timetaken: number;
  /** ONE flat interval `[start, end, secs]`, matching the web payload — a real array, not a
   *  JSON string, and not nested. `[]` when this payload carries no new time (a question
   *  re-sent at submit purely so an answer that never saved is recovered). */
  timetaken: (string | number)[];
  action_type: number; // 1 Next · 2 Submit · 3 nav/timeout · 4 Prev
  internet_speed: number;
  screenshot: number;
  question_section_id: number;
  question_section_marks: number;
  started_time: string;
  isBookMarked: boolean;
}

// ── GET /getObjectiveTestResults (results scorecard) ──
export type ObjShowAnswers = 'none' | 'score_only' | 'with_answers';

export interface ObjResultOptionDTO {
  id: number;
  text: string;
  is_correct: boolean | null; // null when show_answers = score_only/none
  is_selected: boolean;
}
export interface ObjResultQuestionDTO {
  order: number;
  question_id: number;
  question_text: string;
  question_img: string;
  section_id: number;
  section_name: string;
  blooms_level: number;
  blooms_label: string;
  difficulty_level: number;
  answer_status: number; // 1 correct · 0 wrong · -1 skipped
  time_spent: number;
  marks_scored: number;
  selected_option_id: string | number | null;
  options: ObjResultOptionDTO[];
  solution: string;
  solution_image: string;
}
export interface ObjResultsDTO {
  test: {
    id: number;
    name: string;
    total_marks: number;
    timelimit: number;
    pass_pct: number;
    show_answers: string;
  };
  summary: {
    score: number;
    total: number;
    score_pct: number;
    label: string;
    correct: number;
    wrong: number;
    skipped: number;
    penalty: number;
    accuracy_pct: number;
    time_spent: number;
    flags: number;
  };
  sections: {
    id: number;
    name: string;
    correct: number;
    wrong: number;
    skipped: number;
    total: number;
    pct: number;
    time: number;
  }[];
  topics: {
    topic_id: number;
    topic_name: string;
    correct: number;
    total: number;
    unanswered: number;
    pct: number;
  }[];
  // Blooms come as MARKS (marks_scored / total_marks), NOT a correct/total question count.
  blooms: {
    level: number;
    label: string;
    marks_scored: number;
    total_marks: number;
    pct: number;
  }[];
  questions: ObjResultQuestionDTO[];
  time: {
    total: number;
    avg_per_question: number;
    fastest: { order: number; time: number; question_id: number };
    slowest: { order: number; time: number; question_id: number };
  };
  /** Proctoring events recorded during the attempt (getObjectiveTestResults) → the Integrity event
   *  log. `kind` = event code, `msg` = display label, `at` = "YYYY-MM-DD HH:mm:ss",
   *  `severity` = LOW | MEDIUM | HIGH. */
  proctor_events?: {
    kind?: string;
    msg?: string;
    at?: string;
    severity?: string;
    /** The canonical detection/reason token this event was recorded with (see
     *  ObjProctorReport.detail). Optional — older responses don't carry it. */
    extra_details?: string;
    /** How many times this exact (event_code, extra_details) pair occurred, when the backend
     *  COLLAPSES repeats into one row instead of returning each occurrence. A persistent
     *  condition (VPN up, hotspot on) is re-detected for as long as it lasts, so collapsed it
     *  reads "VPN detected ×146, 12:47:25 → 12:49:13" instead of 146 identical rows.
     *  All three are optional: absent ⇒ one occurrence, rendered exactly as before. */
    occurrence_count?: number;
    first_seen_at?: string;
    last_seen_at?: string;
  }[];
}
