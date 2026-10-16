// Challenges data model — DTOs (wire shapes) + view models (what screens consume).
//
// Source: CHALLENGES_MOBILE_HANDOFF.md (2026-10-13) + challenges_student.postman
// _collection.json, branch `production` (staging). ⚠️ That collection ships NO saved
// response bodies — only prose field lists — so every mapper here is written
// DEFENSIVELY (optional fields, alternate key names, null-safe) rather than trusting
// one documented shape. Where the handoff names a field but not its type, both the
// likely shapes are accepted.
import type { CodeMirrorLanguage } from '@core/components';

/** The API's challenge axis — the whole hub page rotates on this (handoff §2). */
export type ChallengeType = 'qod' | 'coding';

/** The *content* kind of a past entry / card tone. Not the same vocabulary as
 *  `ChallengeType`: the API says `qod`, past questions say `aptitude`. */
export type ChallengeKind = 'aptitude' | 'coding';

export interface TopicAcc {
  name: string;
  acc: number;
}

export interface LeaderboardRow {
  rank: number;
  name: string;
  av: string;
  xp: number;
  streak: number;
  self?: boolean;
}

export type ChallengesStackParamList = {
  ChallengesHub: undefined;
  AptitudeSolve: undefined;
  /** `codingChallengeId` is the ASSIGNMENT id (`coding_challenge.id` = `cchs_id`), not the
   *  question id. Omitted ⇒ the detail endpoint serves the student's current challenge. */
  CodingSolve: { codingChallengeId?: number } | undefined;
};

// ───────────────────────────────────────────────────────────────────────────
// API layer. The backend wraps everything as { status, message, data } and answers
// HTTP 200 with the real status as an INT in the body; the shared axios client turns
// an in-body error status into a thrown ApiError, so services just read `data`.
//
// EXCEPTION — `judge0/*` uses REAL HTTP codes (202/200/404/409/422/429/5xx) and a
// STRING body `status`. `bodyErrorStatus` only flags a NUMERIC status, so a 202 falls
// through as success and a 4xx/5xx throws from the HTTP layer instead (handoff §1).
// ───────────────────────────────────────────────────────────────────────────
export interface ChallengeEnvelope<T> {
  status: number;
  message: string;
  data: T;
}

/** One MCQ option. `value` may contain LaTeX ($…$); `image` is an optional URL. */
export interface QodOptionDTO {
  key: string; // "option1".."option4"
  value: string;
  image?: string;
}

export interface QodDTO {
  id: number;
  name: string;
  question_image?: string;
  topic: string;
  level: number; // 1 Easy · 2 Medium · 3 Hard (fallback if difficulty_level_text absent)
  difficulty_level_text?: string; // preferred label when present (e.g. "Medium")
  streak?: number; // QOD-specific daily streak (present in the home payload's qod object)
  time_on_question?: number;
  options: QodOptionDTO[];
  xp: number;
  is_answered: number; // 0/1
  // 1-based option NUMBER in responses (e.g. 2 → option2); 0/-1/null = no selection.
  selected_answer: number | string | null;
  correctly_answered: number; // 0/1
  answer: number | string | null; // correct option as a 1-based number; null until answered
  solution?: string; // text or external .html URL; empty until answered
  hint?: string;
  hint_image?: string;
}

/** `POST /challenges/submitQOD` → data: the question PLUS the scoring outcome. */
export interface QodSubmitDTO extends QodDTO {
  xp_earned?: number; // 20 on a correct answer, else 0
  day_streak?: number;
  /** Section rank as an ORDINAL STRING ("3rd"), or "-" when unranked (handoff §5.4). */
  leaderboard_rank?: string;
}

export interface HomeStatsDTO {
  /** NEW (handoff §5.1): current streak for the SELECTED tab. Use this instead of
   *  choosing between apt_streak / challenge_streak. */
  streak?: number;
  apt_streak?: number;
  apt_best_streak?: number;
  challenge_streak?: number;
  challenge_best_streak?: number;
  /** Counts ATTEMPTS, right or wrong → label it "Total attempted". */
  total_solved?: number;
  accuracy?: number;
  xp_from_daily?: number;
  /** Section leaderboard rank, all time, dense. 0 = unranked → render "—". */
  class_rank?: number;
  class_rank_display?: string;
  best_streak?: number;
}

export interface HeatDayDTO {
  date: string;
  day_label: string;
  qod_count?: number;
  coding_count?: number;
  /** Binary now (handoff §5.6): > 0 ⇒ attempted. The old 3-step intensity is gone. */
  total_activity?: number;
  is_active?: number;
  /** NEW: 1 for days after today — draw as upcoming, NEVER as missed. */
  is_future?: number;
}

export interface HomeHeatmapDTO {
  days: HeatDayDTO[];
  total_days?: number;
  /** Past days only. */
  active_days?: number;
  best_run?: number;
  /** NEW: number of non-future days, for the "active / days so far" counter. */
  days_so_far?: number;
}

export interface TopicAccDTO {
  topic: string;
  type: string; // 'aptitude' | 'coding'
  attempted: number;
  correct: number;
  accuracy: number;
}

export interface LeaderRowDTO {
  rank: number;
  student_id: number;
  name: string;
  roll_number: string;
  xp: number;
  /** Current streak for the tab's type (was "QOD active days this month" on prod). */
  streak: number;
  avg_time?: number | string;
  is_current_user: number; // 0/1
}

export interface HomeLeaderboardDTO {
  leaderboard: LeaderRowDTO[];
  your_rank: number;
  total_students: number;
  /** present once the backend adds them for an out-of-top-N self row */
  your_xp?: number;
  your_streak?: number;
}

/** Populated on the coding tab only (and still null when nothing is assigned). */
export interface CodingChallengeDTO {
  /** The ASSIGNMENT id — send as `coding_challenge_id`, equals the detail's `cchs_id`. */
  id: number;
  question_id?: number;
  category_id?: number;
  category_name?: string;
  title?: string;
  description?: string;
  topic?: string;
  difficulty?: number;
  difficulty_level_text?: string;
  level?: number;
  start_time?: string;
  end_time?: string;
  points?: number;
  is_attempted?: number;
  current_streak?: number;
  xp?: number; // 20
}

export interface HomeDataDTO {
  /** null on the coding tab, and null once the daily QOD is answered. */
  qod: QodDTO | null;
  coding_challenge: CodingChallengeDTO | null;
  stats: HomeStatsDTO;
  heatmap: HomeHeatmapDTO;
  accuracy_by_topic: TopicAccDTO[];
  leaderboard: HomeLeaderboardDTO;
  /** NEW: 0/1 — show the tabs only when 1. */
  coding_enabled?: number;
  /** NEW: the type actually SERVED after any fallback. Render from this. */
  challenge_type?: ChallengeType;
}

export interface RhythmDayDTO {
  date: string;
  day_label: string;
  is_active: number;
}

export interface QodDetailDTO {
  /** v2 renamed this key to `question_of_the_day`; older shape used `qod`. */
  question_of_the_day?: QodDTO;
  qod?: QodDTO;
  rhythm: RhythmDayDTO[];
  stats: { day_streak: number; accuracy: number; solved: number; avg_time: string };
  topics: unknown[];
  rank_today: number;
  section_total: number;
}

export interface PastQuestionDTO {
  id: number;
  name: string;
  question_image?: string;
  topic: string;
  level: number;
  level_text: string;
  date: string;
  type: ChallengeKind;
  is_correct: number; // 0/1
  // ── aptitude only ──
  options?: QodOptionDTO[];
  selected_answer?: number | null; // 1-based option number
  correct_answer?: number | null; // 1-based option number
  solution?: string; // usually an external .html URL
  hint?: string;
  hint_image?: string;
  // ── coding only (handoff §5.7) ──
  description?: string;
  submission_status?: string;
  score?: number; // % of test cases passed
  submitted_code?: string;
  language?: string;
}

export interface PastQuestionsDTO {
  questions: PastQuestionDTO[];
  total: number;
  page: number;
  per_page: number;
  has_more: boolean;
}

export interface LeaderboardDTO {
  leaderboard: LeaderRowDTO[];
  your_rank: number;
  total_students: number;
  page: number;
  per_page: number;
  has_more: boolean;
}

// ── Coding challenge detail (handoff §5.5) ─────────────────────────────────
/** Judge0 languages only: 10 Java · 11 C · 44 C++ · 116 Python 3. Send
 *  `language_id` as the submit body's `compiler_id`. */
export interface AllowedLanguageDTO {
  language_id: number;
  language_name?: string;
  boiler_plate?: string;
}

/** Key names aren't pinned down by the collection — accept both spellings. */
export interface CodingExampleDTO {
  input?: string | null;
  output?: string | null;
  explanation?: string | null;
  in?: string | null;
  out?: string | null;
  note?: string | null;
}

export interface CodingTestCaseDTO {
  no?: number;
  input?: string | null;
  expected?: string | null;
  output?: string | null;
}

export interface CodingSubmissionTestCaseDTO {
  test_case_no?: number;
  no?: number;
  /** Same value as `status_name` (added for this release). */
  status?: string;
  status_name?: string;
  status_code?: number;
  score?: number;
  passed?: boolean;
  error_message?: string | null;
}

/** The student's latest GRADED submit (runs excluded); null until they submit. */
export interface CodingSubmissionDTO {
  id?: number;
  status_code?: number;
  status_name?: string;
  status?: string;
  score?: number; // % passed
  points?: number;
  points_earned?: number;
  source?: string;
  submitted_code?: string;
  code?: string;
  language?: string;
  language_name?: string;
  compiler_id?: number;
  language_id?: number;
  time_taken?: number | null;
  memory?: number | null;
  created_at?: string;
  submitted_at?: string;
  all_tests_passed?: boolean;
  cmpinfo?: string | null;
  error?: string | null;
  test_cases?: CodingSubmissionTestCaseDTO[];
}

/** A per-language draft the backend kept from an earlier visit. */
export interface CodingSavedCodeDTO {
  compiler_id?: number;
  language_id?: number;
  code?: string;
}

export interface CodingDetailDTO {
  cchs_id: number;
  question_id?: number;
  coding_challenge_category_id?: number;
  category_name?: string;
  title?: string;
  description?: string;
  difficulty?: number;
  difficulty_level_text?: string;
  hint?: string;
  topics_breadcrumb?: string | string[];
  days_left?: number;
  xp?: number; // 20
  is_attempted?: number;
  participants?: number;
  test_cases_count?: number;
  examples?: CodingExampleDTO[] | string | null;
  constraints?: string[] | string | null;
  allowed_languages?: AllowedLanguageDTO[];
  test_cases_data?: CodingTestCaseDTO[];
  submission?: CodingSubmissionDTO | null;
  /** Drafts per language, kept server-side between visits. */
  saved_code?: CodingSavedCodeDTO[];
}

// ── Judge0 execution ───────────────────────────────────────────────────────
// ⚠️ The submit contract CHANGED after CHALLENGES_MOBILE_HANDOFF.md was written
// (confirmed 2026-10-15 against the redeployed web client, which is the reference):
//   • `compiler_id: 44` (int)  →  `language: 'cpp'` (slug string)
//   • Run was `submission_type: 1` ("run with custom input")  →  now `2`, which runs
//     against the VISIBLE test cases and returns `test_results`. Type 1 is rejected:
//     "submission_type must be 2(run) or 3(submit)".
//   • `input_data` is no longer sent for challenges at all.
// The doc still describes the old shape — trust this, it matches the live client.
/** 2 = Run against the visible test cases (ungraded, unlimited) · 3 = Submit (graded, ONCE). */
export type Judge0SubmissionType = 2 | 3;

export interface Judge0SubmitBody {
  coding_challenge_id: number;
  /** Language SLUG — 'java' | 'c' | 'cpp' | 'python'. Replaced the numeric compiler_id. */
  language: string;
  source: string;
  submission_type: Judge0SubmissionType;
  /** Seconds, 0–54000. Only counted on a type 3 submit. */
  time_spent?: number;
}

/** 202 body `data`. */
export interface Judge0TicketDTO {
  ticket_id?: string;
  executing?: boolean;
  submission_type?: number;
}

export interface Judge0TestResultDTO {
  test_case_no?: number;
  status?: string;
  status_code?: number;
  score?: number;
  passed?: boolean;
  /** Always null under Judge0 — reported per submission, not per case. */
  time_taken?: number | null;
  memory?: number | null;
  error_message?: string | null;
}

/** The terminal result — identical over Centrifugo and over getSubmissionStatus 200. */
export interface Judge0ResultDTO {
  ticket_id?: string;
  coding_challenge_id?: number;
  submission_type?: number;
  /** 15 Accepted · 11 Wrong Answer · 12 TLE · 13 MLE · 14 Runtime/System · 3 Compile. */
  status_code?: number;
  status_name?: string;
  score?: number; // % of test cases passed
  points?: number; // XP earned by this submit (0 for a Run)
  output?: string | null; // type 1 only: stdout
  input?: string | null;
  cmpinfo?: string | null; // set only when status_code === 3
  error?: string | null;
  time_taken?: number | null; // ms
  memory?: number | null; // MB
  test_results?: Judge0TestResultDTO[]; // type 3 only
  all_tests_passed?: boolean;
  current_streak?: number; // AFTER this submit
}

// ───────────────────────────────────────────────────────────────────────────
// View models — what the screens consume (mapped from the DTOs in the service).
// ───────────────────────────────────────────────────────────────────────────

/** A renderable piece that may carry LaTeX text and/or an image URL. */
export interface MathContent {
  value: string;
  image?: string;
}

export interface QodCardVM {
  id: number;
  topic: string;
  xp: number;
  /** stats.streak for the QOD tab (falls back to the qod object's own streak). */
  streak: number;
  isAnswered: boolean;
}

export interface CodingCardVM {
  /** Assignment id → `coding_challenge_id` for the detail + submit calls. */
  id: number;
  title: string;
  topic: string;
  xp: number;
  streak: number;
  isAttempted: boolean;
  /** Days until `end_time`, or null when the payload carries no end time. */
  daysLeft: number | null;
}

export interface HubStatsVM {
  /** Per-tab current streak. */
  streak: number;
  /** ATTEMPTS, not solves. */
  attempted: number;
  accuracy: number;
  xpFromDaily: number;
  /** 0 = unranked (render "—", never "#0"). */
  rank: number;
  bestStreak: number;
}

export interface LeaderRowVM {
  rank: number;
  name: string;
  av: string; // initials derived from name
  xp: number;
  streak: number;
  self: boolean;
  /** True for a synthesized self row (rank > top-10) whose xp/streak are placeholders. */
  placeholder?: boolean;
}

/** One heatmap cell: attempted or not, and whether it's a day that hasn't happened. */
export interface HeatCellVM {
  on: boolean;
  future: boolean;
}

export interface HomeVM {
  /** The type the server actually SERVED (may differ from what we asked for). */
  servedType: ChallengeType;
  /** Show the tab bar only when true. */
  codingEnabled: boolean;
  qod: QodCardVM | null; // null ⇒ hide the QOD card (no question today / coding tab)
  coding: CodingCardVM | null; // null ⇒ hide the coding card (none assigned / qod tab)
  stats: HubStatsVM;
  heat: HeatCellVM[]; // 28 cells, four whole Mon→Sun weeks
  heatDayLabels: string[]; // 7 one-letter weekday labels for the rows (window-aligned)
  heatActiveDays: number;
  heatDaysSoFar: number;
  heatBestRun: number;
  topics: TopicAcc[];
  leaderPreview: LeaderRowVM[]; // top rows from home (≤10), self flagged if present
  leaderSelfRow: LeaderRowVM | null; // synthesized self row when not in preview
  yourRank: number;
  totalStudents: number;
}

export interface QodDetailVM {
  id: number;
  topic: string;
  difficulty: string;
  xp: number;
  question: MathContent;
  options: MathContent[]; // 0-based
  isAnswered: boolean;
  selectedIndex: number | null; // 0-based
  correctIndex: number | null; // 0-based; null until the backend reveals it
  correctlyAnswered: boolean;
  solution: string | null; // text or .html URL, once revealed
  stats: { streak: number; accuracy: number; solved: number; avgTime: string };
  rankToday: number; // 0 = unranked
  rankTotal: number;
  week: { label: string; active: boolean }[]; // last 7 rhythm days (day_label + is_active)
}

/** What `submitQOD` tells us — enough to drive the reveal WITHOUT a second fetch. */
export interface QodSubmitVM {
  correctlyAnswered: boolean;
  selectedIndex: number | null; // 0-based
  correctIndex: number | null; // 0-based
  solution: string | null;
  xpEarned: number;
  dayStreak: number;
  /** Already an ordinal ("3rd"), or "-" when unranked. */
  rankLabel: string;
}

export interface PastQuestionVM {
  id: string;
  date: string;
  kind: ChallengeKind;
  topic: string;
  question: MathContent;
  // ── aptitude ──
  options: MathContent[] | null;
  yourAns: number | null; // 0-based
  correct: number | null; // 0-based
  isCorrect: boolean;
  solutionUrl: string | null; // when the solution is an http(s) URL
  solutionText: string | null; // when the solution is plain text
  // ── coding ──
  /** % of test cases passed, when the entry is a coding submission. */
  score: number | null;
  submissionStatus: string | null;
  submittedCode: string | null;
  language: string | null;
}

export interface PastPageVM {
  items: PastQuestionVM[];
  page: number;
  hasMore: boolean;
  total: number;
}

export interface LeaderPageVM {
  items: LeaderRowVM[];
  page: number;
  hasMore: boolean;
  yourRank: number;
  total: number;
}

export interface CodingLangVM {
  /** `language_id` from the detail payload — identifies the language locally. */
  id: number;
  /** CANONICAL label ("C++", "Python"), derived from the id rather than the payload's
   *  `language_name`. Web labels its chips the same way, so a mislabelled
   *  `language_name` can't make the two platforms disagree. */
  name: string;
  /** What the submit body's `language` field takes ('cpp', 'python', …). */
  slug: string;
  boilerplate: string;
  /** Which CodeMirror grammar to highlight with. */
  cm: CodeMirrorLanguage;
}

export interface CodingTestResultVM {
  no: number;
  status: string;
  passed: boolean;
  error: string | null;
}

export interface CodingSubmissionVM {
  /** Which language this was submitted in, so re-opening selects it rather than
   *  defaulting to the first chip. Null when the payload names neither. */
  compilerId: number | null;
  verdict: string;
  statusCode: number;
  score: number; // % passed
  points: number; // XP earned
  passed: number;
  total: number;
  allPassed: boolean;
  code: string;
  language: string;
  ms: number | null;
  memory: number | null;
  at: string;
  tests: CodingTestResultVM[];
}

export interface CodingDetailVM {
  /** `cchs_id` — the assignment id used by submit. */
  id: number;
  questionId: number;
  title: string;
  topic: string;
  /** Faculty-authored; may contain HTML. */
  description: string;
  difficulty: string;
  hint: string | null;
  daysLeft: number | null;
  xp: number; // 20
  isAttempted: boolean;
  participants: number;
  testCasesCount: number;
  examples: { in: string; out: string; note: string }[];
  constraints: string[];
  languages: CodingLangVM[];
  tests: { no: number; in: string; exp: string }[];
  submission: CodingSubmissionVM | null;
  /** `language_id` → previously saved source, for languages this challenge offers.
   *  Empty when the payload carries none; the editor then falls back to boilerplate. */
  drafts: Record<number, string>;
}

/** A terminal Judge0 result, mapped. Covers both a Run (type 1) and a Submit (type 3). */
export interface Judge0ResultVM {
  ticketId: string;
  submissionType: Judge0SubmissionType;
  statusCode: number;
  verdict: string;
  score: number;
  points: number;
  output: string | null;
  cmpinfo: string | null;
  error: string | null;
  ms: number | null;
  memory: number | null;
  tests: CodingTestResultVM[];
  passed: number;
  total: number;
  allPassed: boolean;
  streak: number;
}
