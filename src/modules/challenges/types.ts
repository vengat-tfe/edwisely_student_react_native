// Challenges data model (fake — no API yet). Mirrors the prototype.
import type { Tone } from './theme';

export interface DailyStats {
  aptStreak: number;
  codeStreak: number;
  solvedTotal: number;
  xpFromDaily: number;
  accuracy: number;
  rank: number;
  rankTotal: number;
  bestStreak: number;
}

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

export type ChallengeKind = 'aptitude' | 'coding';

export interface PastQuestion {
  id: string;
  date: string;
  kind: ChallengeKind;
  topic: string;
  q: string;
  options?: string[];
  yourAns: number | null;
  correct: number | null;
  xp: number;
  solved?: boolean;
  solution: string;
}

export interface AptitudeData {
  xp: number;
  topic: string;
  difficulty: string;
  q: string;
  options: string[];
  answer: number;
  fig?: string;
  explanation: string;
}

export interface AptitudeStats {
  streak: number;
  accuracy: number;
  solvedTotal: number;
  avgTime: string;
  rankToday: number;
  rankTotal: number;
  week: boolean[];
}

export interface CodingExample {
  in: string;
  out: string;
  note: string;
}
export interface CodingTest {
  in: string;
  exp: string;
}
export interface CodingData {
  xp: number;
  topic: string;
  difficulty: string;
  daysLeft: number;
  solvedThisWeek: number;
  q: string;
  examples: CodingExample[];
  starter: string;
  tests: CodingTest[];
  hint: string;
}

export interface RunResult extends CodingTest {
  pass: boolean;
}
export interface RunRecord {
  id: string;
  kind: 'run' | 'submit';
  at: string;
  passed: number;
  total: number;
  lang: string;
  ms: number;
  code: string;
  results?: RunResult[];
  verdict?: string;
  mem?: string;
}

export const TONE_FOR: (k: ChallengeKind) => Tone = (k) =>
  k === 'coding'
    ? { solid: '#9A6AA8', soft: '#F1E8F4', ink: '#6B3E78' }
    : { solid: '#7E4A8E', soft: '#EFE6F2', ink: '#5A3066' };

export type ChallengesStackParamList = {
  ChallengesHub: undefined;
  AptitudeSolve: undefined;
  CodingSolve: undefined;
};

// ───────────────────────────────────────────────────────────────────────────
// API layer. These DTOs mirror the ACTUAL saved Postman response bodies (the
// prose "Success Response" blocks in the collection are outdated — ignore them).
// The backend wraps everything as { status, message, data } and always HTTP 200;
// the shared axios client throws on in-body error status, so services read data.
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

export interface HomeStatsDTO {
  apt_streak: number;
  total_solved: number;
  accuracy: number;
  xp_from_daily: number;
  class_rank: number;
  class_rank_display: string; // unused per UI
  best_streak: number;
}

export interface HeatDayDTO {
  date: string;
  day_label: string;
  qod_count: number;
  coding_count: number;
  total_activity: number; // 0/1/2(+) — drives the 3 heat colours (is_active is only binary)
  is_active: number;
}

export interface HomeHeatmapDTO {
  days: HeatDayDTO[];
  total_days: number;
  active_days: number;
  best_run: number;
}

export interface TopicAccDTO {
  topic: string;
  type: string;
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
  streak: number;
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

export interface CodingChallengeDTO {
  id: number;
  category_id: number;
  category_name: string;
  question_id: number;
  title: string;
  description: string;
  difficulty: number;
  difficulty_level_text: string;
  points: number;
  is_attempted: number;
  current_streak: number;
  xp: number;
  level: number;
  topic: string;
}

export interface HomeDataDTO {
  qod: QodDTO | null; // null once the daily QOD is answered (no question left)
  coding_challenge: CodingChallengeDTO | null;
  stats: HomeStatsDTO;
  heatmap: HomeHeatmapDTO;
  accuracy_by_topic: TopicAccDTO[];
  leaderboard: HomeLeaderboardDTO;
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
  options: QodOptionDTO[];
  selected_answer: number | null; // 1-based option number here (NOT a key)
  correct_answer: number | null; // 1-based option number
  is_correct: number; // 0/1
  solution: string; // usually an external .html URL
  hint?: string;
  hint_image?: string;
  date: string;
  type: ChallengeKind;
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
  streak: number; // qod.streak — the QOD-specific daily streak (increments on answering)
  bestStreak: number; // ⚠️ placeholder — no QOD-specific best-streak field in the API
  isAnswered: boolean;
}

export interface HubStatsVM {
  aptStreak: number;
  solvedTotal: number;
  accuracy: number;
  xpFromDaily: number;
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

export interface HomeVM {
  qod: QodCardVM | null; // null ⇒ hide the QOD card (no question today)
  coding: { topic: string; xp: number; streak: number } | null; // null ⇒ hide coding card
  stats: HubStatsVM;
  heatmap: number[]; // 28 values, each 0/1/2
  heatDayLabels: string[]; // 7 one-letter weekday labels for the rows (window-aligned)
  heatActiveDays: number;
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
  rankToday: number;
  rankTotal: number;
  week: { label: string; active: boolean }[]; // last 7 rhythm days (day_label + is_active)
}

export interface PastQuestionVM {
  id: string;
  date: string;
  kind: ChallengeKind;
  topic: string;
  question: MathContent;
  options: MathContent[] | null;
  yourAns: number | null; // 0-based
  correct: number | null; // 0-based
  isCorrect: boolean;
  solved?: boolean;
  solutionUrl: string | null; // when the solution is an http(s) URL
  solutionText: string | null; // when the solution is plain text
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
