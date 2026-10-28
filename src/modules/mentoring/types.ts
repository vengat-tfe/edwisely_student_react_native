// Domain types for the Mentoring module + its navigation param list.
// Shapes are inferred from the prototype (Student_Mobile_Mentoring.html) —
// this file IS the API contract until a real backend lands (see services/mentoringApi.ts).

/** Per-module navigation params (typed route args live here). */
export type MentoringStackParamList = {
  MentoringHome: undefined;
  Messages: undefined;
};

export interface MentorProfile {
  /** Mentor's college_account_id — the `activityId` of the student realtime channel. */
  id: number;
  name: string;
  first: string;
  last: string;
  avatar: string;
  role: string;
  email: string;
  phone: string;
  lastMet: string;
  since: string;
}

export interface MentorHistoryEntry {
  id: string;
  when: string;
  to: string;
  from: string | null;
  reason: string;
}

export interface Term {
  id: string;
  label: string;
}

export interface MentorSlotTime {
  id: string;
  time: string;
}

export interface MentorSlotDay {
  id: string;
  day: string;
  slots: MentorSlotTime[];
}

export type SlotSelection =
  | { mode: 'window'; window: string }
  | { mode: 'slot'; slotId: string; day: string; time: string };

export type TaskType = 'Career' | 'Placement' | 'Academic' | 'Attendance' | 'Wellbeing';
export type TaskStatus = 'assigned' | 'in-progress' | 'submitted' | 'changes' | 'overdue' | 'done';
export type FileKind = 'link' | 'doc' | 'pdf';

export interface TaskResource {
  id: string;
  name: string;
  kind: FileKind;
  url: string;
}

export interface TaskAttachment {
  id: string;
  name: string;
  kind: FileKind;
  by: 'you' | 'mentor';
  when: string;
  url: string;
}

export interface TaskThreadEntry {
  id: string;
  who: 'you' | 'mentor';
  when: string;
  text: string;
}

export interface MentoringTask {
  id: string;
  title: string;
  type: TaskType;
  due: string;
  status: TaskStatus;
  action?: 'submit';
  group?: boolean;
  term?: string;
  note?: string;
  feedback?: string;
  resources?: TaskResource[];
  attachments?: TaskAttachment[];
  thread: TaskThreadEntry[];
  /** The effective deadline (extension included) has passed — the backend
   * rejects submit / mark-done with a 400, so the sheet offers Close only. */
  locked?: boolean;
}

export type MeetingMode = '1:1' | 'group' | 'parent';
export type MeetingStatus = 'scheduled' | 'ongoing' | 'requested' | 'cancelled' | 'done';
export type MeetingPlatform = 'inperson' | 'meet' | 'zoom';

export interface Meeting {
  id: string;
  title: string;
  mode: MeetingMode;
  when: string;
  where: string;
  online: boolean;
  /** Real Google Meet / Zoom link when platform is meet/zoom; absent for in-person meetings. */
  joinLink?: string;
  platform?: MeetingPlatform;
  /** Real ISO datetime when known (mentor-scheduled meetings, and student
   * requests booked against a real availability slot) — absent for
   * unconfirmed free-text "preferred window" requests. Back this with
   * `when` (a display string) for anything shown as text; use this only
   * where an actual Date is needed (e.g. calendar export). */
  startsAt?: string;
  /** Real scheduled length in minutes when the mentor set one — absent for
   * older/free-text meetings with no stored duration. */
  durationMinutes?: number;
  status: MeetingStatus;
  term?: string;
  rescheduledFrom?: string;
  requestedSlot?: string;
  /** Note left when a mentor/student requested a new time for this meeting. */
  rescheduleNote?: string;
  agenda?: string;
  notes?: string;
  actionItems?: string[];
  cancelledBy?: 'mentor' | 'you';
  cancelReason?: string;
  withWhom?: string;
  summary?: string;
  /** Whether this student has opted this meeting into their in-app calendar. */
  addedToCalendar?: boolean;
}

/** A meeting the student added to their calendar — used to merge mentoring
 * meetings into the Timetable module's weekly view. */
export interface MentoringCalendarEvent {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  location?: string;
  joinLink?: string;
}

export type FeedKind =
  | 'mentor'
  | 'assignment'
  | 'directive'
  | 'nudge'
  | 'return'
  | 'cancel'
  | 'task'
  | 'meeting'
  | 'offer'
  | 'reschedule'
  | 'note'
  | 'parent'
  | 'escalate';

export interface FeedItem {
  id: string;
  kind: FeedKind;
  when: string;
  text: string;
  actorName?: string;
  history?: boolean;
  ack?: boolean;
}

export interface ChatMessage {
  id: string;
  who: 'you' | 'mentor';
  text: string;
  when: string;
  /** Raw ISO instant — drives the day dividers between messages. */
  at?: string;
}

export type GrowthState = 'thriving' | 'steady' | 'at_risk' | 'unknown';

export interface GrowthSummary {
  strengths: string[];
  grow: string[];
  opportunities: string[];
  challenges: string[];
  /** 0-10 composite score computed by the backend's insight engine, if generated yet. */
  health?: number;
  healthDelta?: number;
  state?: GrowthState;
  readinessLabel?: string;
  narrative?: string;
}

export interface RequestMeetingInput {
  reason: string;
  sel: SlotSelection;
}

export interface RescheduleMeetingInput {
  id: string;
  sel: SlotSelection;
  note?: string;
}

// ── Counselling / Wellbeing Cell (separate + confidential from mentoring) ──
// Backed by StudentmentoringBE's real `/studentMentoring/counselling/*`
// blueprint (api/views/student_counselling.py) — this is a live feature, not
// fake data. Field names/enums mirror that backend 1:1 so the mapper layer in
// services/counsellingApi.ts stays a thin passthrough.

export type ConcernType =
  | 'academic'
  | 'stress'
  | 'mood'
  | 'sleep'
  | 'family'
  | 'peer'
  | 'career'
  | 'other';

export type UrgencyLevel = 'routine' | 'soon' | 'priority';

/** 'reschedule' = the counsellor proposed a new time; the student must accept
 * it, counter-propose (which flips it back to 'requested'), or cancel. */
export type CounsellingSessionStatus =
  | 'requested'
  | 'reschedule'
  | 'confirmed'
  | 'completed'
  | 'cancelled'
  | 'no-show';

export interface Counsellor {
  id: string;
  name: string;
  avatar: string;
  title: string | null;
  focusAreas: string | null;
  languages: string | null;
  location: string | null;
  /** Only present on the directory list endpoint. */
  openSlotsThisWeek?: number;
  nextOpen?: { day: string; time: string } | null;
  /** Length of one session slot in minutes (the counsellor's per-college
   * availability config). Only present on the directory list endpoint. */
  slotMinutes?: number;
}

export interface CounselSlotTime {
  time: string;
  /** 'HH:MM' 24-hour — what booking/rescheduling actually submits. */
  time24: string;
  taken: boolean;
}

export interface CounselSlotDay {
  /** The ISO 'YYYY-MM-DD' date — also what a booking submits as `date`. */
  id: string;
  day: string;
  slots: CounselSlotTime[];
}

export interface Phq9Info {
  score: number;
  /** Item 9 (self-harm ideation) answer, 0-3 — `> 0` auto-escalates urgency. */
  item9: number;
  completedOn: string;
}

export interface SessionOutcome {
  points: string[];
  takeaways: string[];
}

export interface CounsellingSession {
  id: string;
  counsellorId: string;
  date: string;
  time: string;
  status: CounsellingSessionStatus;
  concern: ConcernType;
  urgency: UrgencyLevel;
  note?: string;
  isFirstVisit: boolean;
  phq: Phq9Info | null;
  progress?: 'improving' | 'steady' | 'watch' | 'resolved' | null;
  /** Whether the counsellor chose to share the outcome with the student —
   * `outcome` is only ever populated when this is true. */
  outcomeShared: boolean | null;
  outcome: SessionOutcome | null;
  cancelReason?: string;
}

export interface WaitlistOffer {
  date: string;
  time: string;
  expiresAt: string;
}

export type WaitlistStatus = 'waiting' | 'offered' | 'booked' | 'removed';

export interface WaitlistEntry {
  id: string;
  counsellorId: string;
  concern: ConcernType;
  urgency: UrgencyLevel;
  note?: string;
  status: WaitlistStatus;
  /** Only present while `status === 'waiting'`. */
  position?: number | null;
  joinedOn: string;
  offer?: WaitlistOffer | null;
}

/** A referral from a mentor that a counsellor has already actioned into an
 * invitation — an invitation, never an instruction; declining changes nothing. */
export interface CounsellingInvite {
  id: string;
  from: string;
  note: string;
  when: string;
}

export interface RequestCounsellingInput {
  counsellorId: string;
  /** ISO 'YYYY-MM-DD'. */
  date: string;
  /** 'HH:MM' 24-hour. */
  time24: string;
  concern: ConcernType;
  urgency: UrgencyLevel;
  note?: string;
  phq?: { score: number; item9: number } | null;
}

export interface RescheduleCounsellingInput {
  id: string;
  date: string;
  time24: string;
  note?: string;
}

export interface JoinWaitlistInput {
  counsellorId: string;
  concern: ConcernType;
  urgency: UrgencyLevel;
  note?: string;
}

export interface SubmitPhq9Input {
  id: string;
  skipped: boolean;
  score?: number;
  item9?: number;
}
