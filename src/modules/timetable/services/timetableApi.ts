// Weekly Timetable endpoint. Lives on the DEFAULT host (studenthackathon.edwisely
// .com/timetable) — same backend as auth — so we use the shared `api` directly
// (it injects the Bearer token + throws on in-body error status). One endpoint:
//   • no params      → current week
//   • start_date+end → that week (Monday → Saturday)
// DTO→view-model mapping (incl. grouping lectures into period slots) happens here
// so the screen stays thin. Mappers are null-safe (they run inside the query
// promise — a raw throw would surface only as "errors.unknown").
import { api } from '@core/api';

import type { ToneKey } from '../theme';
import type {
  DayVM,
  Lecture,
  LectureDTO,
  PeriodSlot,
  TimetableDayDTO,
  TimetableEnvelope,
} from '../types';

const pad = (n: number): string => String(n).padStart(2, '0');
const iso = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const startOfDay = (d: Date): Date => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
const addDays = (d: Date, n: number): Date => {
  const x = new Date(d);
  x.setDate(d.getDate() + n);
  return x;
};
/** Monday=0 … Sunday=6 */
const monDow = (d: Date): number => (d.getDay() + 6) % 7;

/** Monday + Saturday (YYYY-MM-DD) for a week offset (0 = this week, −1 = prev).
 * Exported so useTimetable can request the same range for mentoring events. */
export const weekRange = (week: number): { start_date: string; end_date: string } => {
  const today = startOfDay(new Date());
  const monday = addDays(today, -monDow(today) + week * 7);
  return { start_date: iso(monday), end_date: iso(addDays(monday, 5)) };
};

const titleCase = (s: string): string =>
  s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '';

// Tone is not in the API — assign orange/teal stably per subject (same subject →
// same colour) so it reads like the prototype.
const TONES: ToneKey[] = ['orange', 'teal'];
const toneForSubject = (subj: string): ToneKey => {
  let h = 0;
  for (let i = 0; i < subj.length; i += 1) h = (h * 31 + subj.charCodeAt(i)) | 0;
  return TONES[Math.abs(h) % TONES.length] ?? 'orange';
};

const hhmm = (h: number, m: number): string => `${pad(h)}:${pad(m)}`;
const minsOf = (h: number, m: number): number => h * 60 + m;

const mapLecture = (l: LectureDTO): Lecture => {
  const subj = l?.subject ?? '';
  return {
    s: hhmm(l?.lecture_start_hour ?? 0, l?.lecture_start_minute ?? 0),
    e: hhmm(l?.lecture_end_hour ?? 0, l?.lecture_end_minute ?? 0),
    subj,
    room: l?.room_number ?? null,
    durationMin: l?.lecture_duration ?? 0,
    live: l?.is_active === 1,
    tone: toneForSubject(subj),
    facultyNames: (l?.faculty_names ?? []).filter((n): n is string => !!n),
    subjectCode: l?.subject_code ?? null,
    department: l?.department ?? null,
    departmentFull: l?.department_full_name ?? null,
    section: l?.section ?? null,
    materials: (l?.materials ?? [])
      .filter((m) => m?.url)
      .map((m) => ({ url: m.url, name: m.name ?? 'Material', modifiedAt: m.modified_at ?? '' })),
    // Attendance shows only once marked (is_attendance_submitted === 1); then EXACTLY
    // student_status 1 = present, 0 = absent. Any other value (or not submitted) → no status.
    attendance:
      l?.is_attendance_submitted === 1
        ? l?.student_status === 1
          ? 'present'
          : l?.student_status === 0
            ? 'absent'
            : null
        : null,
  };
};

/** Group a day's lectures by time slot (same start+end) → one step per slot,
 *  preserving start-time order; a slot can hold 2+ stacked cards. */
const toSlots = (lectures: LectureDTO[]): PeriodSlot[] => {
  const sorted = [...(lectures ?? [])].sort(
    (a, b) =>
      minsOf(a?.lecture_start_hour ?? 0, a?.lecture_start_minute ?? 0) -
      minsOf(b?.lecture_start_hour ?? 0, b?.lecture_start_minute ?? 0),
  );
  const map = new Map<string, PeriodSlot>();
  const order: string[] = [];
  for (const dto of sorted) {
    const lec = mapLecture(dto);
    const key = `${lec.s}|${lec.e}`;
    let slot = map.get(key);
    if (!slot) {
      slot = { s: lec.s, e: lec.e, live: false, tone: lec.tone, lectures: [] };
      map.set(key, slot);
      order.push(key);
    }
    slot.lectures.push(lec);
    if (lec.live) slot.live = true;
  }
  return order.map((k) => map.get(k)).filter((s): s is PeriodSlot => !!s);
};

const mapDay = (d: TimetableDayDTO): DayVM => {
  const [y, m, dd] = (d?.date ?? '').split('-').map(Number);
  const js = new Date(y ?? 1970, (m ?? 1) - 1, dd ?? 1);
  const label = titleCase(d?.day ?? '');
  return {
    code: label.slice(0, 3),
    label,
    date: d?.date ?? '',
    dateNum: dd ?? js.getDate(),
    jsDate: js.getTime(),
    isActive: d?.is_active_day === 1,
    isHoliday: d?.is_holiday === 1,
    displayText: d?.display_text ?? '',
    classCount: (d?.lecture_hours ?? []).length,
    slots: toSlots(d?.lecture_hours ?? []),
    meetings: [],
  };
};

export const timetableApi = {
  /** GET /timetable/getTimetable — current week (no params) or a dated week. */
  getTimetable: (week: number): Promise<DayVM[]> => {
    const config = week === 0 ? undefined : { params: weekRange(week) };
    return api.get<TimetableEnvelope>('/timetable/getTimetable', config).then((res) =>
      (res?.data ?? [])
        .map(mapDay)
        .filter((d) => d.code !== 'Sun') // 6-day Mon–Sat layout (matches the prototype)
        .sort((a, b) => a.jsDate - b.jsDate),
    );
  },
};
