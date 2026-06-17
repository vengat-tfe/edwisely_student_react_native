// Weekly Timetable data model (fake — no API yet). Mirrors the prototype.
import type { ToneKey } from './theme';

export interface ClassItem {
  /** start time "HH:MM" (24h). */
  s: string;
  /** end time "HH:MM" (24h). */
  e: string;
  subj: string;
  room: string;
  tone: ToneKey;
}

export type WeekTimetable = Record<string, ClassItem[]>;

export type TimetableStackParamList = {
  TimetableHome: undefined;
};
