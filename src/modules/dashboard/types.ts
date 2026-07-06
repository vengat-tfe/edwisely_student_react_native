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
}

export interface Course {
  code: string;
  name: string;
  progress: number;
  next: string;
  grade: string;
  rank: number;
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
  streak: number;
}

export interface PlanTask {
  id: string;
  title: string;
  self?: boolean;
  done: boolean;
}
export interface PlanData {
  weekGoal: number;
  weekDone: number;
  goalLabel: string;
  tasks: PlanTask[];
}

export type InsightKind = 'urgent' | 'attention' | 'opportunity' | 'good';
export interface Insight {
  id: string;
  kind: InsightKind;
  title: string;
  meta: string;
  cta: string;
  plannable: boolean;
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
