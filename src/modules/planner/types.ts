// Planner data model (fake — no API yet). Mirrors the prototype.

export interface PlanItem {
  id: string;
  title: string;
  course: string | null;
  facultyDue: string | null;
  /** Human label shown on the task ("Today", "Tomorrow · 18:00", "5 Jun · 21:00"). */
  target: string;
  /** ISO deadline when a date was picked (drives overdue), else null. */
  dueISO?: string | null;
  done: boolean;
  doneAt?: string | null;
  overdue?: boolean;
}

export interface GoalHistoryPoint {
  ts: string;
  n: number;
}

export interface Goal {
  id: string;
  label: string;
  target: number;
  done: number;
  history: GoalHistoryPoint[];
}

export type GoalLogAction = 'added' | 'deleted' | 'modified';

export interface GoalLogEntry {
  id: string;
  ts: string;
  action: GoalLogAction;
  label: string;
  detail?: string;
}

export interface GoalHistoryEntry {
  week: string;
  label: string;
  target: number;
  done: number;
  hit: boolean;
}

/** Draft used by the goal add/edit editor box. */
export interface GoalDraft {
  id?: string;
  label: string;
  target: number;
}

export type PlannerTab = 'tasks' | 'goals';

export type PlannerStackParamList = {
  PlannerHome: undefined;
};
