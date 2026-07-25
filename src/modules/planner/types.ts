// Planner data model (fake — no API yet). Mirrors the prototype.

/** Day-bucket the server placed an active task in (today/tomorrow/this_week/later). */
export type TaskSection = 'Today' | 'Tomorrow' | 'This week' | 'Later';

export interface PlanItem {
  id: string;
  title: string;
  course: string | null;
  facultyDue: string | null;
  /** Human label shown on the task ("Today", "Tomorrow · 18:00", "5 Jun · 21:00"). */
  target: string;
  /** ISO deadline when a date was picked (drives overdue), else null. */
  dueISO?: string | null;
  /** Bucket as separated by the API — UI groups by this (NOT re-derived client-side). */
  section?: TaskSection;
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
  /** per-goal progress points — not in the API yet; kept static, mapped later. */
  history: GoalHistoryPoint[];
  daysLeft?: number;
  weekStart?: string;
  weekEnd?: string;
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

// ── API DTOs (1:1 with MyPlanner_Doc) ──
export interface GoalDTO {
  id: number;
  title: string;
  target_count: number;
  progress_count: number;
  week_start: string;
  week_end: string;
  days_left?: number;
  hit?: boolean;
  /** per-goal progress points (n = running count, logged_at = UTC +Z). */
  history?: { n: number; logged_at: string }[];
}
export interface ActivityDTO {
  id: number;
  action: GoalLogAction;
  goal_title: string;
  detail: string | null;
  created_at: string; // UTC +Z
}
export interface SuggestionDTO {
  id: number;
  title: string;
  default_count: number;
}
export interface WeeklyGoalDataDTO {
  goals: GoalDTO[];
  history: { summary: { total: number; hit: number }; goals: GoalDTO[] };
  suggestions: SuggestionDTO[];
  activity: ActivityDTO[];
}
export interface TaskDTO {
  id: number;
  title: string;
  due_datetime: string | null; // IST local, NO Z
  time_of_day: string | null;
  is_completed: number;
  is_overdue: boolean;
  // Present when the task was created from an activity (features.id + activity PK). Used to
  // tell an activity card it's already in the planner (so it shows ✓, not +).
  activity_type?: number | null;
  activity_id?: number | null;
}
export interface CompletedTaskDTO {
  id: number;
  title: string;
  due_datetime: string | null;
  completed_at: string | null; // UTC +Z
  activity_type?: number | null;
  activity_id?: number | null;
}
export interface TasksDataDTO {
  tasks: { today: TaskDTO[]; tomorrow: TaskDTO[]; this_week: TaskDTO[]; later: TaskDTO[] };
  completed: CompletedTaskDTO[];
}
export interface Envelope<T> {
  status: number;
  message: string;
  data: T;
}

// ── view-models ──
export interface WeeklyGoalsVM {
  goals: Goal[];
  history: GoalHistoryEntry[];
  hit: number;
  total: number;
  suggestions: { label: string; target: number }[];
  activity: GoalLogEntry[];
}

export interface GoalSetInput {
  goalId?: number;
  title: string;
  targetCount: number;
}
/** Section the task was added from — sent on insert so the server can bucket a
 *  date-less task by intent. Only meaningful when due_datetime is null. */
export type BucketHint = 'today' | 'tomorrow' | 'this_week' | 'later';

export interface TaskInsertInput {
  taskId?: number;
  title: string;
  dueDatetime?: string | null;
  timeOfDay?: string | null;
  bucketHint?: BucketHint;
  // When the task is created FROM an activity (e.g. the Activity Wall "Add to Planner"),
  // link it back: activityType = features.id, activityId = the activity's PK. Backend also
  // stamps student_activity_tracker.task_id so the activity knows it's planned.
  activityType?: number;
  activityId?: number;
}

export type PlannerStackParamList = {
  // `tab` opens the screen on a specific tab (e.g. the dashboard's weekly-goal edit → 'goals').
  PlannerHome: { tab?: PlannerTab } | undefined;
};
