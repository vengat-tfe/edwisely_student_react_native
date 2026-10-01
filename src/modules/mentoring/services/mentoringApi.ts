// Real API — wired to the StudentmentoringBE `/studentMentoring/*` blueprint (same
// host as auth, default `api` client). Keep every exported function's name/return
// type identical to the fake API this replaced, so hooks/screens never change (see
// ADDING_A_FEATURE.md → "No API yet?").
import { ApiError, api } from '@core/api';

import type { PickedFile } from '../pickers';
import type {
  ChatMessage,
  FeedItem,
  Meeting,
  MentorHistoryEntry,
  MentoringCalendarEvent,
  MentorProfile,
  MentorSlotDay,
  MentoringTask,
  RequestMeetingInput,
  GrowthSummary,
  SlotSelection,
  Term,
} from '../types';

interface Envelope<T> {
  status: number;
  message?: string;
  data: T;
}

const nowLabel = 'Just now';

const timeAgo = (iso: string | null | undefined): string => {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return iso;
  const diffMs = Date.now() - then;
  const min = Math.round(diffMs / 60000);
  if (min < 1) return nowLabel;
  if (min < 60) return `${min} min${min === 1 ? '' : 's'} ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr} hour${hr === 1 ? '' : 's'} ago`;
  const day = Math.round(hr / 24);
  if (day < 7) return `${day} day${day === 1 ? '' : 's'} ago`;
  const week = Math.round(day / 7);
  if (week < 5) return `${week} week${week === 1 ? '' : 's'} ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

const inferFileKind = (mimeType: string | null, fileName: string): 'link' | 'doc' | 'pdf' => {
  const hay = `${mimeType ?? ''} ${fileName}`.toLowerCase();
  if (hay.includes('pdf')) return 'pdf';
  if (hay.includes('word') || hay.includes('.doc')) return 'doc';
  return 'link';
};

// ── DTOs (raw backend shapes) ──────────────────────────────────────
interface MentorDTO {
  mentor_college_account_id: number;
  name: string;
  initials: string;
  role: string | null;
  department: string | null;
  email: string | null;
  mobile_number: string | null;
  since: string | null;
  last_met: string | null;
}
interface MentorHistoryEntryDTO {
  id: number;
  mentor_college_account_id: number;
  mentor_name: string;
  is_active: boolean;
  assigned_at: string;
  unassigned_at: string | null;
  reason: string;
}
interface TaskListItemDTO {
  id: number;
  title: string;
  type: string;
  assigned_on: string;
  due: string;
  status: string;
  submission_required: boolean;
  academic_year_id: number | null;
  thread_count: number;
  is_group: boolean;
  locked?: boolean;
}
interface TaskAttachmentDTO {
  id: number;
  file_name: string;
  file_url: string;
  mime_type: string | null;
  size_bytes: number | null;
  created_at: string;
}
interface TaskThreadEntryDTO {
  id: number;
  kind: string;
  actor_type: string;
  actor_name: string | null;
  when_text: string;
  text: string;
  created_at: string;
}
interface TaskDetailDTO {
  id: number;
  title: string;
  type: string;
  assigned_on: string;
  due: string;
  status: string;
  note: string | null;
  submission_required: boolean;
  mentor_name: string | null;
  resources: TaskAttachmentDTO[];
  my_attachments: TaskAttachmentDTO[];
  thread: TaskThreadEntryDTO[];
  locked?: boolean;
}
interface MeetingDTO {
  id: number;
  title: string;
  mode: string;
  when_text: string;
  where_text: string | null;
  platform: string | null;
  join_link: string | null;
  agenda: string | null;
  status: string;
  origin: string;
  requested_slot: string | null;
  reschedule_note: string | null;
  cancel_reason: string | null;
  cancelled_by: string | null;
  rescheduled_from: string | null;
  academic_year_id: number | null;
  notes: string | null;
  outcome: string | null;
  starts_at: string | null;
  duration: number | null;
  added_to_calendar: boolean;
  action_item_count: number;
  action_items?: { id: number; text: string }[];
}
interface CalendarEventDTO {
  // Backend sends this as a string (`str(r.id)`), unlike every other id field here.
  id: string;
  title: string;
  date: string;
  start_time: string;
  end_time: string;
  location: string | null;
  join_link: string | null;
}
interface FeedItemDTO {
  id: number;
  kind: string;
  detail: string;
  created_at: string;
  actor_name: string | null;
  ack: boolean | null;
}
interface ChatMessageDTO {
  id: number;
  sender: string;
  text: string;
  created_at: string;
}
interface UnreadCountDTO {
  unread_count: number;
}
interface GrowthDTO {
  health: number | null;
  health_delta: number | null;
  state: string;
  readiness_label: string;
  narrative: string | null;
  generated_at: string;
  strengths: string[];
  weaknesses: string[];
  challenges: string[];
  opportunities: string[];
}

// ── mappers ─────────────────────────────────────────────────────────
const mapMentor = (d: MentorDTO): MentorProfile => {
  const [first, ...rest] = (d.name ?? '').split(' ');
  return {
    id: d.mentor_college_account_id,
    name: d.name,
    first: first ?? '',
    last: rest.join(' '),
    avatar: d.initials,
    role: [d.role, d.department].filter(Boolean).join(' · '),
    email: d.email ?? '',
    phone: d.mobile_number ?? '',
    lastMet: timeAgo(d.last_met),
    since: d.since
      ? new Date(d.since).toLocaleDateString(undefined, {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : '',
  };
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "3 Jun 2026" for an ISO instant, read in IST (no DST, fixed +5:30) so every
 * device shows the same calendar day regardless of its own timezone. */
const formatIstDate = (iso: string): string => {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return iso;
  const ist = new Date(t + 330 * 60_000);
  return `${ist.getUTCDate()} ${MONTHS[ist.getUTCMonth()]} ${ist.getUTCFullYear()}`;
};

// The backend has no explicit "reassigned from" — the previous row in
// CHRONOLOGICAL order is who they moved from. Sort oldest-first, derive `from`,
// then flip to NEWEST-first so the latest assigned mentor is always at the top
// (history sheet) and `history[0]` is the most recent change (the overview's
// "Reassigned to… on <date>" banner). Mirrors web getMentorHistory.
const mapHistory = (rows: MentorHistoryEntryDTO[]): MentorHistoryEntry[] => {
  const chrono = [...rows].sort(
    (a, b) => new Date(a.assigned_at).getTime() - new Date(b.assigned_at).getTime(),
  );
  return chrono
    .map((row, i) => ({
      id: String(row.id),
      when: row.assigned_at ? formatIstDate(row.assigned_at) : '',
      to: row.mentor_name,
      from: i === 0 ? null : (chrono[i - 1]?.mentor_name ?? null),
      reason: row.reason,
    }))
    .reverse();
};

// The list endpoint only returns a thread COUNT (not the full thread — that's a
// separate detail-view fetch). TaskRow only ever reads `thread.length` for its
// message-count badge, so pad with empty placeholders to preserve that count
// without a second round-trip per row.
const mapTask = (t: TaskListItemDTO): MentoringTask => ({
  id: String(t.id),
  title: t.title,
  type: t.type as MentoringTask['type'],
  due: t.due,
  status: t.status as MentoringTask['status'],
  action: t.submission_required ? 'submit' : undefined,
  group: t.is_group,
  term: t.academic_year_id != null ? String(t.academic_year_id) : undefined,
  locked: Boolean(t.locked),
  thread: Array.from({ length: t.thread_count }, (_, i) => ({
    id: `count-${i}`,
    who: 'mentor' as const,
    when: '',
    text: '',
  })),
});

const mapTaskDetail = (t: TaskDetailDTO): MentoringTask => {
  const thread = t.thread.map((e) => ({
    id: String(e.id),
    who: (e.actor_type === 'student' ? 'you' : 'mentor') as 'you' | 'mentor',
    when: timeAgo(e.created_at),
    text: e.text,
  }));
  const feedbackEntry = [...t.thread].reverse().find((e) => e.kind === 'feedback');
  return {
    id: String(t.id),
    title: t.title,
    type: t.type as MentoringTask['type'],
    due: t.due,
    status: t.status as MentoringTask['status'],
    action: t.submission_required ? 'submit' : undefined,
    locked: Boolean(t.locked),
    note: t.note ?? undefined,
    feedback: feedbackEntry?.text,
    resources: t.resources.map((r) => ({
      id: String(r.id),
      name: r.file_name,
      kind: inferFileKind(r.mime_type, r.file_name),
      url: r.file_url,
    })),
    attachments: t.my_attachments.map((a) => ({
      id: String(a.id),
      name: a.file_name,
      kind: inferFileKind(a.mime_type, a.file_name),
      by: 'you' as const,
      when: timeAgo(a.created_at),
      url: a.file_url,
    })),
    thread,
  };
};

const mapMeeting = (m: MeetingDTO): Meeting => ({
  id: String(m.id),
  title: m.title,
  mode: m.mode as Meeting['mode'],
  when: m.when_text,
  where: m.where_text ?? '',
  online: Boolean(m.join_link),
  joinLink: m.join_link ?? undefined,
  platform: (m.platform as Meeting['platform']) ?? undefined,
  startsAt: m.starts_at ?? undefined,
  durationMinutes: m.duration ?? undefined,
  addedToCalendar: Boolean(m.added_to_calendar),
  status: m.status as Meeting['status'],
  term: m.academic_year_id != null ? String(m.academic_year_id) : undefined,
  rescheduledFrom: m.rescheduled_from ?? undefined,
  requestedSlot: m.requested_slot ?? undefined,
  rescheduleNote: m.reschedule_note ?? undefined,
  agenda: m.agenda ?? undefined,
  // `outcome` is the backend's guaranteed-non-empty fallback for `notes` (set
  // to "Meeting held — no notes recorded." when the mentor left notes blank) —
  // without this fallback, a meeting with blank notes silently shows nothing
  // here while web (which already falls back to outcome) shows that message.
  notes: m.notes ?? m.outcome ?? undefined,
  actionItems: m.action_items?.map((a) => a.text),
  cancelledBy: m.cancelled_by ? (m.cancelled_by === 'student' ? 'you' : 'mentor') : undefined,
  cancelReason: m.cancel_reason ?? undefined,
});

const mapFeedItem = (f: FeedItemDTO): FeedItem => ({
  id: String(f.id),
  kind: f.kind as FeedItem['kind'],
  when: timeAgo(f.created_at),
  text: f.detail,
  actorName: f.actor_name ?? undefined,
  ack: f.kind === 'nudge' ? (f.ack ?? false) : undefined,
});

/** "11:45 PM" in IST — chat times are shown in IST for every viewer, never
 * the device's own timezone (web mentoringHelpers parity). */
export const istTimeLabel = (iso: string): string => {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const ist = new Date(t + 330 * 60_000);
  const h = ist.getUTCHours();
  const mm = String(ist.getUTCMinutes()).padStart(2, '0');
  return `${h % 12 || 12}:${mm} ${h < 12 ? 'AM' : 'PM'}`;
};
const istDayIndex = (iso: string): number =>
  Math.floor((new Date(iso).getTime() + 330 * 60_000) / 86_400_000);
/** Day divider for the chat ("Today", "Yesterday", "Mon", "3 Jun 2026"), in IST. */
export const chatDayLabel = (iso: string): string => {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const days = istDayIndex(new Date().toISOString()) - istDayIndex(iso);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days > 1 && days < 7) {
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][
      new Date(t + 330 * 60_000).getUTCDay()
    ]!;
  }
  return formatIstDate(iso);
};
export const sameChatDay = (a: string, b: string): boolean => istDayIndex(a) === istDayIndex(b);

const mapChatMessage = (m: ChatMessageDTO): ChatMessage => ({
  id: String(m.id),
  who: m.sender === 'student' ? 'you' : 'mentor',
  text: m.text,
  when: istTimeLabel(m.created_at),
  at: m.created_at,
});

const mapCalendarEvent = (e: CalendarEventDTO): MentoringCalendarEvent => ({
  id: String(e.id),
  title: e.title,
  date: e.date,
  startTime: e.start_time,
  endTime: e.end_time,
  location: e.location ?? undefined,
  joinLink: e.join_link ?? undefined,
});

export const TERMS: Term[] = [
  { id: 'all', label: 'All terms' },
  { id: 'sem5', label: 'Sem 5 · 2026' },
  { id: 'sem4', label: 'Sem 4 · 2025' },
];

// The task write (PATCH/POST) and the detail refetch after it are two separate
// requests. If the write lands but only the refetch fails (network blip, or a
// group member's concurrent action briefly locking the row), the ACTION already
// succeeded with the mentor — reporting "failed" would be wrong. Swallow a
// refetch-only failure; the hooks' invalidateQueries (or the task realtime
// nudge) picks up the authoritative state. Mirrors web mentoringApi._afterWrite.
const afterTaskWrite = (id: string): Promise<MentoringTask | null> =>
  mentoringApi.getTaskDetail(id).catch(() => null);

// Assumed length when the mentor never set one — a typical 1:1 slot, long
// enough that a meeting genuinely still in progress is never mistaken for over.
const DEFAULT_MEETING_DURATION_MINUTES = 60;

/** True once a meeting's real end time has passed, independent of its
 * (possibly stale) server-side status — a meeting the mentor never closed out
 * otherwise stays "scheduled"/"ongoing" forever, and Join / Add to calendar /
 * Request a new time then fail against it. A meeting with no real `startsAt`
 * (an unconfirmed "preferred window" request) is treated as not ended.
 * Mirrors web mentoringHelpers.hasMeetingEnded. */
export const hasMeetingEnded = (m: { startsAt?: string; durationMinutes?: number }): boolean => {
  if (!m.startsAt) return false;
  const start = new Date(m.startsAt).getTime();
  if (Number.isNaN(start)) return false;
  const durationMs = (m.durationMinutes ?? DEFAULT_MEETING_DURATION_MINUTES) * 60_000;
  return Date.now() > start + durationMs;
};

/** The backend's own user-facing message for a failed call (this backend puts it
 * in the envelope's `message`, surfaced as ApiError.details), or `fallback`. */
export const serverMessage = (error: unknown, fallback: string): string =>
  error instanceof ApiError && typeof error.details === 'string' && error.details.trim()
    ? error.details
    : fallback;

export const slotLabel = (sel: SlotSelection | null): string =>
  !sel ? '' : sel.mode === 'slot' ? `${sel.day} · ${sel.time}` : sel.window;

export const mentoringApi = {
  getMentor: (): Promise<MentorProfile> =>
    api.get<Envelope<MentorDTO>>('/studentMentoring/mentor').then((res) => mapMentor(res.data)),

  getMentorHistory: (): Promise<MentorHistoryEntry[]> =>
    api
      .get<Envelope<MentorHistoryEntryDTO[]>>('/studentMentoring/mentor/history')
      .then((res) => mapHistory(res.data ?? [])),

  // Real availability, set by the mentor (see MobileMonitoring's "Manage
  // availability" sheet) - only their still-open, upcoming slots come back.
  getMentorSlots: (): Promise<MentorSlotDay[]> =>
    api
      .get<Envelope<MentorSlotDay[]>>('/studentMentoring/meetings/slots')
      .then((res) => res.data ?? []),

  // Real per-student semesters (student_stats_subject_section_faculty.semester_id) —
  // mirrors fetch_available_semesters() in the mentor-side backend. Many students
  // will have no semester_id tagged yet and get an empty list — that's expected.
  getTerms: (): Promise<Term[]> =>
    api
      .get<Envelope<{ id: number; label: string }[]>>('/studentMentoring/terms')
      .then((res) => (res.data ?? []).map((t) => ({ id: String(t.id), label: t.label })))
      .catch(() => []),

  listTasks: (): Promise<MentoringTask[]> =>
    api
      .get<Envelope<TaskListItemDTO[]>>('/studentMentoring/tasks')
      .then((res) => (res.data ?? []).map(mapTask)),

  listMeetings: (): Promise<Meeting[]> =>
    api
      .get<Envelope<MeetingDTO[]>>('/studentMentoring/meetings')
      .then((res) => (res.data ?? []).map(mapMeeting)),

  getThread: (): Promise<ChatMessage[]> =>
    api
      .get<Envelope<ChatMessageDTO[]>>('/studentMentoring/messages')
      .then((res) => (res.data ?? []).map(mapChatMessage)),

  // Real per-mentor unread count (backed by a `read_at` column on each
  // mentor-sent message) — drives the header's Messages badge.
  getUnreadMessageCount: (): Promise<number> =>
    api
      .get<Envelope<UnreadCountDTO>>('/studentMentoring/messages/unreadCount')
      .then((res) => res.data?.unread_count ?? 0),

  markMessagesRead: async (): Promise<void> => {
    await api.post('/studentMentoring/messages/markRead');
  },

  listFeed: (): Promise<FeedItem[]> =>
    api
      .get<Envelope<FeedItemDTO[]>>('/studentMentoring/feed')
      .then((res) => (res.data ?? []).map(mapFeedItem)),

  // Returns null when no insight has been generated yet for this student —
  // callers must render an honest empty state rather than papering over it
  // with placeholder copy that would look like a real mentor assessment.
  getGrowth: (): Promise<GrowthSummary | null> =>
    api.get<Envelope<GrowthDTO | null>>('/studentMentoring/growth').then((res) => {
      const dto = res.data;
      if (!dto) return null;
      return {
        strengths: dto.strengths,
        grow: dto.weaknesses,
        opportunities: dto.opportunities,
        challenges: dto.challenges,
        health: dto.health ?? undefined,
        healthDelta: dto.health_delta ?? undefined,
        state: dto.state as GrowthSummary['state'],
        readinessLabel: dto.readiness_label,
        narrative: dto.narrative ?? undefined,
      };
    }),

  // Full detail (real thread with correct actor attribution, note, resources,
  // attachments) — the list endpoint only returns a thread COUNT, so the task
  // detail sheet must fetch this instead of rendering the list item directly.
  getTaskDetail: (id: string): Promise<MentoringTask> =>
    api
      .get<Envelope<TaskDetailDTO>>(`/studentMentoring/tasks/${Number(id)}`)
      .then((res) => mapTaskDetail(res.data)),

  markTaskDone: async (id: string): Promise<MentoringTask | null> => {
    await api.patch(`/studentMentoring/tasks/${Number(id)}/me`, { status: 'done' });
    return afterTaskWrite(id);
  },

  addTaskUpdate: async (id: string, text: string): Promise<MentoringTask | null> => {
    await api.post(`/studentMentoring/tasks/${Number(id)}/updates`, { text });
    return afterTaskWrite(id);
  },

  submitTask: async (id: string, file: PickedFile): Promise<MentoringTask | null> => {
    const fd = new FormData();
    fd.append('file', {
      uri: file.uri,
      name: file.name,
      type: file.mimeType,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- RN FormData file part
    } as any);
    // Content-Type undefined → RN sets multipart + boundary; identity transform stops
    // axios from JSON-serialising the FormData (same pattern as attendanceApi.ts).
    await api.post(`/studentMentoring/tasks/${Number(id)}/attachments`, fd, {
      headers: { 'Content-Type': undefined },
      transformRequest: (d) => d,
    });
    return afterTaskWrite(id);
  },

  sendMessage: async (text: string): Promise<ChatMessage> => {
    const res = await api.post<Envelope<{ id: number }>>('/studentMentoring/messages', { text });
    const at = new Date().toISOString();
    return { id: String(res.data.id), who: 'you', text, when: istTimeLabel(at), at };
  },

  // /meetings/<id> GET was removed backend-side (a strict-superset duplicate of
  // /meetings) - the mutation's own onSuccess already invalidates the meetings
  // list, which is where the new/updated meeting actually gets rendered from, so
  // there's nothing here that needs the freshly-created/updated row back.
  requestMeeting: async ({ reason, sel }: RequestMeetingInput): Promise<void> => {
    const label = slotLabel(sel);
    await api.post<Envelope<{ id: number }>>('/studentMentoring/meetings/request', {
      reason,
      slot_label: label,
      // A real slot the mentor made available - the backend derives the
      // authoritative when_text from it and books it immediately, ignoring
      // slot_label. Free-text "preferred window" requests have no slot_id.
      slot_id: sel.mode === 'slot' ? Number(sel.slotId) : undefined,
    });
  },

  rescheduleMeeting: async (id: string, sel: SlotSelection, note?: string): Promise<void> => {
    const label = slotLabel(sel);
    await api.post(`/studentMentoring/meetings/${Number(id)}/reschedule`, {
      slot_label: label,
      note,
      // Same as requestMeeting: a real mentor slot is booked immediately by
      // the backend (it derives when_text from it); a free-text "preferred
      // window" has no slot_id and stays a request.
      slot_id: sel.mode === 'slot' ? Number(sel.slotId) : undefined,
    });
  },

  ackNudge: async (id: string): Promise<FeedItem> => {
    await api.post(`/studentMentoring/feed/${Number(id)}/ack`);
    return { id, kind: 'nudge', when: nowLabel, text: '', ack: true };
  },

  addMeetingToCalendar: async (id: string): Promise<void> => {
    await api.post(`/studentMentoring/meetings/${Number(id)}/calendar`);
  },

  removeMeetingFromCalendar: async (id: string): Promise<void> => {
    await api.delete(`/studentMentoring/meetings/${Number(id)}/calendar`);
  },

  // Meetings this student has added to their calendar, in range — powers the
  // Timetable module's merged weekly view (capped at 90 days by the backend).
  getCalendarEvents: (startDate: string, endDate: string): Promise<MentoringCalendarEvent[]> =>
    api
      .get<Envelope<CalendarEventDTO[]>>('/studentMentoring/meetings/calendar', {
        params: { start_date: startDate, end_date: endDate },
      })
      .then((res) => (res.data ?? []).map(mapCalendarEvent)),
};
