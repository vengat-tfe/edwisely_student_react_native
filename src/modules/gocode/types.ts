// GoCode data model — typed from the live API capture (GoCoding Api Doc.md).
// Every endpoint wraps its payload in ApiEnvelope<T>; services unwrap `.data`.

export interface ApiEnvelope<T> {
  /** APPLICATION status (not HTTP). 200 = ok, 400 = bad request. */
  status: number;
  message: string;
  data: T;
}

export type Difficulty = 'Easy' | 'Medium' | 'Hard';
/** 1 = run (ungraded, needs input_data), 2 = submit (graded). Never 3. */
export type SubmissionTypeValue = 1 | 2;
/** Per-user attempt state. -1 = not attempted (others inferred). */
export type QuestionStatus = number;
export type CategoryTypeName = 'language' | 'company' | 'interview' | 'difficulty' | (string & {});

// ── getGoCodeCategories ─────────────────────────────────────────────
export interface GoCodeLevel {
  /** PRIMARY KEY threaded into questions/details/submit/history. */
  category_level_id: number;
  /** Ordinal within the category; null for single-level (company/interview). */
  level_id: number | null;
  level_name: string | null;
  total_questions: number;
  solved_questions: number;
  /** Only present on the `difficulty` category type. */
  topics?: string[];
}
export interface GoCodeCategory {
  category_id: number;
  category_name: string;
  levels: GoCodeLevel[];
}
export interface GoCodeCategoryType {
  category_type_id: number;
  category_type_name: CategoryTypeName;
  categories: GoCodeCategory[];
}

// ── getGoCodeCategoryQuestions ──────────────────────────────────────
export interface GoCodeQuestionSummary {
  question_id: number;
  title: string;
  difficulty_level: number;
  difficulty: Difficulty;
  status: QuestionStatus;
  score: number;
  acceptance_rate: number;
  topics: string[];
  order_index: number;
  is_locked: 0 | 1;
  locked_by: number[];
}
export interface GoCodeCategoryQuestions {
  category_name: string;
  level_name: string | null;
  total_questions: number;
  solved_questions: number;
  questions: GoCodeQuestionSummary[];
}

// ── getGoCodeQuestionDetails ────────────────────────────────────────
export interface GoCodeLanguage {
  question_language_id: number;
  /** Platform language id (NOT what submit wants). */
  language_id: number;
  language: string;
  /** Sphere Engine compiler id — submit body uses THIS for language_id/compiler_id. */
  se_language_id: number;
  boiler_plate: string;
}
export interface GoCodeQuestionDetails {
  question_id: number;
  title: string;
  difficulty_level: number;
  difficulty: Difficulty;
  description: string;
  examples: string;
  input_format1: string | null;
  output_format1: string | null;
  input_format2: string | null;
  output_format2: string | null;
  constraints_for_input: string;
  constraints_for_output: string;
  sample_input: string;
  sample_output: string;
  hint: string;
  sphere_engine_problem_id: number;
  master_judge_id: number | null;
  topics: string[];
  student_status: QuestionStatus;
  languages: GoCodeLanguage[];
  last_submitted_source: string | null;
  last_submitted_language_id: number | null;
}

// ── submitGoCodeQuestion / judge0 submitCode ────────────────────────
export interface SubmitGoCodeBody {
  time_spent: number;
  source: string;
  submission_type: SubmissionTypeValue;
  /** = se_language_id (e.g. 116), NOT platform language_id. Judge0 maps it to its own slug. */
  compiler_id: number;
  input_data: string;
  question_id: number;
  category_level_id: number;
  /** Sphere Engine path only — judge0's submitCode takes neither of these (handoff §2). */
  sphere_engine_problem_id: number;
  assignment_type_id: number;
  /** = se_language_id (the naming trap). Sphere Engine path only. */
  language_id: number;
}

/** `POST /goCode/judge0/submitCode` → 202. The result arrives later on the ticket channel. */
export interface Judge0Ticket {
  ticketId: string;
  executing: boolean;
}

/**
 * Judge0 execution is ASYNC, but its result payload keeps the Sphere Engine field names and
 * status scale (handoff §4), so `RunResult`/`SubmitResult` describe BOTH engines. Judge0
 * only relaxes them: `time_taken`/`memory`/`output` come back null when nothing executed
 * (e.g. a compile error), and per-test-case timings are gone (handoff §5.2).
 */
export interface RunResult {
  submission_type: 1;
  status_code: number;
  status_name: string;
  output: string | null;
  error: string | null;
  cmpinfo: string | null;
  /** Judge0: MILLISECONDS for the whole run (Sphere Engine reported seconds). */
  time_taken: number | null;
  /** Judge0: MEGABYTES for the whole run (Sphere Engine reported KB). */
  memory: number | null;
  /** Judge0 only — the run's handle. */
  ticket_id?: string;
  question_id?: number;
  input?: string | null;
}
export interface TestResult {
  test_case_no: number;
  status_code: number;
  score: number;
  passed: boolean;
  /** Judge0 names the per-case verdict; Sphere Engine used `status`. */
  status_name?: string;
  status?: string;
  error_message?: string | null;
  /** Sphere Engine only — judge0 reports timings per submission, not per case (§5.2). */
  time_taken?: number;
  memory?: number;
}
export interface SubmitResult {
  submission_type: 2;
  status_code: number;
  status_name: string;
  output: string | null;
  error: string | null;
  cmpinfo: string | null;
  time_taken: number | null;
  memory: number | null;
  score: number;
  points_earned: number;
  test_results: TestResult[];
  all_tests_passed: boolean;
  completion_status: number;
  current_streak: number;
  ticket_id?: string;
  question_id?: number;
  input?: string | null;
  /** Judge0: this ticket had already been graded (a repeat of an identical submit). */
  already_completed?: boolean;
}
export type SubmitResponse = RunResult | SubmitResult;

// ── getRecentActivities ─────────────────────────────────────────────
export interface GoCodeStats {
  solved: number;
  streak: number;
  total_points: number;
  global_rank: number | null;
}
export interface RecentActivity {
  question_id: number;
  title: string;
  difficulty_level: number;
  category_level_id: number;
  category_type_name: CategoryTypeName;
  category_name: string;
  level_name: string | null;
  marked_completed: boolean;
  submission_type: SubmissionTypeValue;
  score: number;
  status_code: number;
  status_name: string;
  last_submitted_at: string;
  time_ago: string;
}
export interface RecentActivitiesData {
  stats: GoCodeStats;
  recent_activities: RecentActivity[];
}

// ── getOverallLeaderboard ───────────────────────────────────────────
export interface LeaderboardRow {
  rank: number;
  student_id: number;
  student_name: string;
  student_rollnumber: string;
  total_points: number;
  solved: number;
  streak: number;
  rank_change: number | null;
  is_current_user: 0 | 1;
}
export interface LeaderboardData {
  your_rank: number | null;
  leaderboard: LeaderboardRow[];
}

// ── getQuestionSubmissionHistory ────────────────────────────────────
export interface SubmissionTestCase {
  test_case_id: number;
  test_case_no: number;
  input: string;
  output: string;
  status_code: number;
  status_name: string;
  score: number;
  timetaken: number;
  memory: number;
}
export interface SubmissionHistoryItem {
  student_submission_id: number;
  question_submission_id: number;
  sphere_engine_submission_id: number;
  compiler_id: number;
  compiler_name: string;
  compiler_version_name: string;
  status_code: number;
  status_name: string;
  score: number;
  execution_time: number;
  execution_memory: number;
  output: string | null;
  output_size: number | null;
  input: string | null;
  input_size: number | null;
  error: string | null;
  error_size: number | null;
  compilation_data: string | null;
  compilation_data_size: number | null;
  submission_timestamp: string;
  timespent: number;
  marked_completed: 0 | 1;
  submission_type: SubmissionTypeValue;
  source: string;
  source_size: number;
  testcases: SubmissionTestCase[];
}

// ── getGoCodeDashboard ──────────────────────────────────────────────
// The home-screen aggregate: stats + the track lists each Home section renders.
/** A single track row (one category LEVEL, flattened with its category info).
 *  Structurally a `GoCodeLevel` plus the parent category — `groupTracks` regroups
 *  these back into `GoCodeCategory[]` so the Home list renderer can reuse them. */
export interface DashboardTrack {
  category_type_id: number;
  category_type_name: CategoryTypeName;
  category_id: number;
  category_name: string;
  category_level_id: number;
  level_id: number | null;
  level_name: string | null;
  total_questions: number;
  solved_questions: number;
  topics: string[];
  /** 0–100. Present on `currently_learning`; absent on the other lists. */
  progress_percentage?: number;
}
export interface GoCodeDashboard {
  stats: GoCodeStats;
  /** Tracks with progress > 0 — the returning user's "Currently learning". */
  currently_learning: DashboardTrack[];
  /** Suggested company/interview/difficulty tracks (first-time recipes). */
  recommended_tracks: DashboardTrack[];
  /** Every language track (per level) — first-time "Start with a language". */
  language_tracks: DashboardTrack[];
}

// ── MOCK-only shapes (no API — see services/fakeData.ts) ────────────
export interface WizardGoal {
  id: string;
  label: string;
}
export interface WizardTopic {
  id: string;
  label: string;
}
export interface GeneratedProblem {
  n: number;
  name: string;
  difficulty: Difficulty;
}
export interface GeneratedTrack {
  title: string;
  language: string;
  languageEmoji: string;
  level: string;
  timeframe: string;
  topics: string[];
  problems: GeneratedProblem[];
}
/** getGoCodeReferenceSolution — the model solution + the student's own submission. */
export interface GoCodeReferenceSolution {
  reference_solution: { source: string; language: string } | null;
  submitted_solution: {
    source: string;
    compiler_id: number;
    compiler_name: string;
    compiler_version_name: string;
  } | null;
}
export interface HintTier {
  n: number;
  text: string;
  mock: boolean;
}

// ── Navigation ──────────────────────────────────────────────────────
export type GoCodeStackParamList = {
  GoCodeHome: undefined;
  GoCodeExplore: undefined;
  TrackDetail: {
    categoryLevelId: number;
    categoryName?: string;
    levelName?: string;
    /** Entered via the "By language" flow — the language is fixed, so the Editor
     *  hides its language switcher (#6). Forwarded to ProblemDetail → Editor. */
    lockLanguage?: boolean;
  };
  ProblemDetail: {
    categoryLevelId: number;
    questionId: number;
    categoryName?: string;
    levelName?: string;
    tab?: 'desc' | 'hints' | 'subs';
    /** See TrackDetail.lockLanguage (#6). */
    lockLanguage?: boolean;
  };
  Editor: {
    categoryLevelId: number;
    questionId: number;
    readOnly?: boolean;
    /** GC_007 — open a BLANK editor (clears any persisted draft; no boilerplate / last
     *  submission). Set by Start coding / Try again. */
    fresh?: boolean;
    source?: string;
    /** GC_015 — read-only "My code": the submission's compiler_id (an se_language_id), so the
     *  file/language shown matches the language it was actually submitted in. */
    sourceCompilerId?: number;
    /** Hide the language switcher — the language was fixed by the entry flow (#6). */
    lockLanguage?: boolean;
    /** Read-only "My code" result summary (#28) — derived from a past submission. */
    passedTests?: number;
    totalTests?: number;
    accepted?: boolean;
    runtimeMs?: number;
    memoryKb?: number;
    /** Submission datetime ("YYYY-MM-DD HH:mm:ss") → shown as "2 HR AGO" in read-only mode. */
    submittedAt?: string;
  };
  RunOutput: { categoryLevelId: number; questionId: number };
  SubmitSuccess: { categoryLevelId: number; questionId: number };
  Leaderboard: undefined;
  Solution: { categoryLevelId: number; questionId: number };
  // Wizard (MOCK) — selections carried in the slice, not params.
  WizardGoal: undefined;
  WizardTopics: undefined;
  WizardGenerating: undefined;
  WizardReview: undefined;
};
