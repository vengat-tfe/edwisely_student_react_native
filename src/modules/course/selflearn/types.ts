// Self-learning mode — data model. A per-course path the student walks on their own:
// unit content → practice → unit assessment → (retest | catch-up → reassessment) →
// next unit → … → course-end assessment. Transcribed from the prototype
// (Student_Mobile_SelfLearning.html, "Self-learning mode" section).
//
// Split in two:
//   • SLCourse — the course's CONTENT (units, topics, materials, question bank). Units and
//     topics come from the real getCourseOverview syllabus; the bank is mock until the
//     self-learning API lands.
//   • SLState  — the student's PROGRESS (one record per unit + the course-end record).
//     Owned by the backend eventually; persisted locally by the mock service for now.
import type { CoMaterial } from '../types';

/** College rule for a unit that won't clear after the attempt budget is spent:
 *  'advance' = move on (unit stays "not cleared"); 'block' = stay until cleared or reviewed. */
export type SLPolicy = 'advance' | 'block';

export interface SLRules {
  /** % that clears a unit / passes the course-end. */
  pass: number;
  /** ≥ this (and < pass) → a focused retest; below → a catch-up first. */
  retestFloor: number;
  /** Unit attempts before "stuck" (bonus/faculty attempts add to it). */
  maxAttempts: number;
  /** Course-end attempts before "stuck". */
  finalMaxAttempts: number;
}

// ───── Content ─────

export interface SLQuestion {
  id: string;
  /** Index of the unit the question belongs to (course-end scores by unit). */
  unit: number;
  topic: string;
  q: string;
  options: string[];
  answer: number;
  explain: string;
}

export interface SLTopic {
  name: string;
  /** Card count once known (unit study content loaded); null = not fetched yet. */
  cards: number | null;
}

export interface SLMaterialRef {
  /** Stable id — the real material id when it comes from getStudyContentV2. */
  id: string;
  title: string;
  kind: string; // 'Slides' | 'PDF' | 'Video' | …
  mins?: number;
  by?: string;
  /** The real getStudyContentV2 row it came from (opens in MaterialViewer). Absent for mock
   *  content (e.g. a catch-up's "explained another way" video). Never persisted. */
  raw?: CoMaterial;
}

export interface SLUnit {
  /** Real unit_id (getCourseOverview). */
  unitId: number;
  /** 1-based position on the path. */
  no: number;
  name: string;
  topics: SLTopic[];
  materials: SLMaterialRef[];
  bank: SLQuestion[];
}

export interface SLCourse {
  csmId: number;
  name: string;
  /** Course facilitator — named for doubts and review requests only, never for exams. */
  faculty: string;
  units: SLUnit[];
}

/** One thing to learn in a unit: a study deck (per topic) or a faculty material. */
export interface SLLearnItem {
  /** `d<topicIndex>` for a deck, `m<materialId>` for a material. */
  id: string;
  kind: 'deck' | 'material';
  title: string;
  sub: string;
  topic?: string;
  material?: SLMaterialRef;
}

// ───── Progress ─────

export type SLUnitStatus = 'locked' | 'active' | 'cleared' | 'carried';
/** What the unit's assessment track is waiting on. null = nothing (cleared). */
export type SLUnitNext = 'assess' | 'retest' | 'remediation' | 'reassess' | 'stuck' | null;
export type SLAttemptKind = 'assess' | 'retest' | 'reassess' | 'final';
export type SLDecision = 'cleared' | 'retest' | 'remediation' | 'stuck' | 'passed' | 'review';
/** [correct, total] */
export type SLScore = [number, number];

export interface SLAttempt {
  kind: SLAttemptKind;
  byTopic: Record<string, SLScore>;
  /** Course-end only: score per unit index. */
  byUnit?: Record<number, SLScore>;
  correct: number;
  total: number;
  pct: number;
  decision: SLDecision;
  when: string; // ISO timestamp
  qids: string[];
  /** question position → chosen option index */
  answers: Record<number, number>;
}

export type SLRemedKind = 'read' | 'watch' | 'practice';
export interface SLRemedStep {
  kind: SLRemedKind;
  topic: string;
  title: string;
  mins: number;
  done: boolean;
}
export interface SLRemediation {
  topics: string[];
  steps: SLRemedStep[];
}

export type SLSuggestionKey = 'ai' | 'doubt' | 'peer' | 'alt' | 'break';
/** Facilitator review request: pending → granted (one more attempt) | moved (moved on). */
export type SLRequest = 'pending' | 'granted' | 'moved' | null;

export interface SLUnitState {
  status: SLUnitStatus;
  /** learn item id → done */
  learned: Record<string, boolean>;
  practiced: boolean;
  attempts: SLAttempt[];
  next: SLUnitNext;
  weak: string[];
  remediation: SLRemediation | null;
  /** Attempts added on top of the budget (suggestion bonus / faculty grant / retry). */
  extra: number;
  bonusUsed: boolean;
  suggestions: Partial<Record<SLSuggestionKey, boolean>>;
  request: SLRequest;
}

export interface SLFlaggedTopic {
  unit: number;
  topic: string;
}

export interface SLFinalState {
  attempts: SLAttempt[];
  /** Topics missed on the last failed course-end attempt — reviewed before a retake. */
  flagged: SLFlaggedTopic[];
  /** `${unit}|${topic}` → reviewed since the last attempt */
  reviewed: Record<string, boolean>;
  extra: number;
  bonusUsed: boolean;
  suggestions: Partial<Record<SLSuggestionKey, boolean>>;
  request: SLRequest;
  passed: boolean;
}

export interface SLReviewItem {
  unit: number;
  topic: string;
  why: string;
}

export interface SLState {
  policy: SLPolicy;
  units: SLUnitState[];
  /** Topics only just got (or moved on from) — revisit from the path. */
  review: SLReviewItem[];
  final: SLFinalState;
  /** __DEV__ prototype controls: which scenario seeded this state. */
  scenario?: SLScenarioKey;
}

export type SLScenarioKey = 'fresh' | 'mid' | 'remed' | 'stuck' | 'done' | 'complete';

// ───── Derived ─────

/** A step address inside a unit:
 *  'locked' | 'practice' | 'assess' | 'retest' | 'reassess' | 'stuck' | 'cleared'
 *  | `learn:<itemId>` | `remed:<k>` | `result:<attemptIndex>` */
export type SLStep = string;

/** What the path's "Up next" hero card pushes the student towards. */
export type SLNextKind =
  | 'learn'
  | 'practice'
  | 'assess'
  | 'retest'
  | 'catchup'
  | 'reassess'
  | 'stuck'
  | 'cleared'
  | 'carried'
  | 'final'
  | 'finalreview'
  | 'finalstuck'
  | 'complete';

export interface SLNext {
  ui: number;
  kind: SLNextKind;
  step: SLStep | null;
}

/** Unit status chip. `k` drives the node icon; colors are resolved from the theme. */
export type SLMetaKind =
  | 'locked'
  | 'cleared'
  | 'carried'
  | 'blocked'
  | 'stuck'
  | 'catchup'
  | 'retest'
  | 'active';
export interface SLUnitMeta {
  k: SLMetaKind;
  label: string;
  fg: string;
  bg: string;
  bd: string;
}
