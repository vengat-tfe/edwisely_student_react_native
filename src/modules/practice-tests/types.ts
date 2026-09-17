// Domain types for the practice-tests module (Adaptive Practice Test), mapped 1:1
// from ADAPTIVE_PRACTICE_TEST_HANDOFF_V2.md, + the module's navigation param list.

// ── enums / constants (handoff §6) ──────────────────────────────────────────
export type FieldType = 1 | 2 | 3; // 1 single (radio) · 2 multi (checkbox) · 3 numeric (text)
export type AnswerStatus = 1 | 0 | -1; // correct · wrong · skipped
export type SubmissionType = 1 | 2 | 3 | 4; // timeout · interrupted · manual · malpractice
export type DifficultyLabel = 'Easy' | 'Medium' | 'Hard';
export const DIFF_BY_LEVEL: Record<1 | 2 | 3, DifficultyLabel> = {
  1: 'Easy',
  2: 'Medium',
  3: 'Hard',
};

/** Backend serves min(15, available) questions per session. The test has no time
 *  limit — it ends only at the last question, a manual End, or a malpractice auto-submit. */
export const MAX_QUESTIONS = 15;
/** App-switch (tabHidden) count that fires the pre-auto-submit warningIssued. */
export const TAB_SWITCH_WARN_AT = 4;
/** App-switch count that triggers autoSubmitTriggered → endTest(4). */
export const TAB_SWITCH_LIMIT = 5;

/** Mobile subset of the handoff §7 proctoring event codes. */
export type ProctorEventCode =
  | 'monitoringStarted'
  | 'tabHidden'
  | 'tabVisible'
  | 'networkDisconnected'
  | 'networkReconnected'
  | 'warningIssued'
  | 'autoSubmitTriggered';

// ── shared envelope ──────────────────────────────────────────────────────────
export interface ApiEnvelope<T> {
  status: number;
  message: string;
  data: T;
}

// ── setup (getCourses / getUnitsBasedOnCsmIds) ───────────────────────────────
export interface PracticeSubject {
  csm: number;
  name: string;
  semesterId: number | null;
}

export interface TopicObj {
  topic_id: number;
  topic_code: string;
  topic_name: string;
  topic_type: string;
}

export interface SyllabusGroup {
  /** The syllabus entry's display name. In the product's vocabulary the pickable "topics"
   *  ARE these syllabus entries (matches the web app + the course module's unit lists); the
   *  nested `topics[]` are the finer-grained items sent to the API. */
  syllabus_name: string;
  topics?: TopicObj[];
}

/** One selectable row in the picker: a syllabus (shown by name), carrying the underlying
 *  leaf topics that are actually sent to /adaptive/startTest. */
export interface SyllabusItem {
  /** Stable key within a subject: `${unit_id}:${groupIndex}`. */
  key: string;
  name: string;
  topics: TopicObj[];
}

export interface SyllabusUnit {
  unit_id: number;
  unit_name: string;
  syllabus_groups?: SyllabusGroup[];
}

/** One entry per csm; entries WITHOUT `units` have no mapped questions (disable in picker). */
export interface CsmUnits {
  csm_id: number;
  units?: SyllabusUnit[];
}

// ── counts & feed (getTestCount / getQuizzes) ────────────────────────────────
export interface TestCountRow {
  college_subject_mapping_id: number;
  semester_id: number;
  total: number;
  completed: number;
  in_progress: number;
}

export interface TestCountData {
  total_count: number;
  subject_wise: TestCountRow[];
}

export interface QuizRow {
  practice_id: number;
  /** Server-built label = the quiz's topic combination (e.g. "Mutex locks + 2 more"). */
  name: string;
  semester_id: number;
  college_subject_mapping_id: number;
  topics: TopicObj[];
  total_questions: number;
  is_completed: 0 | 1;
  answered_count: number;
  need_to_answer: number;
  started_at: string;
  // completed rows only:
  performance?: number;
  correct_questions?: number;
  wrong_questions?: number;
  unattempted_questions?: number;
  time_spent?: number;
  end_time?: string;
}

export interface QuizzesData {
  total_count: number;
  page: number;
  limit: number;
  quizzes: QuizRow[];
}

// ── test session (startTest / getNextQuestion / logResponse / endTest) ───────
export interface StartTestData {
  practice_id: number;
  total_questions: number;
  started_at: string;
}

export interface QuestionOption {
  option_id: number;
  option_text: string;
  option_img: string;
  /** Only present on answered/review payloads. */
  is_answer?: 0 | 1;
}

export interface Question {
  question_id: number;
  question_text: string;
  question_img: string;
  math_type: number;
  field_type: FieldType;
  difficulty_level: 1 | 2 | 3;
  blooms_level: number;
  blooms_name: string;
  topic_id: number;
  solution: string | null;
  solution_image: string | null;
  options: QuestionOption[];
}

/** number in answered_questions · array in review · string(s) for field_type 3. */
export type SelectedOptionId = number | string | Array<number | string> | null;

export interface AnsweredQuestion extends Question {
  question_number: number;
  difficulty_label: DifficultyLabel;
  time_spent: number;
  answer_status: AnswerStatus;
  selected_option_id: SelectedOptionId;
  correct_option_id: number[] | string[];
}

/** Normalizes the polymorphic selected_option_id into a flat id/text list. */
export const selectedIdsOf = (sel: SelectedOptionId): Array<number | string> =>
  sel == null ? [] : Array.isArray(sel) ? sel : [sel];

export interface ViolationCounts {
  LOW: number;
  MEDIUM: number;
  HIGH: number;
  CRITICAL: number;
  fullscreen_exit_count?: number;
  tab_switch_count?: number;
}

export interface QuestionProgress {
  answered_count: number;
  correct_count: number;
  wrong_count: number;
  skipped_count: number;
  answered_questions: AnsweredQuestion[];
}

export interface NextQuestionData {
  test_complete: boolean;
  practice_id?: number;
  question_number?: number;
  total_questions: number;
  elapsed_seconds?: number;
  progress?: QuestionProgress;
  question: Question | null;
  violation_counts?: ViolationCounts;
  answered_count?: number;
}

export interface LogResponseData {
  question_id: number;
  is_correct: boolean;
  answer_status: AnswerStatus;
  correct_option_id: number[] | string[];
  old_theta: number | null;
  new_theta: number | null;
}

export interface EndTestData {
  practice_id: number;
  performance: number;
  total_questions: number;
  correct_questions: number;
  wrong_questions: number;
  unattempted_questions: number;
  time_spent: number;
  end_time: string;
}

// ── analysis (getQuizAnalysis — the 5 tabs) ──────────────────────────────────
export interface AnalysisHeader {
  performance: number;
  correct_questions: number;
  total_questions: number;
  time_spent: number;
  topic_count: number;
  peak_level: DifficultyLabel;
  college_subject_mapping_id: number;
  semester_id: number;
  end_time: string;
}

export interface TrendPoint {
  question_number: number;
  cumulative_accuracy: number;
  answer_status: AnswerStatus;
}

export interface DifficultySlice {
  level: DifficultyLabel;
  correct: number;
  total: number;
  accuracy: number;
}

export interface ProctorEventRow {
  event_code: string;
  severity: string;
  metadata: Record<string, unknown> | null;
  timestamp: string;
}

export interface ProctoringSummary {
  is_clean: boolean;
  counts: Record<string, number>;
  events: ProctorEventRow[];
}

export interface AnalysisOverview {
  correct: number;
  total: number;
  accuracy: number;
  avg_time_per_question: number;
  peak_level: DifficultyLabel;
  performance_trend: TrendPoint[];
  by_difficulty: DifficultySlice[];
  path: ('E' | 'M' | 'H')[];
  proctoring: ProctoringSummary;
}

export interface TopicSlice {
  topic_id: number;
  topic_name: string;
  correct: number;
  total: number;
  accuracy: number;
}

export interface AnalysisTopics {
  data: TopicSlice[];
  weakest_topic: string | null;
  weakest_topics: { topic_id: number; topic_name: string }[];
}

/** NOTE: `total` is the BANK total at that level (not just served) — copy says "of Y available". */
export interface BloomSlice {
  blooms_level: number;
  blooms_name: string;
  correct: number;
  total: number;
  accuracy: number;
}

export interface AnalysisTime {
  total: number;
  avg_per_question: number;
  fastest: number;
  slowest: number;
  per_question: { question_number: number; time_spent: number; answer_status: AnswerStatus }[];
}

export interface ReviewQuestion extends AnsweredQuestion {
  topic_name: string;
}

export interface QuizAnalysis {
  header: AnalysisHeader;
  overview: AnalysisOverview;
  topics: AnalysisTopics;
  blooms: BloomSlice[];
  time: AnalysisTime;
  review: ReviewQuestion[];
}

// ── weak topics (CatchUp API) ────────────────────────────────────────────────
export interface WeakTopic {
  code: string;
  name: string;
}

// ── navigation ───────────────────────────────────────────────────────────────
export type PracticeTestsStackParamList = {
  /** `csm` (optional) pre-selects that subject's chip (+ its semester) — from a home
   *  Insight "Start practice" deep-link (web's /practice/quizzes?csm=…). */
  PracticeHome: { csm?: number } | undefined;
  SubjectPicker: undefined;
  /** `preselectCodes` (optional) pre-checks the syllabus items whose name or leaf
   *  topic code matches — from an ImproveLog Insight "Start practice" deep-link
   *  (`action.primary.dest === 'practice'`); absent ⇒ opens with the subject only. */
  TopicPicker: { csm: number; subjectName: string; preselectCodes?: string[] };
  /** startTest always runs BEFORE the push, so practiceId is always present
   *  (new test, feed Resume and feed Retake all converge on the same boot path). */
  TestRunner: {
    practiceId: number;
    csm: number;
    subjectName: string;
    scopeLabel: string;
    topics: TopicObj[];
    totalQuestions?: number;
  };
};
