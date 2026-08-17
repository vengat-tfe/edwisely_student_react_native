// My Planner endpoints (default host /my-planner/*, Bearer auto, JSON bodies).
// DTO→view-model mapping here keeps the screen on the existing VMs. Null-safe
// mappers (they run inside the query promise).
//
// Timestamp rules from the API doc:
//  • due_datetime  → IST-local, NO Z. Bucket by the date part only.
//  • completed_at / created_at / logged_at / activity.created_at → UTC +Z.
import { api } from '@core/api';

import type {
  ActivityDTO,
  CompletedTaskDTO,
  Envelope,
  Goal,
  GoalDTO,
  GoalHistoryEntry,
  GoalLogEntry,
  GoalSetInput,
  PlanItem,
  TaskDTO,
  TaskInsertInput,
  TaskSection,
  TasksDataDTO,
  WeeklyGoalDataDTO,
  WeeklyGoalsVM,
} from '../types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const startOfDay = (d: Date): Date => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
const cap = (s: string): string => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

/** UTC (+Z) timestamp → IST label, day part scaled to recency so it never confuses:
 *  today → "Today", yesterday → "Yesterday", 2–6 days ago → weekday ("Sat"), and 7+ days
 *  ago → date ("18 Jul") — a weekday a week+ old would collide with today's weekday. */
const istLabel = (z: string | null | undefined): string => {
  if (!z) return '';
  const ms = new Date(z).getTime();
  if (Number.isNaN(ms)) return '';
  const ist = new Date(ms + 330 * 60000); // +5:30, then read as UTC wall-clock
  // Whole-day gap between the timestamp's IST date and the current IST date (both compared in the
  // same +5:30-shifted wall-clock, so it's correct regardless of the device timezone).
  const nowIst = new Date(new Date().getTime() + 330 * 60000);
  const istDay = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
  const nowDay = Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate());
  const diff = Math.round((istDay - nowDay) / 86400000); // 0 = today, -1 = yesterday, …
  let day: string;
  if (diff === 0) day = 'Today';
  else if (diff === -1) day = 'Yesterday';
  else if (diff >= -6 && diff <= -2)
    day = WDAYS[ist.getUTCDay()] ?? ''; // within the last week
  else day = `${ist.getUTCDate()} ${MONTHS[ist.getUTCMonth()]}`; // a week+ old (or future) → date
  let h = ist.getUTCHours();
  const m = ist.getUTCMinutes();
  const ap = h < 12 ? 'AM' : 'PM';
  h = ((h + 11) % 12) + 1;
  return `${day} · ${h}:${String(m).padStart(2, '0')} ${ap}`;
};

/** "2026-06-16" + "2026-06-22" → "16–22 Jun" (or cross-month form). */
const weekRange = (s: string, e: string): string => {
  const [, sm, sd] = (s ?? '').split('-').map(Number);
  const [, em, ed] = (e ?? '').split('-').map(Number);
  if (sm == null || em == null) return '';
  return sm === em
    ? `${sd}–${ed} ${MONTHS[em - 1]}`
    : `${sd} ${MONTHS[sm - 1]}–${ed} ${MONTHS[em - 1]}`;
};

/** date part "YYYY-MM-DD" → relative day label ("Today"/"Tomorrow"/"18 Jun"). */
const relDay = (datePart: string): string => {
  const [y, m, d] = datePart.split('-').map(Number);
  if (y == null || m == null || d == null) return '';
  const due = new Date(y, m - 1, d);
  const diff = Math.round((due.getTime() - startOfDay(new Date()).getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return `${d} ${MONTHS[m - 1]}`;
};

/** "HH:MM" (24h) → "h:mm AM/PM" for the list (e.g. "23:59" → "11:59 PM"). */
const to12 = (hhmm: string): string => {
  const [h, m] = hhmm.split(':').map(Number);
  const hr = h ?? 0;
  const ap = hr < 12 ? 'AM' : 'PM';
  const hh = ((hr + 11) % 12) + 1;
  return `${hh}:${String(m ?? 0).padStart(2, '0')} ${ap}`;
};

const taskLabel = (due: string | null, tod: string | null): string => {
  const rawDate = due ? due.substring(0, 10) : null;
  // "0000-00-00" is the no-date placeholder we send for a time-without-date task.
  const hasDate = !!rawDate && rawDate !== '0000-00-00';
  const timePart = due && due.length >= 16 ? due.substring(11, 16) : null; // "HH:MM"
  // Priority 1: time_of_day enum present → show the band (date only, ignore the time).
  if (tod) return hasDate ? `${relDay(rawDate as string)} · ${cap(tod)}` : cap(tod);
  // Priority 2: no enum → use due_datetime. Show date + AM/PM time when both are present.
  if (hasDate)
    return timePart
      ? `${relDay(rawDate as string)} · ${to12(timePart)}`
      : relDay(rawDate as string);
  // No real date but a time (zero-date placeholder) → just the AM/PM time.
  return timePart ? to12(timePart) : '';
};

// ── mappers ──
const mapActiveTask = (t: TaskDTO): PlanItem => ({
  id: String(t?.id),
  title: t?.title ?? '',
  course: null,
  facultyDue: null,
  target: taskLabel(t?.due_datetime ?? null, t?.time_of_day ?? null),
  dueISO: t?.due_datetime ?? null,
  done: false,
  overdue: t?.is_overdue === true,
});

const mapCompletedTask = (c: CompletedTaskDTO): PlanItem => ({
  id: String(c?.id),
  title: c?.title ?? '',
  course: null,
  facultyDue: null,
  target: c?.due_datetime ? relDay(c.due_datetime.substring(0, 10)) : '',
  dueISO: c?.due_datetime ?? null,
  done: true,
  doneAt: istLabel(c?.completed_at),
});

/** Insert/edit response (carries is_completed + created_at) → PlanItem. */
interface TaskMutationDTO extends TaskDTO {
  completed_at?: string | null;
}
export const mapTaskResponse = (t: TaskMutationDTO): PlanItem => ({
  id: String(t?.id),
  title: t?.title ?? '',
  course: null,
  facultyDue: null,
  target: taskLabel(t?.due_datetime ?? null, t?.time_of_day ?? null),
  dueISO: t?.due_datetime ?? null,
  done: t?.is_completed === 1,
  doneAt: t?.completed_at ? istLabel(t.completed_at) : null,
  overdue: t?.is_overdue === true,
});

const mapGoal = (g: GoalDTO): Goal => ({
  id: String(g?.id),
  label: g?.title ?? '',
  target: g?.target_count ?? 0,
  done: g?.progress_count ?? 0,
  // per-goal progress log (n = running count, logged_at UTC → IST label)
  history: (g?.history ?? []).map((h) => ({ ts: istLabel(h?.logged_at), n: h?.n ?? 0 })),
  daysLeft: g?.days_left,
  weekStart: g?.week_start,
  weekEnd: g?.week_end,
});

const mapHistory = (g: GoalDTO): GoalHistoryEntry => ({
  week: weekRange(g?.week_start ?? '', g?.week_end ?? ''),
  label: g?.title ?? '',
  target: g?.target_count ?? 0,
  done: g?.progress_count ?? 0,
  hit: g?.hit === true,
});

const mapActivity = (a: ActivityDTO): GoalLogEntry => ({
  id: String(a?.id),
  ts: istLabel(a?.created_at),
  action: a?.action ?? 'modified',
  label: a?.goal_title ?? '',
  detail: a?.detail ?? undefined,
});

const mapWeekly = (d: WeeklyGoalDataDTO): WeeklyGoalsVM => ({
  goals: (d?.goals ?? []).map(mapGoal),
  history: (d?.history?.goals ?? []).map(mapHistory),
  hit: d?.history?.summary?.hit ?? 0,
  total: d?.history?.summary?.total ?? 0,
  suggestions: (d?.suggestions ?? []).map((s) => ({
    label: s?.title ?? '',
    target: s?.default_count ?? 0,
  })),
  activity: (d?.activity ?? []).map(mapActivity),
});

export const plannerApi = {
  // ── Goals ──
  getWeeklyGoals: (): Promise<WeeklyGoalsVM> =>
    api
      .get<Envelope<WeeklyGoalDataDTO>>('/my-planner/getWeeklyGoalData')
      .then((res) => mapWeekly(res.data)),

  /** action:"set" — create (no goalId) or edit (goalId). */
  setGoal: (input: GoalSetInput): Promise<{ message: string }> =>
    api
      .post<Envelope<unknown>>('/my-planner/postWeeklyGoal', {
        action: 'set',
        title: input.title,
        target_count: input.targetCount,
        ...(input.goalId != null ? { goal_id: input.goalId } : {}),
      })
      .then((res) => ({ message: res?.message ?? '' })),

  /** action:"delete". */
  deleteGoal: (goalId: number): Promise<{ message: string }> =>
    api
      .post<Envelope<unknown>>('/my-planner/postWeeklyGoal', { action: 'delete', goal_id: goalId })
      .then((res) => ({ message: res?.message ?? '' })),

  /** action:"log" — increment progress by 1. */
  logGoal: (weeklyGoalId: number, note?: string): Promise<{ progress: number; message: string }> =>
    api
      .post<Envelope<{ progress_count: number }>>('/my-planner/postWeeklyGoal', {
        action: 'log',
        weekly_goal_id: weeklyGoalId,
        ...(note ? { note } : {}),
      })
      .then((res) => ({ progress: res?.data?.progress_count ?? 0, message: res?.message ?? '' })),

  // ── Tasks ──
  getTasks: (): Promise<PlanItem[]> =>
    api.get<Envelope<TasksDataDTO>>('/my-planner/getTasksData').then((res) => {
      const t = res?.data?.tasks;
      // Keep the API's own bucket separation — tag each task with its section so the UI
      // groups by it directly (the server buckets date-less tasks by bucket_hint, which
      // the client can't re-derive from due_datetime alone).
      const tag = (arr: TaskDTO[] | undefined, section: TaskSection): PlanItem[] =>
        (arr ?? []).map((x) => ({ ...mapActiveTask(x), section }));
      const active = [
        ...tag(t?.today, 'Today'),
        ...tag(t?.tomorrow, 'Tomorrow'),
        ...tag(t?.this_week, 'This week'),
        ...tag(t?.later, 'Later'),
      ];
      const completed = (res?.data?.completed ?? []).map(mapCompletedTask);
      return [...active, ...completed];
    }),

  /**
   * Keys (`"<activity_type>:<activity_id>"`) of every task that was created FROM an activity —
   * so a caller (e.g. the Activity Wall) can mark those activities as already-planned (✓, not +)
   * and block duplicate adds. Reads the same getTasksData; only tasks carrying BOTH ids count.
   */
  getPlannedActivityKeys: (): Promise<string[]> =>
    api.get<Envelope<TasksDataDTO>>('/my-planner/getTasksData').then((res) => {
      const d = res?.data;
      const all: (TaskDTO | CompletedTaskDTO)[] = [
        ...(d?.tasks?.today ?? []),
        ...(d?.tasks?.tomorrow ?? []),
        ...(d?.tasks?.this_week ?? []),
        ...(d?.tasks?.later ?? []),
        ...(d?.completed ?? []),
      ];
      return all
        .filter((t) => t?.activity_type != null && t?.activity_id != null)
        .map((t) => `${t.activity_type}:${t.activity_id}`);
    }),

  /** action:"insert" — create (no taskId) or edit (taskId). Returns the PlanItem. */
  insertTask: (input: TaskInsertInput): Promise<{ item: PlanItem; message: string }> =>
    api
      .post<Envelope<TaskMutationDTO>>('/my-planner/postTask', {
        action: 'insert',
        title: input.title,
        ...(input.dueDatetime ? { due_datetime: input.dueDatetime } : {}),
        ...(input.timeOfDay ? { time_of_day: input.timeOfDay } : {}),
        ...(input.taskId != null ? { task_id: input.taskId } : {}),
        // bucket_hint only applies to a fresh insert (edit/task_id doesn't save it).
        ...(input.taskId == null && input.bucketHint ? { bucket_hint: input.bucketHint } : {}),
        // Activity backlink — only on a fresh insert FROM an activity (features.id + activity PK).
        // Backend stamps student_activity_tracker.task_id off these.
        ...(input.taskId == null && input.activityType != null
          ? { activity_type: input.activityType }
          : {}),
        ...(input.taskId == null && input.activityId != null
          ? { activity_id: input.activityId }
          : {}),
      })
      .then((res) => ({ item: mapTaskResponse(res.data), message: res?.message ?? '' })),

  /** action:"delete". */
  deleteTask: (taskId: number): Promise<{ message: string }> =>
    api
      .post<Envelope<unknown>>('/my-planner/postTask', { action: 'delete', task_id: taskId })
      .then((res) => ({ message: res?.message ?? '' })),

  /** action:"updateStatus" — "completed" | "incomplete". */
  updateTaskStatus: (
    taskId: number,
    status: 'completed' | 'incomplete',
  ): Promise<{ completedAt: string | null; message: string }> =>
    api
      .post<Envelope<{ completed_at: string | null }>>('/my-planner/postTask', {
        action: 'updateStatus',
        task_id: taskId,
        status,
      })
      .then((res) => ({
        completedAt: res?.data?.completed_at ?? null,
        message: res?.message ?? '',
      })),
};
