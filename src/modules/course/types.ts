// Course module data model — API shapes (verified live against the test env) +
// navigation params. The prototype's fake data model was removed when the module
// went end-to-end on real endpoints.
import type { ComponentType } from 'react';

import type { IconProps } from './Icons';

export type IconCmp = ComponentType<IconProps>;

export type CourseStackParamList = {
  CoursesList: undefined;
  // Ids come from getCourses. csmId+sectionId are the API triple; the display fields
  // are passed through so the hero paints instantly (and survive a cold deep link as
  // optionals). ⚠️ `code` is subject_code and CAN be null — never show csmId instead.
  CourseDetail: {
    csmId: number;
    sectionId: number;
    accountId?: number;
    /** EVERY faculty account assigned to the subject. A subject taught by several faculty
     *  keeps each one's materials under their own account, so sending only one id hides the
     *  others' uploads. Preferred over `accountId`, which stays for callers that only ever
     *  resolve a single account. */
    accountIds?: number[];
    name: string;
    code?: string | null;
    faculty?: string;
    completionPct?: number;
    performance?: number;
    participation?: number;
    toneIndex?: number;
    semesterId?: number;
    sectionName?: string;
    unitsCount?: number;
    topicsCount?: number;
    /** Deep-link (from an ImproveLog `dest: 'course_study'`): land on this tab instead of
     *  Overview, and — with `focusTopicCode` — open the Study unit holding that topic. */
    initialTab?: 'overview' | 'study' | 'tasks' | 'practice' | 'grades';
    focusTopicCode?: string;
  };
  // Self-learning mode for one course — opened from the course page's Overview / Study
  // entry cards. Same id triple as CourseDetail (its queries are already cached).
  SelfLearn: {
    csmId: number;
    sectionId: number;
    accountIds: number[];
    name: string;
    code?: string | null;
    toneIndex?: number;
  };
};

// ───── getCourses (dashboard lambda) ─────
// Raw item from GET /getCourses. Only the consumed fields are typed.
export interface ApiCourseListItem {
  college_subject_mapping_id: number;
  section_id: number;
  section_name?: string;
  semester_id?: number;
  elective?: 0 | 1;
  subject_id?: number;
  subject_name?: string;
  subject_code?: string | null;
  units_count?: number;
  topics_count?: number;
  college_account_details?: { college_account_id?: number; faculty_name?: string }[];
  stats?: {
    course_completion_percentage?: number;
    participation?: number;
    performance?: number;
  };
}

/** UI-friendly course-list item (mapped once in courseApi.getCourses). */
export interface CourseListItem {
  csmId: number;
  sectionId: number;
  sectionName: string | null;
  semesterId: number | null;
  elective: boolean;
  name: string;
  code: string | null;
  unitsCount: number;
  topicsCount: number;
  /** All faculty accounts on the subject, in API order (empty when none is assigned). */
  accountIds: number[];
  /** Every assigned faculty name, comma-joined — matches the web header. */
  faculty: string | null;
  completionPct: number;
  participation: number;
  performance: number;
}

// ───────────────────────── Course Page API (real backend) ─────────────────────────
// Student course-page Lambda. Envelope: { status, message, data }. The @core/api
// client throws an ApiError on an in-body error status, so services return `.data`.
// Spec: FRONTEND_HANDOFF.md (getCourseOverview).

export interface ApiEnvelope<T> {
  status: number;
  message: string;
  data: T;
}

export interface CoTopic {
  topic_id: number;
  topic_name: string;
  topic_code: string;
  topic_type: string; // GGrandTopic | GTopic | GSubTopic
}
export interface CoSyllabusName {
  syllabus_name: string;
  completion: number | null;
  topics: CoTopic[];
}
export interface CoUnit {
  unit_id: number;
  unit_name: string;
  course_completion: number | null;
  syllabus_names: CoSyllabusName[];
}
export interface CoWhereLeft {
  unit_id: number | null;
  unit_name?: string;
  syllabus_name?: string;
  deck_id: number | null;
  card_id: number | null;
  card_number?: number;
  total_cards?: number;
  last_opened_at: string | null;
}
export interface CoFaculty {
  // ⚠️ live backend returns this as a STRING (e.g. "6310") — Number() it before use.
  faculty_id?: number | string;
  faculty_name?: string;
  email?: string;
  role_name?: string;
  department_name?: string;
  department_full_name?: string;
  department_id?: number;
}
export interface CoOutcomeTopic extends CoTopic {
  relevance_score: number | null;
  reason: string | null;
}
export interface CoOutcome {
  id: number;
  title: string;
  unit_id: number;
  unit_name: string;
  topics: CoOutcomeTopic[];
}
export interface CoStats {
  avg_mastery: number;
  topics_mastered: number;
  total_topics: number;
  rank: number;
  time_spent_in_sec: number;
  time_spent: string;
}
/** A topic ref as the catch-up/remediation APIs expect it. */
export interface CoTopicRef {
  code: string;
  name: string;
  type: string; // GGrandTopic | GTopic | GSubTopic
}

/** strongest_topics / weakest_topics entry. */
export interface CoTopicMastery extends CoTopicRef {
  mastery: number;
  state?: string; // 'weak' | 'strong' | …
  unit_id?: number;
}

/** where_you_are_slipping entry (focus area with a remediation action). */
export interface CoSlipping {
  topic: CoTopicRef;
  /** Signal line, e.g. "Weak - 0%" or "78% → 64% → 48% over last 3 checks". */
  headline?: string;
  /** 'deep_weak' | 'weak' | 'declining' | 'higher_order' | 'stale' | 'cohort_gap' … */
  reason?: string;
  severity?: number;
  level?: string;
  unit?: string | null;
  evidence?: { mastery?: number };
  action?: {
    dest?: string; // 'remediation'
    label?: string;
    /** 'resume' when the topic already has an in-progress catch-up track. */
    mode?: string;
    /** existing track id to resume (getTrack?track_id=…) — present when mode==='resume'. */
    remediation_id?: number;
    params?: { csm?: number; topics?: CoTopicRef[] };
  };
}

/** spotlight entry — same insight-card shape the dashboard uses. */
export interface CoSpotlight {
  id: number;
  title: string;
  sub?: string;
  category?: string; // e.g. 'get_moving'
  type?: string; // 'attention' | 'urgent' | …
  impact_score?: number;
  is_urgent?: boolean;
  is_fresh?: boolean;
  csm?: number;
  evidence?: { label?: string; value?: string }[];
  action?: {
    primary?: {
      dest?: string; // 'improve' → catch-up
      label?: string;
      /** 'resume' when the improve/remediation topic already has an in-progress track. */
      mode?: string;
      /** existing track id to resume (getTrack?track_id=…) — present when mode==='resume'. */
      remediation_id?: number;
      payload?: { csm?: number; scope_label?: string; topics?: CoTopicRef[] };
    } | null;
    alternates?: unknown[];
  } | null;
  planned?: boolean;
  target_date?: string | null;
}

/** due_soon entry — shape unconfirmed across backends (empty in test data); keep loose. */
export interface CoDueSoon {
  title?: string;
  name?: string;
  end?: string;
  end_time?: string;
  due?: string;
  [k: string]: unknown;
}

/** upcoming_classes / classes_schedule entry — loose (empty in test data). */
export interface CoClassSlot {
  day?: string;
  date?: string;
  time?: string;
  start_time?: string;
  end_time?: string;
  room?: string;
  location?: string;
  mode?: string;
  class_type?: string;
  topic?: string;
  [k: string]: unknown;
}

export interface CourseOverview {
  syllabus: { syllabus: CoUnit[] };
  where_u_left: CoWhereLeft;
  faculty_details: CoFaculty; // {} when no college_account_id
  course_outcomes: CoOutcome[];
  stats: CoStats;
  due_soon: CoDueSoon[];
  upcoming_classes: CoClassSlot[];
  classes_schedule: CoClassSlot[];
  where_you_are_slipping: CoSlipping[];
  strongest_topics: CoTopicMastery[];
  weakest_topics: CoTopicMastery[];
  spotlight: CoSpotlight[];
}

/** The (subject_mapping, section, accounts) triple every Course-page endpoint needs. */
export interface SubjectRef {
  csmId: number;
  sectionId: number;
  /** All faculty accounts on the subject; sent comma-joined as `college_account_id`. */
  accountIds: number[];
}

/** Overview syllabus mapped for the drawer + syllabus/unit cards. "Topics" in the
 *  UI are the syllabus_names entries (matches the web app's unit topic lists). */
export interface SylUnitVM {
  unitId: number;
  name: string;
  pct: number;
  current: boolean;
  topics: { name: string; done: boolean; current: boolean }[];
}

// ───── getStudyContent ─────
// ⚠️ Shape change (verified live): units are FLAT {unit_id, unit_name} — the
// topics/cards tree moved to getUnitStudyContent (fetched lazily per unit).
export interface StudyUnit {
  unit_id: number;
  unit_name: string;
}
export interface CoMaterialTag {
  topic_code: string;
  topic_name: string;
  topic_id: number;
  topic_type: string;
  syllabus_name: string;
}
export interface CoMaterial {
  id: number;
  name: string;
  /** null for a `ppt_deck` row — a deck is not a file (never download / preview it). */
  file_url: string | null;
  file_type: string;
  unit_id: number | null;
  type: 'unit_level' | 'subject_level' | 'ppt_deck';
  readtime?: number;
  topics_tagged?: CoMaterialTag[];
  subject_content_category_id?: number;
  faculty_name?: string;
  subject_name?: string;
  csm_id?: number;
  faculty_id?: number;
  // ── `ppt_deck` rows only (getStudyContentV2) ──
  /** pass to getPPTDeck */
  deck_id?: number;
  slide_count?: number;
  theme_id?: string;
  /** "full" = slides only · "notes" = slides + speaker notes */
  scope?: 'full' | 'notes';
  description?: string | null;
  shared_at?: string;
}
/** A course-level simulation (getStudyContentV2) — an interactive HTML page. */
export interface CoSimulation {
  id: number;
  simulation_id: number;
  name: string;
  /** presigned S3 link, valid ~24 h (X-Amz-Expires=86400) — refetch, never persist it */
  url: string;
  unit_id: number | null;
  unit_name: string | null;
  syllabus_name?: string | null;
  topic_id?: number;
  topic_type?: string;
  topic_name?: string | null;
  order?: number;
  /** production sends 1 / 0; the handoff doc shows "active" — accept both */
  active_status?: number | string | boolean | null;
  type: 'simulation';
}
export interface StudyContent {
  units: StudyUnit[];
  materials: CoMaterial[];
  /** getStudyContentV2 only — absent on an older cached V1 payload */
  simulations?: CoSimulation[];
}

// ───── getPPTDeck (one shared PPT Engine deck) ─────
export interface DeckPalette {
  bg: string;
  surface: string;
  ink: string;
  subInk: string;
  accent: string;
  muted: string;
}
export type DeckFontRole = 'serif' | 'sans' | 'mono';
export interface DeckThemeApi {
  id: string;
  name?: string;
  category?: string;
  palette: DeckPalette;
  title_family?: DeckFontRole;
  body_family?: DeckFontRole;
  eyebrow_case?: 'upper' | 'small';
  num_style?: 'pad2' | 'plain' | 'slash' | 'roman';
}
export type DeckBlock =
  | { type: 'heading'; value: string }
  | { type: 'text'; value: string }
  | { type: 'bullets'; items: string[] }
  | { type: 'steps'; steps: { step?: string; description?: string }[] }
  | { type: 'code'; language?: string; value: string }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'formula'; value: string }
  | {
      type: 'comparison';
      left: { label: string; points: string[] };
      right: { label: string; points: string[] };
    }
  | { type: 'callout'; variant?: string; value: string }
  | { type: 'quote'; value: string; attribution?: string }
  | { type: string; [k: string]: unknown };
export interface DeckSlide {
  id: number;
  position: number;
  type: string;
  title: string;
  subtitle?: string | null;
  layout?: 'text-only' | 'image-left' | 'image-right' | 'image-full' | string;
  content: DeckBlock[];
  image_url?: string | null;
  notes?: string;
}
export interface PPTDeck {
  id: number;
  title: string;
  description?: string | null;
  subject_name?: string;
  subject_code?: string;
  faculty_name?: string;
  theme_id?: string;
  /** null when the theme row is missing — use the default palette */
  theme: DeckThemeApi | null;
  scope: 'full' | 'notes';
  has_notes: boolean;
  slide_count: number;
  shared_at?: string;
  slides: DeckSlide[];
}

// ───── getUnitStudyContent (per-unit topics → decks → HTML cards) ─────
export interface UnitProgress {
  viewed_count: number;
  total_count: number;
  progress_percentage: number;
  last_opened_deck_id?: number | null;
  last_opened_card_id?: number | null;
}
export interface UnitCard {
  id: number; // topic_concept_summary_id (trackCardProgress + audio tcs_id)
  deck_id: number;
  card_code: string;
  card_name: string;
  title: string;
  /** S3 url of the standalone card page (fallback when `html` is empty / simulation). */
  card_url: string;
  /** FULL HTML document — rendered in a WebView. */
  html: string;
  order: number | null;
  active_status: number | string;
  is_simulation: number; // 0 = card, 1 = simulation
  is_viewed?: boolean;
  last_opened_at?: string | null;
}
export interface UnitTopic {
  topic_id: number;
  topic_type: string;
  topic_code: string;
  topic_name: string;
  topic_progress?: UnitProgress;
  cards: UnitCard[];
}
export interface UnitSyllabus {
  syllabus_name: string;
  last_opened_deck_id?: number | null;
  last_opened_card_id?: number | null;
  simulations?: unknown[];
  topics: UnitTopic[];
}
export interface UnitStudyContent {
  syllabuses: UnitSyllabus[];
  unit_progress?: UnitProgress;
  swoc?: unknown;
  last_opened_card?: unknown;
}

// ───── getPracticeTestsInfo ─────
// ⚠️ The payload no longer returns name/description/topic_code reliably — title/scope
// are derived client-side by matching `topics` against the syllabus units (as on web).
export interface CoPracticeTest {
  id: number;
  name?: string | null;
  description?: string | null;
  topic_id?: number;
  topic_code?: string | null;
  topics?: { topic_id?: number; topic_code?: string; topic_name?: string }[];
  test_type?: string;
  start_time?: string;
  end_time?: string;
  created_at?: string;
  submission_type?: string;
  total_questions?: number;
  correct_questions?: number | null;
  wrong_questions?: number | null;
  unattempted_questions?: number | null;
  performance?: number | null;
  time_spent?: number | null;
  tab_switch?: number;
}
export interface PracticeRecTopic {
  topic_id: number;
  topic_code: string;
  topic_name: string;
  mastery_pct?: number;
}
export interface PracticeRecommendation {
  id: string;
  title: string;
  reason?: string;
  focus?: boolean;
  topic_count?: number;
  weakest_mastery?: number;
  topics?: PracticeRecTopic[];
  /** Pre-built start call descriptor (adaptive_practice lambda) — not executed by this module. */
  start?: {
    api?: string;
    method?: string;
    path?: string;
    content_type?: string;
    payload?: Record<string, unknown>;
  };
}
export interface PracticeTestsInfo {
  in_progress: CoPracticeTest[];
  completed: CoPracticeTest[];
  recommendations: PracticeRecommendation[];
}

// ───── trackCardProgress (POST) ─────
export interface TrackCardInput {
  college_subject_mapping_id: number;
  deck_id: number;
  topic_concept_summary_id: number;
  time_spent_in_sec?: number;
}

// ───── getCourseAnalytics — ONE endpoint powers the whole Analytics tab ─────
// Read-only; the frontend renders `data.*` verbatim and computes NOTHING (per
// STUDENT_ANALYTICS_HANDOFF.md). Typed nullable-safe: sparse data is normal for a
// low-activity student (empty trends, null class counts, zero points).

export interface AnKpi {
  performance: number | null;
  attendance: number | null;
  /** May be null — then the KPI/card omit the "X of Y classes" sub. */
  attendance_classes: { attended: number | null; total: number | null } | null;
  practice: number | null;
  practice_count: number | null;
  /** `total` = full deck count in the syllabus (can be large, e.g. 336). */
  reading: { opened: number | null; total: number | null; mastery: number | null } | null;
}

export interface AnAssessment {
  name: string;
  type: string;
  score: number;
  max: number;
  percentage: number;
  at: string;
}
export interface AnPerformance {
  performance: number | null;
  assessment_count: number;
  assessments: AnAssessment[];
}

/** weekly_trend entry — shape unconfirmed across backends (sample is []); keep loose. */
export interface AnAttendanceWeek {
  week?: string | number;
  pct?: number;
  percentage?: number;
  [k: string]: unknown;
}
export interface AnAttendance {
  pct: number | null;
  attended: number | null;
  total: number | null;
  weekly_trend: AnAttendanceWeek[];
  /** false → this course has no attendance tracking; hide the whole attendance block. */
  available?: boolean;
}

export type TopicState = 'strong' | 'borderline' | 'weak' | (string & {});
export interface AnTopic {
  code: string;
  name: string;
  mastery: number;
  state: TopicState;
}
export interface AnTopicAnalysis {
  /** decks OPENED (reading), not tests taken. */
  studied: number;
  not_started: number;
  total: number;
  topics: AnTopic[];
  weakest: { code: string; name: string; mastery: number; line: string } | null;
}

export interface AnUnit {
  unit_id: number;
  unit_name: string;
  topic_count: number;
  decks_read: number;
  decks_total: number;
  /** decks read / total — READING progress, NOT mastery; drives the unit bar. */
  completion: number;
  avg_mastery: number;
  now: boolean;
}
export interface AnUnitAnalysis {
  units: AnUnit[];
  complete: number;
  total: number;
}

export interface AnPracticeTest {
  performance: number;
  correct: number;
  total: number;
  at: string;
}
export interface AnPracticeTrend {
  /** oldest → newest (pre-sorted by the API). */
  tests: AnPracticeTest[];
  count: number;
  avg: number;
}

export interface AnTimeWeek {
  /** period key (the API key is `label`, e.g. "202628" = ISO year+week) — not
   *  human-readable; use `display` for anything shown to the student. */
  label: string;
  /** human-readable period label for chart ticks, e.g. "13 Jul". */
  display?: string;
  reading: number;
  practice: number;
  assignments: number;
}
export interface AnTimeSpent {
  /** The API key is `buckets` (NOT `weeks`); each has {label, reading, practice, assignments}. */
  buckets: AnTimeWeek[];
  granularity?: string;
  total_hours?: number;
  /** ['reading','practice','assignments'] — NO "Lectures". */
  categories?: string[];
}

export interface AnLbRow {
  student_id: number;
  name: string;
  roll_number: string;
  gender?: string;
  /** May be a shared default placeholder URL. */
  profile_pic?: string;
  points: number;
  streak: number;
  solved: number;
  rank: number;
  is_you: boolean;
}
export interface AnLeaderboard {
  you_rank: number;
  section_size: number;
  you: AnLbRow | null;
  /** Top ranks (already includes `you` when you're near the top). */
  top: AnLbRow[];
  /** Full section roster for the "view full" sheet. */
  section_all_students: AnLbRow[];
}

export interface AnSwocItem {
  refs?: CoTopicRef[];
  evidence?: { label: string; value: string }[];
  headline: string;
}
export interface AnSwoc {
  quadrants: {
    strengths: AnSwocItem[];
    weaknesses: AnSwocItem[];
    opportunities: AnSwocItem[];
    challenges: AnSwocItem[];
  };
  health?: number | null;
  state?: string | null;
  narrative?: string | null;
  recommendation?: {
    sub?: string;
    headline?: string;
    track_params?: {
      cos?: unknown[];
      focus?: string;
      topics?: CoTopicRef[];
      duration_days?: number | null;
    };
  } | null;
}

export interface AnAiSummary {
  /** 1–2 line coach summary; always present. */
  read: string;
  /** debug field ('cache' | …) — ignore. */
  source?: string;
}

export interface CourseAnalytics {
  kpi: AnKpi;
  ai_summary: AnAiSummary;
  performance: AnPerformance;
  attendance: AnAttendance;
  topic_analysis: AnTopicAnalysis;
  unit_analysis: AnUnitAnalysis;
  practice_trend: AnPracticeTrend;
  time_spent: AnTimeSpent;
  leaderboard: AnLeaderboard;
  swoc: AnSwoc;
}

// ───── Adaptive practice player (studenthackathon.edwisely.com/adaptive/*) ─────
// The real self-paced practice flow (traced from the web): startTest → getNextQuestion
// → logResponse (per answer) → endTest → result. On the DEFAULT @core/api base.

/** A topic as startTest expects it (from a recommendation). */
export interface AdaptiveTopic {
  topic_id: number;
  topic_code: string;
  topic_name: string;
  /** GGrandTopic | GTopic | GSubTopic — REQUIRED by /adaptive/startTest to resolve
   *  questions; omitting it makes the backend allocate 0 questions. Resolved from the
   *  overview syllabus tree (CoTopic.topic_type) by topic_id. */
  topic_type: string;
}
export interface AdaptiveStart {
  practice_id: number;
  total_questions: number;
  started_at?: string;
}
export interface AdaptiveOption {
  option_id: number | string;
  option_text: string;
  option_img?: string | null;
}
export interface AdaptiveQuestion {
  question_id: number;
  question_text: string;
  question_img?: string | null;
  options: AdaptiveOption[];
  blooms_name?: string;
  difficulty_level?: number;
  topic_id?: number;
  solution?: string | null;
  solution_image?: string | null;
}
export interface AdaptiveProgress {
  answered_count: number;
  correct_count: number;
  wrong_count: number;
  skipped_count: number;
}
export interface AdaptiveNext {
  test_complete: boolean;
  practice_id: number;
  question_number: number;
  total_questions: number;
  progress: AdaptiveProgress;
  question: AdaptiveQuestion | null;
  elapsed_seconds?: number;
}
export interface AdaptiveResult {
  practice_id: number;
  total_questions: number;
  correct_questions: number;
  wrong_questions: number;
  unattempted_questions: number;
  performance: number;
  time_spent: number;
  end_time?: string;
}
