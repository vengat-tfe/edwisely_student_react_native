// Attendance data model (fake — no API yet). Shaped toward the API doc; UI-only
// fields (tone, icon) and prototype-only fields are flagged in data/attendance.ts.
import type { IconName } from './Icons';
import type { ToneKey } from './theme';

export interface Summary {
  overall: number;
  present: number;
  total: number;
  threshold: number;
  thisMonth: number;
  trend: string; // e.g. "+2%" — derive from API vs_last_month
}

export interface CourseAttendance {
  code: string;
  name: string;
  pct: number;
  present: number;
  total: number;
  tone: ToneKey;
  low?: boolean;
}

export interface ModeAttendance {
  mode: string;
  count: number;
  pct: number;
  icon: IconName;
  tone: ToneKey;
}

export type AttStatus = 'present' | 'absent';

export interface LogEntry {
  id: string;
  date: string; // label (e.g. "Today", "Mon, 12 May")
  time: string;
  course: string;
  code: string;
  mode: string;
  faculty: string;
  topics: string[];
  status: AttStatus;
  tone: ToneKey;
}

export interface Semester {
  sem: string;
  short: string;
  current?: boolean;
  final?: boolean;
  summary: Summary;
  byCourse: CourseAttendance[];
  modes: ModeAttendance[];
  trend: number[];
  log: LogEntry[];
}

export type ReqStatus = 'Approved' | 'Pending' | 'Rejected';

export interface RegRequest {
  id: string;
  date: string; // label
  periods: string[]; // empty = full day
  type: string; // 'Present' | 'OD' | 'Late entry' | custom
  reason: string;
  doc: string | null; // attachment filename
  status: ReqStatus;
  submitted: string; // relative time (placeholder — API has no timestamp)
  note: string | null; // reviewer remark (placeholder — API has no note field)
}

export type AttendanceStackParamList = {
  AttendanceHome: undefined;
};
