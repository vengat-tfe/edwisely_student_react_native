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
  /** Previously-uploaded answer file URL (resume) — from getSubjectiveTest.answer_url. */
  savedFileUrl?: string;
}

export interface ExamSection {
  n: string;
  range: string;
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
  /** True when the student has prior progress and is resuming a started attempt. */
  resume: boolean;
  /** Seconds left on the whole-test timer (== full duration on a fresh start). */
  remainingSec: number;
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

/** Some endpoints (e.g. the Lambda token) wrap payloads as { status, message, data }. */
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
  answer_url?: string | null;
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
  disable_copy_paste?: number;
  force_fullscreen?: number;
  lock_tab?: number;
  mode?: string;
  tab_switch_threshold?: number;
  webcam_snapshots?: number;
  /** Truthy (the backend sends `true` or `1`) = tab-switch monitoring off. */
  disable_tab_switch?: number | boolean;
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
  proctoring_config?: ApiProctoringConfig;
  sections?: ApiSection[];
  questions?: ApiQuestion[];
}

/** getSubjectiveTestToken (Lambda) payload — short-lived WebSocket token. */
export interface SubjectiveTokenData {
  token?: string;
}

/** submitSubjectiveTestQuestion 400 body — questions that already have an answer. */
export interface SubjectiveConflict {
  conflict_indexes?: number[];
}

/** recordProctorAction `action` values. */
export type ProctorAction = 'tab_switch' | 'full_screen';

/** recordProctorAction response payload — cumulative counts for this attempt. */
export interface ProctorActionResult {
  action?: string;
  timestamp_ist?: string;
  tab_switch_count?: number;
  full_screen_exit_count?: number;
}

/** test_submission_type for the final submit (submitSubjectiveTest). */
export const SubmissionType = {
  timerExpired: 1,
  systemAuto: 2,
  manual: 3,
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
}

/** One graded (or pending) question in the results view model. */
export interface ResultQuestion {
  id: number;
  topic: string;
  question: string;
  answer: string;
  answerUrl: string | null;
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
}
