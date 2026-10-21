// Domain types for the coding-assessment module + its navigation param list.
import type { FacultyEndedVariant } from '@core/components';

export type Difficulty = 'Easy' | 'Medium' | 'Hard';
export type Language = 'JavaScript' | 'Python' | 'Java' | 'C++' | 'C';
export type TestTab = 'problem' | 'code' | 'result';
export type ResultSubTab = 'result' | 'custom' | 'subs';
export type ResultProblemTab = 'problem' | 'code' | 'result';

export interface Example {
  in: string;
  out: string;
  note?: string;
}

export interface TestCase {
  in: string;
  exp: string;
}

export interface RubricCriterion {
  c: string;
  m: number;
  lv: [string, string, string];
}

export interface GradedData {
  rubric: RubricCriterion[];
  strengths: string[];
  improve: string[];
}

export interface Problem {
  id: string;
  title: string;
  // Sphere Engine identifiers (required for run/submit API calls)
  sphereEngineProblemId: number;
  languageId: number;
  difficulty: Difficulty;
  marks: number;
  topic: string;
  statement: string;
  tests: TestCase[];
  // Optional — not returned by the real API; present in mock/dev data only
  acceptance?: string;
  constraints?: string[];
  examples?: Example[];
  starter?: Partial<Record<Language, string>>;
  hiddenCount?: number;
  hint?: string;
  graded?: GradedData;
}

export interface TestCaseOutcome {
  in: string;
  exp: string;
  pass: boolean;
  num?: number; // Sphere Engine testcase number — used to map run results to the correct sample test row
}

export interface CustomResult {
  input: string;
  output: string | null;
  simulated: boolean;
  needsCode: boolean;
}

export interface ProblemResult {
  submitted: boolean;
  passed: number;
  total: number;
  runtimeMs?: number;
  memMb?: number;
  mode: 'run' | 'submit' | 'custom';
  ran?: TestCaseOutcome[];
  custom?: CustomResult;
  /** The REAL judge0 verdict — "Accepted" · "Wrong Answer" · "Compilation Error" ·
   *  "Runtime Error" · "Time Limit Exceeded" … Without this the UI could only derive a
   *  generic passed/total label and every failure looked the same. */
  verdict?: string;
  /** Compiler/runtime output for a failed run (judge0 `result.system_error`). This is the
   *  only place a student can see WHY their code didn't compile. */
  errorMessage?: string;
}

export interface SubmissionRecord {
  id: string;
  /** What the server recorded this as. `submit_code` is a real Submit; `run_test_cases` /
   *  `run_code` are the student trying things out. Only present on rows restored from
   *  getSubmissionHistory — an in-session record has no server label yet. */
  kind?: 'submit' | 'run';
  /** Percentage the server graded this submission at (0-100), when it reported one. */
  scorePercent?: number;
  /** Display-only. Optional because a record restored from getSubmissionHistory carries the
   *  server's own compiler name, which may not map to one of our five labels — the history row
   *  then omits it rather than showing a wrong language. */
  lang?: Language;
  passed: number;
  total: number;
  /** Real judge0 verdict for this attempt (see ProblemResult.verdict). */
  verdict?: string;
  /** Judge0 doesn't report runtime/memory — undefined means "not measured" (shown as a
   *  shorter meta line), NOT zero. */
  runtimeMs?: number;
  memMb?: number;
  code: string;
}

export interface ProctoringConfig {
  mode: string; // e.g. 'standard' | 'open_book'
  disableCopyPaste: boolean;
  disableTabSwitch: boolean;
  forceFullscreen: boolean;
  lockTab: boolean;
  tabSwitchThreshold: number;
  webcamSnapshots: boolean;
}

export interface CodingTestItem {
  id: string;
  title: string;
  course: string;
  code: string;
  durationMin: number;
  totalMarks: number;
  totalProblems: number;
  languages: Language[];
  collegeSubjectMappingId?: number;
}

export interface CodingTest extends CodingTestItem {
  instructions: string[];
  /** EMPTY until the student taps Start — fetching problems opens the test server-side and
   *  counts an attempt, so it's deliberately not loaded on the Instructions screen. */
  problems: Problem[];
  attemptsUsed?: number;
  maxAttempts?: number;
  /** Attempts left INCLUDING the one about to be started: `1` ⇒ this is the last attempt. */
  attemptsRemaining?: number;
  /** Faculty reopened this assessment after the student had used every attempt — which is why
   *  `attemptsUsed` can exceed `maxAttempts`. The attempts card shows "Reopened" instead of a
   *  nonsensical 5/4. */
  reopened?: boolean;
  /** getTestDetails' `start_time` / `doe`, as sent — the Instructions screen keeps Start
   *  disabled outside this window (see parseServerTime). */
  startTime?: string;
  endTime?: string;
  /** server_time − device clock at fetch time (ms), so the window check uses the server's clock
   *  rather than a phone that may be set wrong. */
  serverOffsetMs?: number;
  alreadyStarted?: boolean; // true when getTestDetails returns "Student has already started this test!"
  remainingTimeSecs?: number; // from getTestDetails `remaining_time_seconds` — actual time left when resuming
  proctoringConfig?: ProctoringConfig;
  /** getTestDetails' `proctoring_enabled` — false ⇒ this test is not proctored and no
   *  recordProctorAction call is made for it. Defaults to true when the field is absent. */
  proctoringEnabled: boolean;
  /** getTestDetails' `proctoring_events` catalog, mapped event_code → id. The REQUIRED
   *  `proctor_event_id` of every recordProctorAction call is resolved from here at runtime —
   *  ids are seeded per environment, so they are never hardcoded. `{}` when the test sends no
   *  catalog, which simply means nothing is reportable. */
  proctorEventIds: Record<string, number>;
}

export type CodingAssessmentStackParamList = {
  CodingAssessmentList: undefined;
  /** `attempted` mirrors Activity Wall's own `attempted`/`button_phase` flag — handed
   *  over directly because getTestDetails' own `already_started` field has shown up
   *  out of sync with it (see CodingAssessmentInstructionsScreen). */
  CodingAssessmentInstructions: { id: string; attempted?: boolean };
  CodingAssessmentTest: { id: string };
  /** Acknowledgement shown right after submitting the whole test.
   *  `endedByFaculty` is set only when a faculty realtime event ended/removed us → banner. */
  CodingAssessmentSubmitted: {
    id: string;
    submittedCount: number;
    totalCount: number;
    endedByFaculty?: FacultyEndedVariant;
  };
  CodingAssessmentResult: { id: string };
  CodingAssessmentResultProblem: {
    id: string; // test id
    /** Real problem id — everything this screen shows comes from
     *  getCodingAssessmentProblemDetail(test_id, problem_id), so it needs no test detail. */
    problemId: number;
    sortedIndex: number; // position in sorted display order — numbering + prev/next
    problemIds: number[]; // every problem id in display order — drives prev/next
  };
};
