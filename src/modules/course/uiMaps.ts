// Presentation-only maps for API values → prototype icon/tone/chip styling.
// Pure UI mapping — NO fake content lives here.
import { Icon } from './Icons';
import { ORANGE, ST, TEAL, type Tone } from './theme';
import type { IconCmp } from './types';

// feature_id → icon + tone (prototype's typeMeta, re-keyed to the activity-wall ids).
// 1 Objective · 3 Subjective · 4 Coding · 34 Case Studies · 27 Projects · 44 Curiosity.
const FEATURE_META: Record<number, { tone: Tone; icon: IconCmp }> = {
  1: { tone: ORANGE, icon: Icon.target },
  3: { tone: TEAL, icon: Icon.docs },
  4: { tone: TEAL, icon: Icon.code },
  34: { tone: TEAL, icon: Icon.layers },
  27: { tone: TEAL, icon: Icon.docs },
  44: { tone: ORANGE, icon: Icon.target },
};
export const featureMeta = (featureId: number): { tone: Tone; icon: IconCmp } =>
  FEATURE_META[featureId] ?? { tone: ORANGE, icon: Icon.docs };

// Task status chip (prototype TASK_STATUS + the real lifecycle's extra states).
export type TaskChipKey = 'todo' | 'submitted' | 'awaiting' | 'graded' | 'missed';
export const TASK_STATUS = (
  tone: Tone,
): Record<TaskChipKey, { label: string; fg: string; bg: string }> => ({
  // "Not started" (was "To do") — a lifecycle status, not a planner marker. "To do"
  // read as "in my planner/to-do list" and confused students when it showed on cards
  // they hadn't planned (SGC-40); the "In planner ✓" pill is the planner indicator.
  todo: { label: 'Not started', fg: ORANGE.ink, bg: ORANGE.soft },
  submitted: { label: 'Submitted', fg: tone.ink, bg: tone.soft },
  awaiting: { label: 'Awaiting results', fg: tone.ink, bg: tone.soft },
  graded: { label: 'Graded', fg: ST.success, bg: ST.successSoft },
  missed: { label: 'Missed', fg: ST.danger, bg: ST.dangerSoft },
});

// where_you_are_slipping `reason` → icon + color (prototype REASON_KINDS, re-keyed to
// the API's reason strings: deep_weak | weak | declining | higher_order | stale | cohort_gap).
const REASON_META: Record<string, { icon: IconCmp; color: string }> = {
  declining: { icon: Icon.trend, color: ST.danger },
  deep_weak: { icon: Icon.layers, color: ST.danger },
  weak: { icon: Icon.layers, color: ST.warning },
  cohort_gap: { icon: Icon.layers, color: ST.warning },
  higher_order: { icon: Icon.target, color: ST.warning },
  stale: { icon: Icon.clock, color: ST.warning },
};
export const reasonMeta = (reason?: string): { icon: IconCmp; color: string } =>
  REASON_META[reason ?? ''] ?? { icon: Icon.target, color: ST.warning };

// spotlight `category`/`type` → card icon (prototype used bulb/sparkles picks).
const SPOTLIGHT_ICON: Record<string, IconCmp> = {
  get_moving: Icon.zap,
  attention: Icon.flag,
  urgent: Icon.flame,
  opportunity: Icon.bulb,
  good: Icon.trophy,
};
export const spotlightIcon = (s: { category?: string; type?: string }): IconCmp =>
  SPOTLIGHT_ICON[s.category ?? ''] ?? SPOTLIGHT_ICON[s.type ?? ''] ?? Icon.sparkles;
