// Attendance data model. DTOs mirror the timetable/* endpoints 1:1; the VMs below
// are what the screen renders (kept close to the original prototype shapes so the
// UI changed minimally when the fake data was swapped for the API).
import type { IconName } from './Icons';
import type { ToneKey } from './theme';

// ── view-models ──
export interface Summary {
  overall: number;
  present: number;
  total: number;
  threshold: number;
  thisMonth: number;
  /** vs-last-month label e.g. "+2%" / "-2%"; '' when the API sends null. */
  trend: string;
  /** sign of vs_last_month → drives the pill arrow/colour; null when no data. */
  trendDir: 'up' | 'down' | null;
  canMiss: number;
  thresholdStatus: string;
  /** subject closest to the min threshold (yellow banner). */
  nearest: { subject: string; pct: number } | null;
  /** id of the semester the backend considers "current". */
  currentSemId: number;
}

export interface CourseAttendance {
  id: number; // csm_id (list key)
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
  count: number; // attended = total − absent
  pct: number; // percentage_of_classes
  icon: IconName;
  tone: ToneKey;
}

export type AttStatus = 'present' | 'absent';

export interface LogEntry {
  id: string;
  date: string; // date_label
  time: string; // "HH:MM–HH:MM"
  course: string; // subject_name
  code: string; // subject_code
  mode: string; // mode_of_teaching[0].type
  faculty: string;
  topics: string[];
  status: AttStatus;
  tone: ToneKey;
}

export type ReqStatus = 'Approved' | 'Pending' | 'Rejected';

export interface RegRequest {
  id: string;
  date: string;
  periods: string[]; // empty = full day
  type: string; // 'Present' | 'OD' | custom description
  reason: string;
  doc: string | null; // attachment display name
  docUrl: string | null; // attachment_url (opened on tap)
  status: ReqStatus;
  submitted: string;
  note: string | null; // reviewer_remark
}

export interface SemesterOption {
  id: number;
  label: string; // "Sem 1", "Sem 2" … (position-based)
}

export interface DashboardVM {
  summary: Summary;
  byCourse: CourseAttendance[];
  modes: ModeAttendance[];
  modeInsight: string;
  weeklyTrend: number[];
  requests: RegRequest[];
  requestsCount: number;
}

export interface ClassPeriod {
  /** faculty_class_hour_id (submitted value) */
  id: number;
  label: string; // "HH:MM–HH:MM · Subject"
}

export interface LogPage {
  items: LogEntry[];
  hasMore: boolean;
  /** by-day only: Monday of the returned week → next page = this − 1 day. */
  weekStart?: string;
}

export interface RequestChangeInput {
  dateISO: string;
  appliesTo: 'full_day' | 'specific_periods';
  facultyClassHourIds: number[]; // when specific
  requestType: 'mark_present' | 'on_duty' | 'other';
  comments: string;
  requestTypeDescription?: string; // required when 'other'
  attachment?: { uri: string; name: string; mimeType: string } | null;
}

// ── API DTOs ──
export interface SemestersDTO {
  semesters: { semester_id: number }[];
}

export interface NearestDTO {
  subject_name: string;
  attendance_percentage: number;
}
export interface OverallDTO {
  attendance_percentage: number;
  classes_attended: number;
  total_classes: number;
  vs_last_month: number | null;
  min_threshold: number;
  threshold_status: string;
  can_miss: number;
  current_semester_id: number;
  nearest_to_threshold: NearestDTO | null;
}
export interface CourseDTO {
  subject_name: string;
  csm_id: number;
  subject_code: string | null;
  attendance_percentage: number;
  classes_attended: number;
  total_classes: number;
  is_low: boolean;
}
export interface ModeDTO {
  mode_id: number;
  mode_name: string;
  total_classes: number;
  absent_classes: number;
  percentage_of_classes: number;
}
export interface WeeklyTrendDTO {
  week_number: number;
  week_label: string;
  attendance_percentage: number;
}
export interface RegRequestPeriodDTO {
  faculty_class_hour_id: number;
  subject_name: string;
  faculty_name: string;
  lecture_start_time: string;
  lecture_end_time: string;
  acceptance_status: number;
  reviewer_remark: string | null;
}
export interface RegRequestDTO {
  applies_to: 'full_day' | 'specific_periods';
  subject_name?: string;
  date: string;
  lecture_start_time?: string;
  lecture_end_time?: string;
  comment: string;
  request_type: string;
  request_type_description: string | null;
  acceptance_status: number;
  attachment_url: string | null;
  reviewer_remark: string | null;
  submitted_at: string;
  periods?: RegRequestPeriodDTO[];
}
export interface DashboardDTO {
  overall: OverallDTO;
  summary_cards: { this_month_percentage: number };
  by_course: CourseDTO[];
  by_mode_of_teaching: ModeDTO[];
  mode_insight: string;
  weekly_trend: WeeklyTrendDTO[];
  regularization_requests: RegRequestDTO[];
  regularization_requests_count: number;
}

export interface ClassLogDTO {
  faculty_class_hour_id: number;
  entry_date: string;
  date_label: string;
  start_time: string;
  end_time: string;
  subject_name: string;
  subject_code: string | null;
  student_status: number;
  mode_of_teaching: { id: number; type: string }[];
  faculty_name: string;
  topics: string[];
}
export interface ClassLogsByClassDTO {
  class_log: ClassLogDTO[];
  has_more: boolean;
}
export interface ClassLogsByDayDTO {
  class_log: ClassLogDTO[];
  has_more: boolean;
  week_start_date: string;
}
export interface ClassesForDateDTO {
  classes: {
    start_time: string;
    end_time: string;
    subject_name: string;
    faculty_class_hour_id: number;
  }[];
}

export interface Envelope<T> {
  status: number;
  message: string;
  data: T;
}

export type AttendanceStackParamList = {
  AttendanceHome: undefined;
};
