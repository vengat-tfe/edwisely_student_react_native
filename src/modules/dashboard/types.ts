import type { CourseRegistrationWindow } from '@modules/course-registration';
import type { FeedbackSubject } from '@modules/feedbacks';

import type { Icon } from './Icons';

export type DashboardStackParamList = {
  // The redesigned student Home — now the landing screen (replaced the old Dashboard).
  Home: undefined;
  // Generic placeholder until each real student module is built.
  ModulePlaceholder: { title: string; moduleKey: string };
};

// A key into the dashboard Icon set — lets the (fake) API return data without
// holding component references; the screen maps the key → <Icon.x />.
export type IconKey = keyof typeof Icon;
export type AccentKey = 'orange' | 'teal';

export interface StudentHeader {
  name: string;
  first: string;
  avatar: string;
  /** Profile photo URL (getProfile.profile_pic); avatar initials are the fallback. */
  photo?: string | null;
  program: string;
  meta: string;
  roll: string;
  xp: number;
  xpNext: number;
  level: number;
  streak: number;
  rank: number;
}

export interface Kpi {
  label: string;
  value: string;
  sub?: string;
  trend?: string;
  good?: boolean;
  iconKey: IconKey;
  accent?: AccentKey;
}
// Quick-stats payload: the visible KPI tiles + the backend attendance flag (also gates the
// "Up next"/timetable section on Home).
export interface StatsData {
  kpis: Kpi[];
  attendanceEnabled: boolean;
  /**
   * `stats.course_registration`, mapped. Null when this college has no registration.
   *
   * Carried here rather than fetched by the course-registration module because this
   * section's request already returns it — a second identical GET on every home load
   * was pure waste.
   */
  courseRegistration: CourseRegistrationWindow | null;
}

export type ClassMode = 'Lecture' | 'Lab' | 'Tutorial';
export interface ClassSlot {
  course: string;
  code: string;
  time: string;
  end: string;
  room: string;
  mode: ClassMode;
  start: number; // minutes from midnight
}

export type FacultyStatus = 'pinned' | 'new' | 'live' | 'open' | 'active' | 'graded' | 'reply';
export interface FacultyItem {
  id: string;
  // Real backend ids so "Start" can jump straight to the activity's own flow (subjective /
  // case study), mirroring the Activity Wall. Optional: the fake fallback items omit them
  // (→ tapping falls back to the full Activity Wall list).
  activityId?: number;
  featureId?: number;
  type: string;
  from: string;
  course: string;
  title: string;
  day: string;
  start?: string | null;
  end?: string | null;
  endDay?: string | null;
  due?: string | null;
  mins?: number | null;
  questions?: number | null;
  status: FacultyStatus;
  action: string;
  // Case Study (feature 34) deep-link params — mirror the Activity Wall so tapping the same record
  // from the Dashboard or the Wall navigates identically (selection window + start/end gating).
  selectionStart?: string | null;
  selectionEnd?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  /** True while the faculty is still forming groups (ongoing, groups not allocated, selection closed). */
  groupsForming?: boolean;
  /** Unit Feedback (feature 7): unit_id — opens that unit's native feedback list. */
  unitId?: number | null;
  /** Subject Feedback (feature 8): subjects_list — the subjects/faculty to rate. */
  feedbackSubjects?: FeedbackSubject[];
  /** True when this activity is already in My Planner (from faculty_feed `in_planner`) → ✓ not +. */
  inPlanner?: boolean;
}

export interface Course {
  code: string;
  name: string;
  progress: number;
  /** Faculty name (first assigned faculty); '' when none — the card hides the line then. */
  faculty: string;
  grade: string;
  rank: number;
  /** Ids to open the course's detail screen (college_subject_mapping_id + section_id +
   *  college_account_id — the detail API requires the account id). */
  csmId: number;
  sectionId: number;
  accountId: number;
  /** Every faculty account on the subject — the course page needs all of them, or unit-level
   *  materials uploaded by any faculty but the first never load. */
  accountIds: number[];
  /** Every assigned faculty name, comma-joined, for the course page header (the card itself
   *  keeps showing just the first name via `faculty`). */
  facultyNames: string;
}

export interface MomentumItem {
  label: string;
  now: number;
  prev: number;
  unit: string;
  good: boolean;
}

export interface ChallengeItem {
  title: string;
  kind: string;
  xp: number;
  difficulty: string;
  daysLeft: number;
  solved: number;
  answered: boolean;
}

// Challenges are a two-tab section (Aptitude/daily · Coding/weekly), matching web. Each tab
// carries its own question-of-the-day/week or none (→ empty state).
export interface ChallengeTab {
  /** 'Aptitude' | 'Coding'. */
  label: string;
  /** 'daily' | 'weekly' — drives the DAILY/WEEKLY sublabel + the empty-state copy. */
  frequency: string;
  /** true when a question is available for this tab. */
  hasQuestion: boolean;
  title: string;
  /** Difficulty label (Easy/Medium/Hard); '' when none. */
  badge: string;
  /** coding meta line ("Coding · +80 XP · 312 solved · 4d left"); '' for aptitude. */
  meta: string;
  answered: boolean;
  /** XP reward; 0 → the XP chip is hidden. */
  xp: number;
}
export interface ChallengesDeck {
  aptitude: ChallengeTab;
  coding: ChallengeTab;
}

export interface PlanTask {
  id: string;
  title: string;
  self?: boolean;
  done: boolean;
  /** Human due label, e.g. "Today · 12:00 AM" ('' when the task has no date/time). */
  due?: string;
  /** true when the task is past due — drives the "OVERDUE" badge (matches My Planner). */
  overdue?: boolean;
}
export interface PlanData {
  weekGoal: number;
  weekDone: number;
  goalLabel: string;
  /** false when the student hasn't set a weekly goal → show the "No weekly goal set" state. */
  hasGoal: boolean;
  /** Weekly goal id — used to log progress (+ Log). null when no goal is set. */
  goalId: number | null;
  tasks: PlanTask[];
}

export type InsightKind = 'urgent' | 'attention' | 'opportunity' | 'good';
// The card's primary action — `dest` decides where the button routes; `payload` is the
// deep-link pre-state. label '' → no button (a recognition card).
export interface InsightAction {
  label: string;
  dest: string;
  payload: Record<string, unknown>;
  /**
   * Resume-awareness (close-the-loop contract): `mode:'resume'` + `remediationId`
   * mean a live catch-up track already covers this card's topics — open THAT track
   * instead of building another. Absent on a normal card.
   */
  mode?: string;
  remediationId?: number;
}
export interface InsightEvidence {
  label: string;
  value: string;
}
export interface Insight {
  id: number; // card integer id (act / plan / dismiss key)
  kind: InsightKind;
  title: string;
  sub: string;
  impactScore: number;
  isUrgent: boolean;
  isFresh: boolean;
  action: InsightAction | null;
  evidence: InsightEvidence[];
  acted: boolean;
  planned: boolean;
  targetDate: string | null;
}
export interface InsightsCounts {
  total: number;
  urgent: number;
  attention: number;
  opportunity: number;
  good: number;
  planned: number;
}
// The whole deck: `cards` are pre-ordered (urgent→attention→opportunity→good).
export interface InsightsDeck {
  doneForDay: boolean;
  counts: InsightsCounts;
  cards: Insight[];
}

export interface Game {
  name: string;
  tag: string;
  iconKey: IconKey;
  accent: AccentKey;
  meta: string;
}

// The carousel CARD.
export interface KnowledgeByte {
  tag: string;
  title: string;
  excerpt: string;
  source: string;
  accent: AccentKey;
  /** source_url — tapping the card opens this (no in-app full article). */
  url: string;
}
// The READER content opened from a card — a SEPARATE set in the prototype (card `i`
// opens reader `i % readers.length`), so the titles intentionally differ.
export interface KnowledgeReader {
  title: string;
  cat: string;
  mins: number;
  accent: AccentKey;
  summary: string;
  body: string[];
  tags: string[];
}

export interface Peer {
  id: string;
  who: string;
  av: string;
  accent: AccentKey;
  what: string;
  highlight: string;
  tail: string;
  iconKey: IconKey;
  when: string;
  claps: number;
}

// The mobile-only "Live Activity Banner" (an ongoing test/survey/etc. from the wall).
export interface LiveActivity {
  activityId: number;
  featureId: number;
  kind: string; // display_name, e.g. "Subjective" / "Live" / "Coding"
  title: string; // activity_name
  subject: string;
  faculty: string;
  phaseLabel: string; // e.g. "Ongoing"
  questions: number | null;
  marks: number | null;
}

export interface HomeData {
  // Ordered, visible section keys from getDashboardLayout (user_layout) — drives render
  // order + which sections appear. Falls back to the full default order when unavailable.
  order: string[];
  // The server-side default layout (default_layout) — the target for Customize → Reset.
  defaultOrder: string[];
  student: StudentHeader;
  kpis: Kpi[];
  today: ClassSlot[];
  liveActivity: LiveActivity | null;
  faculty: FacultyItem[];
  courses: Course[];
  challenge: ChallengeItem;
  plan: PlanData;
  insights: Insight[];
  games: Game[];
  knowledge: KnowledgeByte[];
  knowledgeBytes: KnowledgeReader[];
  peers: Peer[];
}
