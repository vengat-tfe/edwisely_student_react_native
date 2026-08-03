// Weekly Timetable data model. DTOs mirror the getTimetable response 1:1; the
// view-models below are what the screen renders (lectures grouped into period
// slots so a shared time shows ONE step indicator with stacked cards).
import type { MentoringCalendarEvent } from '@modules/mentoring';

import type { ToneKey } from './theme';

// ── API DTOs (source of truth = the saved Postman response bodies) ──
export interface LectureDTO {
  lecture_start_hour: number;
  lecture_start_minute: number;
  lecture_end_hour: number;
  lecture_end_minute: number;
  /** duration in minutes */
  lecture_duration: number;
  subject: string | null;
  /** string room, or null → no room shown */
  room_number: string | null;
  /** 1 → live now */
  is_active: number;
}

export interface TimetableDayDTO {
  /** "MONDAY" (no-param) or "Monday" (dated) — casing is normalised on map. */
  day: string;
  /** "YYYY-MM-DD" */
  date: string;
  is_holiday: number;
  display_text: string;
  /** 1 → this is today (only set on the current week). */
  is_active_day: number;
  lecture_hours: LectureDTO[];
}

export interface TimetableEnvelope {
  status: number;
  message: string;
  data: TimetableDayDTO[];
}

// ── view-models ──
export interface Lecture {
  /** start "HH:MM" (24h) */
  s: string;
  /** end "HH:MM" (24h) */
  e: string;
  subj: string;
  /** room string, or null when the API sends null (then hidden in UI) */
  room: string | null;
  durationMin: number;
  live: boolean;
  tone: ToneKey;
}

/** One time slot (shared start+end) → one step-indicator dot + stacked cards. */
export interface PeriodSlot {
  s: string;
  e: string;
  /** any lecture in the slot is live → darker dot */
  live: boolean;
  /** dot tone (first lecture's tone) */
  tone: ToneKey;
  lectures: Lecture[];
}

export interface DayVM {
  /** short code "Mon" (chip label, uppercased in UI) */
  code: string;
  /** full "Monday" (agenda header) */
  label: string;
  /** "YYYY-MM-DD" */
  date: string;
  /** day-of-month number for the chip */
  dateNum: number;
  /** epoch ms for the week-range label */
  jsDate: number;
  /** today (is_active_day===1) */
  isActive: boolean;
  isHoliday: boolean;
  displayText: string;
  classCount: number;
  slots: PeriodSlot[];
  /** Mentor meetings the student added to their calendar, falling on this date. */
  meetings: MentoringCalendarEvent[];
}

export type TimetableStackParamList = {
  TimetableHome: undefined;
};
