// Attendance endpoints (all on the DEFAULT host /timetable, Bearer auto-attached).
// DTO→view-model mapping happens here (null-safe — mappers run inside the query
// promise). One real binary upload (requestAttendanceChange) goes via FormData.
import { api } from '@core/api';

import type { IconName } from '../Icons';
import type { ToneKey } from '../theme';
import type {
  ClassesForDateDTO,
  ClassLogDTO,
  ClassLogsByClassDTO,
  ClassLogsByDayDTO,
  ClassPeriod,
  CourseAttendance,
  DashboardDTO,
  DashboardVM,
  Envelope,
  LogEntry,
  LogPage,
  ModeAttendance,
  RegRequest,
  RegRequestDTO,
  ReqStatus,
  RequestChangeInput,
  SemesterOption,
  SemestersDTO,
} from '../types';

// stable orange/teal per subject (API has no colour) → reads like the prototype
const TONES: ToneKey[] = ['orange', 'teal'];
const toneForSubject = (s: string): ToneKey => {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) | 0;
  return TONES[Math.abs(h) % TONES.length] ?? 'orange';
};

const time = (s: string, e: string): string => `${s}–${e}`;
const fileName = (url: string): string => url.split('/').pop()?.split('?')[0] || 'Attachment';

const statusOf = (acceptance: number): ReqStatus =>
  acceptance === 1 ? 'Approved' : acceptance === -1 ? 'Rejected' : 'Pending';

const MODE_ICON: Record<string, IconName> = {
  'In class': 'user',
  Virtual: 'play',
  Hybrid: 'code',
};

// ── mappers ──
const mapLog = (l: ClassLogDTO): LogEntry => ({
  id: `${l?.faculty_class_hour_id}-${l?.entry_date}-${l?.start_time}`,
  date: l?.date_label ?? l?.entry_date ?? '',
  time: time(l?.start_time ?? '', l?.end_time ?? ''),
  course: l?.subject_name ?? '',
  code: l?.subject_code ?? '',
  mode: l?.mode_of_teaching?.[0]?.type ?? '',
  faculty: l?.faculty_name ?? '',
  topics: Array.isArray(l?.topics) ? l.topics : [],
  status: l?.student_status === 1 ? 'present' : 'absent',
  tone: toneForSubject(l?.subject_name ?? ''),
});

const mapReq = (r: RegRequestDTO, i: number): RegRequest => {
  const type =
    r?.request_type === 'mark_present'
      ? 'Present'
      : r?.request_type === 'on_duty'
        ? 'OD'
        : r?.request_type_description || 'Other';
  const periods =
    r?.applies_to === 'specific_periods' && r?.lecture_start_time
      ? [`${time(r.lecture_start_time, r.lecture_end_time ?? '')} · ${r.subject_name ?? ''}`]
      : [];
  return {
    id: `${r?.submitted_at ?? ''}-${r?.date ?? ''}-${i}`,
    date: r?.date ?? '',
    periods,
    type,
    reason: r?.comment ?? '',
    doc: r?.attachment_url ? fileName(r.attachment_url) : null,
    docUrl: r?.attachment_url ?? null,
    status: statusOf(r?.acceptance_status ?? 0),
    submitted: r?.submitted_at ?? '',
    note: r?.reviewer_remark ?? null,
  };
};

const mapDashboard = (d: DashboardDTO): DashboardVM => {
  const o = d?.overall;
  const near = o?.nearest_to_threshold;
  const vsLastMonth = o?.vs_last_month ?? null;
  const byCourse: CourseAttendance[] = (d?.by_course ?? []).map((c) => ({
    id: c?.csm_id ?? 0,
    code: c?.subject_code ?? '',
    name: c?.subject_name ?? '',
    pct: Math.round(c?.attendance_percentage ?? 0),
    present: c?.classes_attended ?? 0,
    total: c?.total_classes ?? 0,
    tone: toneForSubject(c?.subject_name ?? ''),
    low: c?.is_low === true,
  }));
  const modes: ModeAttendance[] = (d?.by_mode_of_teaching ?? []).map((m, i) => ({
    mode: m?.mode_name ?? '',
    count: (m?.total_classes ?? 0) - (m?.absent_classes ?? 0),
    pct: Math.round(m?.percentage_of_classes ?? 0),
    icon: MODE_ICON[m?.mode_name ?? ''] ?? 'calendar',
    tone: TONES[i % TONES.length] ?? 'orange',
  }));
  return {
    summary: {
      // Shown verbatim as the API sends it (decimal, e.g. 46.94) — no rounding.
      overall: o?.attendance_percentage ?? 0,
      present: o?.classes_attended ?? 0,
      total: o?.total_classes ?? 0,
      threshold: o?.min_threshold ?? 75,
      thisMonth: Math.round(d?.summary_cards?.this_month_percentage ?? 0),
      trend: vsLastMonth != null ? `${vsLastMonth > 0 ? '+' : ''}${vsLastMonth}%` : '',
      trendDir: vsLastMonth == null ? null : vsLastMonth < 0 ? 'down' : 'up',
      canMiss: o?.can_miss ?? 0,
      thresholdStatus: o?.threshold_status ?? '',
      nearest: near
        ? { subject: near.subject_name, pct: near.attendance_percentage ?? 0 } // verbatim decimal
        : null,
      currentSemId: o?.current_semester_id ?? 0,
    },
    byCourse,
    modes,
    modeInsight: d?.mode_insight ?? '',
    weeklyTrend: (d?.weekly_trend ?? []).map((w) => Math.round(w?.attendance_percentage ?? 0)),
    requests: (d?.regularization_requests ?? []).map(mapReq),
    requestsCount: d?.regularization_requests_count ?? 0,
  };
};

export const attendanceApi = {
  /** GET /getStudentSemesters → "Sem {semester_id}" options (first item default). */
  getSemesters: (): Promise<SemesterOption[]> =>
    api.get<Envelope<SemestersDTO>>('/timetable/getStudentSemesters').then((res) =>
      (res?.data?.semesters ?? []).map((s) => ({
        id: s.semester_id,
        label: `Sem ${s.semester_id}`,
      })),
    ),

  /** GET /getStudentAttendanceDashboard?semester_id= */
  getDashboard: (semesterId: number): Promise<DashboardVM> =>
    api
      .get<Envelope<DashboardDTO>>('/timetable/getStudentAttendanceDashboard', {
        params: { semester_id: semesterId },
      })
      .then((res) => mapDashboard(res.data)),

  /** GET /getStudentClassLogs?page_number=&page_size=20 (by class). */
  getClassLogsByClass: (page: number): Promise<LogPage> =>
    api
      .get<Envelope<ClassLogsByClassDTO>>('/timetable/getStudentClassLogs', {
        params: { page_number: page, page_size: 20 },
      })
      .then((res) => ({
        items: (res?.data?.class_log ?? []).map(mapLog),
        hasMore: res?.data?.has_more ?? false,
      })),

  /** GET /getStudentClassLogs?date= (by day; next page = week_start_date − 1 day). */
  getClassLogsByDay: (date: string): Promise<LogPage> =>
    api
      .get<Envelope<ClassLogsByDayDTO>>('/timetable/getStudentClassLogs', { params: { date } })
      .then((res) => ({
        items: (res?.data?.class_log ?? []).map(mapLog),
        hasMore: res?.data?.has_more ?? false,
        weekStart: res?.data?.week_start_date,
      })),

  /** GET /getStudentClassesForDate?date= → selectable periods for the request form. */
  getClassesForDate: (date: string): Promise<ClassPeriod[]> =>
    api
      .get<Envelope<ClassesForDateDTO>>('/timetable/getStudentClassesForDate', { params: { date } })
      .then((res) =>
        (res?.data?.classes ?? []).map((c) => ({
          id: c.faculty_class_hour_id,
          label: `${time(c.start_time, c.end_time)} · ${c.subject_name}`,
        })),
      ),

  /** POST /v2/requestAttendanceChange (multipart — optional file). */
  requestAttendanceChange: (input: RequestChangeInput): Promise<unknown> => {
    const fd = new FormData();
    fd.append('date', input.dateISO);
    fd.append('applies_to', input.appliesTo);
    if (input.appliesTo === 'specific_periods')
      fd.append('faculty_class_hour_ids', input.facultyClassHourIds.join(','));
    fd.append('request_type', input.requestType);
    fd.append('comments', input.comments);
    if (input.requestType === 'other')
      fd.append('request_type_description', input.requestTypeDescription ?? '');
    if (input.attachment)
      fd.append('attachment', {
        uri: input.attachment.uri,
        name: input.attachment.name,
        type: input.attachment.mimeType,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- RN FormData file part
      } as any);
    // Content-Type undefined → RN sets multipart + boundary; identity transform stops
    // axios from JSON-serialising the FormData.
    return api.post('/timetable/v2/requestAttendanceChange', fd, {
      headers: { 'Content-Type': undefined },
      transformRequest: (d) => d,
    });
  },
};
