// Subjective assessment data model (fake — no API yet). Mirrors the prototype.

export type SubjectiveScreenName = 'instructions' | 'test' | 'receipt' | 'results' | 'detail';

export type AnswerMode = 'bulk' | 'perq';

export interface Question {
  /** Backend question id (from the API); undefined for fake/prototype data. */
  id?: number;
  part: string;
  topic: string;
  marks: number;
  q: string; // may contain simple <b> markers — rendered as plain text
  answer: string;
  feedback: string;
  strengths: string[];
  improve: string[];
  file: string;
  fsize: string;
  score: number;
  /** Previously-submitted text answer (resume) — from getSubjectiveTest.answer. */
  savedAnswer?: string;
  /** Previously-uploaded answer file URLs (resume) — from getSubjectiveTest.answer_url.
   *  Seeds the EDITABLE `savedUrls` state on the test screen: shown as removable chips, and
   *  re-sent on each per-question save as the submit's `existing_s3_urls` (the backend keeps
   *  them and appends new uploads), so a resumed upload can be removed or replaced. */
  savedFileUrls?: string[];
  /** Instructions of the part this question belongs to (same text as its ExamSection). */
  partInstructions?: string;
}

export interface ExamSection {
  n: string;
  range: string;
  /** Part-level instructions shown to the student (instructions screen + each question of the
   *  part). From getSubjectiveTest.sections[].instructions only — '' when the API sends none,
   *  and the UI then shows nothing for that part. */
  instructions: string;
}

export type Severity = 'danger' | 'warn' | 'info';

export interface IntegrityEvent {
  sev: Severity;
  msg: string;
  at: string;
}

export interface GradedReport {
  by: string;
  on: string;
  grade: string;
  overall: string;
  integrity: { warnings: number; events: IntegrityEvent[] };
}

export interface Exam {
  title: string;
  course: string;
  code: string;
  qCount: number;
  durationMin: number;
  totalMarks: number;
  scored: number;
  upload: { maxFiles: number; maxSizeMB: number; formats: string[] };
  sections: ExamSection[];
  instructions: string[];
  questions: Question[];
  graded: GradedReport;
  /** Answer mode from submission_mode: 'one_go' → 'bulk', else 'perq'. */
  mode: AnswerMode;
  /** Max allowed tab switches before auto-submit (0 = no limit). From proctoring_config. */
  tabSwitchThreshold: number;
  /** True → tab-switch monitoring is off (no warn popup / record / auto-submit). */
  disableTabSwitch: boolean;
  /** True → copy/paste is blocked in the answer field (proctoring_config.disable_copy_paste). */
  disableCopyPaste: boolean;
  /** True → the test must stay full screen: split-screen / multi-window is a violation
   *  (proctoring_config.force_fullscreen). Prevention is also enforced natively
   *  (resizeableActivity=false / UIRequiresFullScreen); this drives the in-app response. */
  forceFullscreen: boolean;
  /** True → the app is locked to the test (kiosk / screen-pin) (proctoring_config.lock_tab). */
  lockTab: boolean;
  /** True for an open-book assessment (proctoring_config.mode === 'open_book'): NO kiosk,
   *  NO tab-switch logging, regardless of the individual flags. Forces monitored=false. */
  openBook: boolean;
  /** True when the app actually monitors/logs behaviour (tab switch, focus loss).
   *  False for open-book assessments (proctoring off) — drives the instructions note
   *  so we don't claim "monitored / tab switches logged" when nothing is monitored. */
  monitored: boolean;
  /** True when the student has prior progress and is resuming a started attempt. */
  resume: boolean;
  /** one_go resume: the combined answer sheet already on the server (null when none). Shown in
   *  the upload box so a resumed student sees it instead of an empty box, and lets them submit
   *  without re-uploading. */
  savedAnswerSheet: { url: string; name: string; submittedAt: string } | null;
  /** Seconds left on the whole-test timer (== full duration on a fresh start). */
  remainingSec: number;
  /** proctoring_events catalog mapped event_code → id (from getSubjectiveTest). Used to
   *  resolve the now-REQUIRED proctor_event_id when reporting a violation. Empty {} when
   *  the backend didn't send the catalog. */
  proctorEventIds: Record<string, number>;
}

/** Lab toggles (in the prototype these are dev controls; here they're config). */
export interface SubjectiveConfig {
  count: 5 | 20;
  feedback: 'feedback' | 'detailed';
  integ: 'on' | 'off';
}

export type SubjectiveStackParamList = {
  /** Activity wall — the list of the student's subjective tests (entry screen). */
  SubjectiveList: undefined;
  /** Opens a test. `questionnaireId` = the activity's id; `view: 'result'` jumps
   *  straight to the results page (used for already-completed tests). */
  Subjective: { questionnaireId?: number; view?: 'result' } | undefined;
};

// ─────────────────────────────────────────────────────────────────────────────
// Activity wall (getActivityWallDataByType, activity_type 3 = Subjective).
// One tile per test. `take_test`/`view_result` drive the tap action.
// ─────────────────────────────────────────────────────────────────────────────
export interface SubjectiveActivity {
  /** == questionnaire_id for the test/results endpoints. */
  activity_id: number;
  activity_name: string;
  display_name?: string;
  subject_name?: string;
  activity_phase?: string;
  start_time?: string | null;
  end_time?: string | null;
  date_field?: string | null;
  test_duration?: number;
  no_of_questions?: number;
  marks?: number;
  /** 1 = the student may take/resume the test. */
  take_test?: number;
  /** 1 = results are available to view. */
  view_result?: number;
  /** 1 = an in-progress attempt can be resumed. */
  resume_test?: number;
  number_attempted?: number;
  college_account_details?: { faculty_name?: string | null } | null;
}

// ─────────────────────────────────────────────────────────────────────────────
// API DTOs — Edwisely Subjective Assessment backend.
//
// CONFIRMED from a live getSubjectiveTest response (test_id 1772). The payload is
// FLAT — status/message/fields sit at the root, there is NO { data } wrapper. All
// fields stay optional/loose and are consumed in exactly ONE place — `mapApiToExam`
// in data/exam.ts — so any future shape drift is a one-function fix.
// ─────────────────────────────────────────────────────────────────────────────

/** Some endpoints (e.g. the graded-results Lambda) wrap payloads as { status, message, data }. */
export interface SubjectiveEnvelope<T> {
  status: number;
  message: string;
  data: T;
}

/** A single question from getSubjectiveTest. `name` holds the question text and
 *  may contain HTML / LaTeX / inline <img>. */
export interface ApiQuestion {
  id: number;
  name?: string;
  marks?: number;
  section_id?: number;
  section_name?: string;
  blooms_level?: string;
  difficulty_level?: string;
  instructions?: string;
  question_img?: string | null;
  answer?: string | null;
  /** Previously-uploaded answer file URL(s). The backend returns an ARRAY (one entry
   *  per uploaded file); older shapes may send a single string. */
  answer_url?: string[] | string | null;
  time_taken?: number | null;
  /** Per-question time limit in SECONDS. */
  timelimit?: number;
}

/** A section (part) from getSubjectiveTest. */
export interface ApiSection {
  id: number;
  name?: string;
  marks?: number;
  instructions?: string;
  total_questions?: number;
}

/** Proctoring flags the backend wants the client to enforce. */
export interface ApiProctoringConfig {
  /** Truthy (`true` or `1`) = block copy/paste in the answer field. */
  disable_copy_paste?: number | boolean;
  force_fullscreen?: number;
  lock_tab?: number;
  mode?: string;
  tab_switch_threshold?: number;
  webcam_snapshots?: number;
  /** Truthy (the backend sends `true` or `1`) = tab-switch monitoring off. */
  disable_tab_switch?: number | boolean;
}

/** One row of the canonical proctoring event catalog (getSubjectiveTest.proctoring_events).
 *  The client resolves `proctor_event_id` from this by `event_code` at RUNTIME — never
 *  hardcode the id (seed values differ per environment). */
export interface ApiProctoringEvent {
  id: number;
  event_code: string;
  severity?: string;
  description?: string;
}

/** getSubjectiveTest payload (flat — no envelope). */
export interface ApiSubjectiveTest {
  status?: number;
  message?: string;
  test_id?: number;
  name?: string;
  description?: string;
  subject_id?: number;
  subject_name?: string;
  semester_id?: number;
  faculty_id?: number;
  faculty_name?: string;
  total_marks?: number;
  total_questions?: number;
  /** Whole-test time limit in SECONDS. */
  timelimit?: number;
  /** Seconds left for a resumed attempt (== timelimit on a fresh start). */
  remaining_test_duration?: number;
  resume_test?: number;
  submission_mode?: string;
  /** one_go upload rules — apply only when submission_mode is 'one_go'. */
  max_files_allowed?: number;
  one_go_formats?: string[];
  one_go_max_size_mb?: number;
  /** one_go: the combined answer sheet already uploaded for this attempt (all three null for
   *  per_question, and for one_go when nothing is uploaded yet). Lets a resume show the file. */
  answer_sheet_url?: string | null;
  answer_sheet_name?: string | null;
  answer_sheet_submitted_at?: string | null;
  proctoring_config?: ApiProctoringConfig;
  /** Canonical proctoring event catalog — resolve proctor_event_id by event_code. */
  proctoring_events?: ApiProctoringEvent[];
  sections?: ApiSection[];
  questions?: ApiQuestion[];
}

/** submitSubjectiveTestQuestion 400 body — questions that already have an answer. */
export interface SubjectiveConflict {
  conflict_indexes?: number[];
}

/** The canonical proctoring_events catalog codes (getSubjectiveTest.proctoring_events). The
 *  backend takes recordProctorAction's `action` as a FREE STRING and resolves the REQUIRED
 *  proctor_event_id from the catalog BY THIS CODE at runtime (ids differ per environment — never
 *  hardcode). Which detected action maps onto which code lives in PROCTOR_EVENT_CODE /
 *  VIOLATION_EVENT (data/exam.ts). */
export type ProctorEventCode =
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
  | 'guidedAccessExited';

/** `action` sent to recordProctorAction. `tab_switch` / `full_screen` are the legacy semantic
 *  actions (kept so the backend's tab-switch / full-screen-exit bookkeeping — and the returned
 *  counts that drive the threshold — keep working); every other event is reported under its
 *  catalog code. */
export type ProctorAction = 'tab_switch' | 'full_screen' | ProctorEventCode;

/** recordProctorAction response payload — cumulative counts for this attempt. */
export interface ProctorActionResult {
  action?: string;
  /** The proctoring_events.id this action was recorded against (echoed back). */
  proctor_event_id?: number;
  timestamp_ist?: string;
  tab_switch_count?: number;
  full_screen_exit_count?: number;
}

/** test_submission_type for the final submit (submitSubjectiveTest). */
export const SubmissionType = {
  timerExpired: 1,
  systemAuto: 2,
  manual: 3,
  facultySubmitted: 5, // faculty ended the assessment / removed the student over realtime
} as const;
export type SubmissionTypeValue = (typeof SubmissionType)[keyof typeof SubmissionType];

// ─────────────────────────────────────────────────────────────────────────────
// getStudentSubjectiveTestResults (results Lambda) — CONFIRMED from test_id 1772.
// Enveloped ({ status, message, data }). Each section repeats the FULL question
// set, and a not-yet-graded test has null marks_scored / faculty_comments. Both
// are handled in mapApiToResult (data/results.ts).
// ─────────────────────────────────────────────────────────────────────────────

export interface ApiResultQuestion {
  question_id: number;
  question?: string;
  question_img?: string | null;
  /** Student's submitted text answer (null if none). */
  questionnaire_answer?: string | null;
  /** Student's uploaded answer file URL (null if none). */
  questionnaire_answer_url?: string | null;
  /** Marks awarded — null until graded. */
  marks_scored?: number | null;
  total_marks?: number;
  faculty_comments?: string | null;
  strengths?: string;
  areas_of_improvement?: string;
  /** 1 = the student answered this question, 0 = skipped. */
  question_attempted?: number;
}

export interface ApiResultSection {
  section_id: number;
  section_name?: string;
  marks?: number;
  questions?: ApiResultQuestion[];
}

export interface ApiSubjectiveResultsData {
  test_id?: number;
  test_name?: string;
  description?: string;
  start_time?: string;
  end_time?: string;
  submission_mode?: string;
  overall_feedback?: string;
  /** Evaluator details (present once graded). */
  faculty_details?: { faculty_id?: number; faculty_name?: string };
  student?: { student_id?: number; student_name?: string; student_rollnumber?: string };
  submission_id?: number;
  is_student_attempted?: boolean;
  /** Combined answer sheet (bulk submission), if any. */
  answer_sheet_url?: string | null;
  sections?: ApiResultSection[];
  ai_eval_enabled?: number;
  /** Proctoring events logged during the attempt (tab switches, full-screen exits …). */
  proctor_actions?: { action?: string; time_stamp?: string }[];
}

/** One graded (or pending) question in the results view model. */
export interface ResultQuestion {
  id: number;
  topic: string;
  question: string;
  answer: string;
  /** Student's uploaded answer file URLs. The backend joins multiple files with a backslash run
   *  in one column, so this is a split list (empty when none). */
  answerUrls: string[];
  marks: number;
  /** null = not graded yet. */
  score: number | null;
  feedback: string;
  strengths: string[];
  improve: string[];
  attempted: boolean;
}

/** A part/section of the results, with its own questions. */
export interface ResultSection {
  id: number;
  name: string;
  questions: ResultQuestion[];
}

/** Self-contained results view model (does NOT depend on the Exam/test payload). */
export interface SubjectiveResult {
  testId: number;
  title: string;
  studentName: string;
  rollNumber: string;
  /** Evaluator name (empty until graded) — shown as "Graded by …". */
  facultyName: string;
  /** Graded-on date string as the API provides it (empty if none). */
  gradedOn: string;
  overallFeedback: string;
  answerSheetUrl: string | null;
  attempted: boolean;
  /** True once any question has a score (faculty/AI grading done). */
  graded: boolean;
  scored: number;
  totalMarks: number;
  /** Letter grade, computed from the percentage; null while ungraded. */
  grade: string | null;
  /** Questions grouped by section/part (each part is rendered separately). */
  sections: ResultSection[];
  /** Proctoring events recorded during the attempt (from proctor_actions), newest
   *  first — shown as an integrity log on the results screen. */
  proctorActions: ProctorLogEntry[];
}

/** One proctoring event row on the results screen. */
export interface ProctorLogEntry {
  /** Raw action code, e.g. "tab_switch". */
  action: string;
  /** Human-readable description, e.g. "Switched away from the test". */
  label: string;
  /** Formatted timestamp, e.g. "6 Jul 2026 · 11:54". */
  at: string;
}
