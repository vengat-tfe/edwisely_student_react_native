// Server state via TanStack Query (NEVER Redux). Query keys are colocated.
import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { realtime, useRealtimeChannel, type RealtimeEnvelope } from '@core/realtime';

import type { PickedFile } from '../pickers';
import { mentoringApi } from '../services/mentoringApi';
import type { RequestMeetingInput, SlotSelection } from '../types';

export const mentoringKeys = {
  all: ['mentoring'] as const,
  mentor: () => [...mentoringKeys.all, 'mentor'] as const,
  mentorHistory: () => [...mentoringKeys.all, 'mentorHistory'] as const,
  mentorSlots: () => [...mentoringKeys.all, 'mentorSlots'] as const,
  terms: () => [...mentoringKeys.all, 'terms'] as const,
  tasks: () => [...mentoringKeys.all, 'tasks'] as const,
  taskDetail: (id: string) => [...mentoringKeys.all, 'taskDetail', id] as const,
  meetings: () => [...mentoringKeys.all, 'meetings'] as const,
  thread: () => [...mentoringKeys.all, 'thread'] as const,
  unreadMessageCount: () => [...mentoringKeys.all, 'unreadMessageCount'] as const,
  feed: () => [...mentoringKeys.all, 'feed'] as const,
  growth: () => [...mentoringKeys.all, 'growth'] as const,
};

const MENTOR_CHANGED_EVENT = 'mentoring.mentor_changed';

// Live-invalidates every mentoring query the instant the backend publishes a mentor
// reassignment (unassign/reassign) on the student's personal notify channel — without
// this, `useMentor()` (and everything scoped to it: tasks, meetings, thread, feed) stays
// on the OLD mentor until a manual refresh. Mirrors DiscussionsScreen's `onNotify` use.
// Call from every screen that reads `useMentor()`.
export const useMentorChangedRealtime = (): void => {
  const qc = useQueryClient();
  useEffect(
    () =>
      realtime.onNotify((e: RealtimeEnvelope) => {
        if (e.type === MENTOR_CHANGED_EVENT)
          void qc.invalidateQueries({ queryKey: mentoringKeys.all });
      }),
    [qc],
  );
};

// Student-channel events (mentor → this student). All are nudge-only (no version/
// epoch) — REST stays the source of truth, so each one just invalidates the same keys
// the matching mutation already does instead of hand-rolling cache rows.
const EV_MESSAGE = 'mentoring.message';
const EV_TASK = 'mentoring.task';
const EV_MEETING = 'mentoring.meeting';
const EV_NUDGE = 'mentoring.nudge';
const EV_ACTIVITY = 'mentoring.activity';

interface EvTask {
  task_id?: number | string;
}
interface EvActivity {
  activity_log_id?: number;
  kind?: string;
}

// The mentoring module's live feed on the student channel
// (`mentoring:{env}.{college}.activity.{mentor_id}.student.{student_id}`). Mounted ONCE,
// mount-scoped, from the module's navigator (routes.tsx) — a focus-scoped subscription
// would be torn down and re-created on every MentoringHome ↔ Messages push/pop (the push
// blurs Home), dropping any event that lands in between. Mirrors the faculty app's
// useMentoringMessagesFeed placement.
//
// `activityId` = the mentor's college_account_id; the backend pins `student_id` to the
// caller and rejects a mentor id that isn't ours. No mentor yet → no subscription; a
// reassignment changes the intent key → re-subscribes to the new mentor's channel.
export const useMentoringLiveFeed = (): void => {
  const qc = useQueryClient();
  const mentorId = useMentor().data?.id;

  useRealtimeChannel(
    mentorId != null ? { featureId: 'mentoring', scope: 'student', activityId: mentorId } : null,
    {
      onEvent: (e: RealtimeEnvelope) => {
        switch (e.type) {
          case EV_MESSAGE:
            // Thread + the header's Messages badge. MessagesScreen re-marks read when a
            // mentor message lands while it's open, so the badge doesn't go stale.
            void qc.invalidateQueries({ queryKey: mentoringKeys.thread() });
            void qc.invalidateQueries({ queryKey: mentoringKeys.unreadMessageCount() });
            break;
          case EV_TASK: {
            void qc.invalidateQueries({ queryKey: mentoringKeys.tasks() });
            // Only refetches if that task's sheet is open (inactive = just marked stale).
            const taskId = (e.payload as EvTask | undefined)?.task_id;
            if (taskId != null)
              void qc.invalidateQueries({ queryKey: mentoringKeys.taskDetail(String(taskId)) });
            break;
          }
          case EV_MEETING:
            void qc.invalidateQueries({ queryKey: mentoringKeys.meetings() });
            break;
          case EV_NUDGE:
            void qc.invalidateQueries({ queryKey: mentoringKeys.feed() });
            break;
          case EV_ACTIVITY: {
            void qc.invalidateQueries({ queryKey: mentoringKeys.feed() });
            void qc.invalidateQueries({ queryKey: mentoringKeys.mentor() });
            void qc.invalidateQueries({ queryKey: mentoringKeys.mentorHistory() });
            // The backend reports a mentor creating/updating a meeting or task as an ACTIVITY
            // (`{ kind: 'meeting' }`) — not always as `mentoring.meeting`/`mentoring.task` — so
            // route on `kind` too, or the Meetings/To-dos tabs stay stale until remount.
            // No kind → refresh both (a spare refetch beats a stale tab).
            const kind = (e.payload as EvActivity | undefined)?.kind?.toLowerCase();
            if (!kind || kind.includes('meeting'))
              void qc.invalidateQueries({ queryKey: mentoringKeys.meetings() });
            if (!kind || kind.includes('task'))
              void qc.invalidateQueries({ queryKey: mentoringKeys.tasks() });
            break;
          }
          default:
            break;
        }
      },
      // No version/epoch on this feed — a gap only means "reconnected after a drop" and
      // missed events are never redelivered, so reconcile everything once.
      onGap: () => void qc.invalidateQueries({ queryKey: mentoringKeys.all }),
    },
  );
};

export const useMentor = () =>
  useQuery({
    queryKey: mentoringKeys.mentor(),
    queryFn: mentoringApi.getMentor,
    // A student with no mentor assigned yet is a normal state, not a crash —
    // the screen renders its own friendly empty state, so skip the global popup.
    meta: { silent: true },
  });

export const useMentorHistory = () =>
  useQuery({ queryKey: mentoringKeys.mentorHistory(), queryFn: mentoringApi.getMentorHistory });

export const useMentorSlots = () =>
  useQuery({ queryKey: mentoringKeys.mentorSlots(), queryFn: mentoringApi.getMentorSlots });

export const useTerms = () =>
  useQuery({ queryKey: mentoringKeys.terms(), queryFn: mentoringApi.getTerms });

export const useMentoringTasks = () =>
  useQuery({ queryKey: mentoringKeys.tasks(), queryFn: mentoringApi.listTasks });

// Full task detail (real thread/note/resources/attachments) for the open task
// sheet — the list query only has a thread COUNT, not real content.
export const useTaskDetail = (id: string | null) =>
  useQuery({
    queryKey: mentoringKeys.taskDetail(id ?? ''),
    queryFn: () => mentoringApi.getTaskDetail(id!),
    enabled: id != null,
  });

export const useMentoringMeetings = () =>
  useQuery({ queryKey: mentoringKeys.meetings(), queryFn: mentoringApi.listMeetings });

export const useMentoringThread = () =>
  useQuery({
    queryKey: mentoringKeys.thread(),
    queryFn: mentoringApi.getThread,
    // A 404 = no active mentor — MessagesScreen shows its own state for it.
    meta: { silentKinds: ['notFound'] },
  });

// Drives the header's Messages badge — real unread-from-mentor count, not the
// activity feed's unrelated unread-nudge count.
export const useUnreadMessageCount = () =>
  useQuery({
    queryKey: mentoringKeys.unreadMessageCount(),
    queryFn: mentoringApi.getUnreadMessageCount,
  });

export const useMarkMessagesRead = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => mentoringApi.markMessagesRead(),
    onSuccess: () => qc.invalidateQueries({ queryKey: mentoringKeys.unreadMessageCount() }),
  });
};

export const useMentoringFeed = () =>
  useQuery({ queryKey: mentoringKeys.feed(), queryFn: mentoringApi.listFeed });

export const useGrowth = () =>
  useQuery({ queryKey: mentoringKeys.growth(), queryFn: mentoringApi.getGrowth });

export const useMarkTaskDone = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => mentoringApi.markTaskDone(id),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: mentoringKeys.tasks() });
      qc.invalidateQueries({ queryKey: mentoringKeys.taskDetail(id) });
    },
  });
};

export const useAddTaskUpdate = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) =>
      mentoringApi.addTaskUpdate(id, text),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: mentoringKeys.tasks() });
      qc.invalidateQueries({ queryKey: mentoringKeys.taskDetail(id) });
    },
  });
};

export const useSubmitTask = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, file }: { id: string; file: PickedFile }) =>
      mentoringApi.submitTask(id, file),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: mentoringKeys.tasks() });
      qc.invalidateQueries({ queryKey: mentoringKeys.taskDetail(id) });
    },
  });
};

export const useSendMessage = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (text: string) => mentoringApi.sendMessage(text),
    onSuccess: () => qc.invalidateQueries({ queryKey: mentoringKeys.thread() }),
    // A 404 (mentor unassigned/reassigned) is owned by MessagesScreen's tailored
    // toast + mentor refetch; every other failure still gets the global popup
    // with the backend's real message.
    meta: { silentKinds: ['notFound'] },
  });
};

export const useRequestMeeting = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RequestMeetingInput) => mentoringApi.requestMeeting(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: mentoringKeys.meetings() }),
    // The screen shows its own tailored message for every failure here (slot
    // taken / mentor changed) — skip the global popup so it isn't double-messaged.
    meta: { silent: true },
  });
};

export const useRescheduleMeeting = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, sel, note }: { id: string; sel: SlotSelection; note?: string }) =>
      mentoringApi.rescheduleMeeting(id, sel, note),
    onSuccess: () => qc.invalidateQueries({ queryKey: mentoringKeys.meetings() }),
  });
};

export const useAckNudge = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => mentoringApi.ackNudge(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: mentoringKeys.feed() }),
  });
};

// Meetings the student has added to their calendar, in a date range — powers
// the Timetable module's merged weekly view (via the public barrel).
export const useMentoringCalendarEvents = (startDate: string, endDate: string) =>
  useQuery({
    queryKey: [...mentoringKeys.all, 'calendarEvents', startDate, endDate] as const,
    queryFn: () => mentoringApi.getCalendarEvents(startDate, endDate),
    enabled: Boolean(startDate) && Boolean(endDate),
  });

// Both invalidate the whole mentoring cache (meetings + calendarEvents) plus
// the Timetable module's cache, since toggling this flag changes what shows
// up in both the Meetings tab and the merged weekly Timetable view.
export const useAddMeetingToCalendar = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => mentoringApi.addMeetingToCalendar(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: mentoringKeys.all });
      qc.invalidateQueries({ queryKey: ['timetable'] });
    },
  });
};

export const useRemoveMeetingFromCalendar = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => mentoringApi.removeMeetingFromCalendar(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: mentoringKeys.all });
      qc.invalidateQueries({ queryKey: ['timetable'] });
    },
  });
};
