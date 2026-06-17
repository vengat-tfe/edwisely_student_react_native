// Fake Planner data — transcribed 1:1 from the prototype (NO API yet).
import type { Goal, GoalHistoryEntry, GoalLogEntry, PlanItem } from '../types';

export const GOAL_PRESETS: { label: string; target: number }[] = [
  { label: 'Solve 5 aptitude questions', target: 5 },
  { label: 'Finish 3 assignments', target: 3 },
  { label: 'Attend all live classes', target: 5 },
  { label: 'Watch 4 lecture videos', target: 4 },
];

export const SEED_PLAN: PlanItem[] = [
  {
    id: 'p0',
    title: 'Finish OS revision notes',
    course: 'Operating Systems',
    facultyDue: 'Tomorrow · 9:00 AM',
    target: 'Today',
    done: false,
  },
  {
    id: 'p1',
    title: 'DBMS Assignment A3 submission',
    course: 'Database Systems',
    facultyDue: 'Yesterday · 11:59 PM',
    target: 'Yesterday',
    done: false,
    overdue: true,
  },
  {
    id: 'p2',
    title: 'Practice 3 sliding-window problems',
    course: null,
    facultyDue: null,
    target: 'Tomorrow · 18:00',
    done: false,
  },
  {
    id: 'p3',
    title: 'Read Bayes Theorem notes',
    course: 'Probability',
    facultyDue: null,
    target: 'This week',
    done: false,
  },
  {
    id: 'p4',
    title: 'Watch packet-travel lesson hook',
    course: 'Computer Networks',
    facultyDue: null,
    target: 'Today',
    done: true,
    doneAt: 'Mon 8:40 PM',
  },
];

export const SEED_GOALS: Goal[] = [
  {
    id: 'g1',
    label: GOAL_PRESETS[0]!.label,
    target: GOAL_PRESETS[0]!.target,
    done: 3,
    history: [
      { ts: 'Mon · 9:30 AM', n: 1 },
      { ts: 'Tue · 6:10 PM', n: 2 },
      { ts: 'Thu · 8:05 AM', n: 3 },
    ],
  },
];

export const SEED_GOAL_LOG: GoalLogEntry[] = [
  {
    id: 'gl0',
    ts: 'Mon · 9:10 AM',
    action: 'added',
    label: GOAL_PRESETS[0]!.label,
    detail: 'Target ×5',
  },
];

export const GOAL_HISTORY: GoalHistoryEntry[] = [
  { week: '5–11 May', label: 'Solve 5 aptitude questions', target: 5, done: 5, hit: true },
  { week: '28 Apr–4 May', label: 'Finish 3 assignments', target: 3, done: 2, hit: false },
  { week: '21–27 Apr', label: 'Attend all live classes', target: 5, done: 5, hit: true },
  { week: '14–20 Apr', label: 'Watch 4 lecture videos', target: 4, done: 4, hit: true },
  { week: '7–13 Apr', label: 'Solve 5 aptitude questions', target: 5, done: 4, hit: false },
  { week: '31 Mar–6 Apr', label: 'Revise 2 OS units', target: 2, done: 2, hit: true },
];
