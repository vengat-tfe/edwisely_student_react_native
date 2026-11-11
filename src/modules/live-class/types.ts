// Live Class (feature 28) — a faculty-scheduled class on the college's Google Meet / Teams / Zoom.
// Backend contract: "Live Class — Mobile Handoff" §6 (student endpoints), §7 (push), §8 (realtime).
// NOT the live-interactive-teaching module (features 2/10 — Firestore quizzes/polls).

export type LiveClassScope = 'upcoming' | 'past';

/** Server-computed status — correct only at response time (see `effectiveStatus`). */
export type LiveClassStatus = 'cancelled' | 'draft' | 'live' | 'past' | 'upcoming';

export type MeetingProvider = 'google_meet' | 'teams' | 'zoom';

export type AttendanceStatus = 'not_joined' | 'joined' | 'partial' | 'attended';

export type RsvpStatus = 'pending' | 'accepted' | 'declined' | 'tentative';

export interface ActiveCheckin {
  id: number;
  /** IST "YYYY-MM-DD HH:MM:SS". */
  closes_at: string;
  responded: boolean;
}

/** `getMyLiveClasses` row (§6.1). */
export interface LiveClass {
  id: number;
  title: string;
  description?: string | null;
  start_time: string | null;
  end_time: string | null;
  meeting_provider?: MeetingProvider | string | null;
  display_status: LiveClassStatus | string;
  faculty_name?: string | null;
  subject_name?: string | null;
  rsvp_status?: RsvpStatus | string | null;
  attendance_status?: AttendanceStatus | string | null;
  attendance_duration_minutes?: number | null;
  has_recording?: boolean | number | null;
  can_join?: boolean | number | null;
  checkin_open?: boolean | number | null;
  active_checkin?: ActiveCheckin | null;
}

export interface LiveClassMaterial {
  id: number;
  file_url: string;
}

/** `getLiveClassDetail` (§6.2) — list fields + materials / recording / transcript. */
export interface LiveClassDetail extends LiveClass {
  materials?: LiveClassMaterial[] | null;
  recording_url?: string | null;
  transcript_url?: string | null;
  recording_duration_minutes?: number | null;
}

export type LiveClassStackParamList = {
  LiveClassList: undefined;
  // `checkin` = opened from a check-in push → refresh straight away so the banner shows.
  LiveClassDetail: { liveClassId: number; title?: string; checkin?: boolean };
  // In-module file previewer for a class material (§6.2).
  LiveClassMaterial: { url: string };
};
