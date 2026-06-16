// Fake Attendance data — transcribed 1:1 from the prototype (NO API yet).
// Aligned with the API doc where possible; gaps are listed in MISSING below.
import type { RegRequest, Semester } from '../types';

const ATT_SUMMARY = {
  overall: 86,
  present: 124,
  total: 144,
  threshold: 75,
  thisMonth: 91,
  trend: '+2%',
};

export const ATT_SEMS: Semester[] = [
  {
    sem: 'Sem 5',
    short: 'Sem 5',
    current: true,
    summary: ATT_SUMMARY,
    byCourse: [
      { code: 'CS501', name: 'Operating Systems', pct: 92, present: 23, total: 25, tone: 'orange' },
      { code: 'CS502', name: 'Database Systems', pct: 78, present: 18, total: 23, tone: 'teal' },
      {
        code: 'CS503',
        name: 'Computer Networks',
        pct: 74,
        present: 17,
        total: 23,
        tone: 'orange',
        low: true,
      },
      { code: 'CS504', name: 'Data Structures', pct: 96, present: 24, total: 25, tone: 'teal' },
      {
        code: 'MA501',
        name: 'Probability & Stats',
        pct: 88,
        present: 22,
        total: 25,
        tone: 'orange',
      },
      { code: 'HS501', name: 'Technical Writing', pct: 87, present: 20, total: 23, tone: 'teal' },
    ],
    modes: [
      { mode: 'Lecture', count: 78, pct: 54, icon: 'user', tone: 'orange' },
      { mode: 'Lab', count: 34, pct: 24, icon: 'code', tone: 'teal' },
      { mode: 'Tutorial', count: 20, pct: 14, icon: 'edit', tone: 'orange' },
      { mode: 'Online', count: 12, pct: 8, icon: 'play', tone: 'teal' },
    ],
    trend: [82, 88, 79, 90, 84, 91],
    log: [
      {
        id: 'a1',
        date: 'Today',
        time: '10:00',
        course: 'Operating Systems',
        code: 'CS501',
        mode: 'Lecture',
        faculty: 'Dr. Rao',
        topics: ['Page replacement', 'LRU & FIFO'],
        status: 'present',
        tone: 'orange',
      },
      {
        id: 'a2',
        date: 'Today',
        time: '11:00',
        course: 'Database Systems',
        code: 'CS502',
        mode: 'Lab',
        faculty: 'Dr. Iyer',
        topics: ['SQL joins lab', 'Subqueries'],
        status: 'present',
        tone: 'teal',
      },
      {
        id: 'a3',
        date: 'Yesterday',
        time: '09:00',
        course: 'Computer Networks',
        code: 'CS503',
        mode: 'Lecture',
        faculty: 'Dr. Nair',
        topics: ['TCP congestion control'],
        status: 'absent',
        tone: 'orange',
      },
      {
        id: 'a4',
        date: 'Yesterday',
        time: '14:00',
        course: 'Data Structures',
        code: 'CS504',
        mode: 'Tutorial',
        faculty: 'Dr. Rao',
        topics: ['AVL rotations', 'Problem set 4'],
        status: 'present',
        tone: 'teal',
      },
      {
        id: 'a5',
        date: 'Mon, 12 May',
        time: '10:00',
        course: 'Operating Systems',
        code: 'CS501',
        mode: 'Lecture',
        faculty: 'Dr. Rao',
        topics: ['Paging basics', 'TLB'],
        status: 'present',
        tone: 'orange',
      },
      {
        id: 'a6',
        date: 'Mon, 12 May',
        time: '15:00',
        course: 'Probability & Stats',
        code: 'MA501',
        mode: 'Online',
        faculty: 'Dr. Menon',
        topics: ['Bayes theorem'],
        status: 'present',
        tone: 'orange',
      },
      {
        id: 'a7',
        date: 'Fri, 9 May',
        time: '11:00',
        course: 'Computer Networks',
        code: 'CS503',
        mode: 'Lab',
        faculty: 'Dr. Nair',
        topics: ['Socket programming lab'],
        status: 'absent',
        tone: 'orange',
      },
      {
        id: 'a8',
        date: 'Fri, 9 May',
        time: '14:00',
        course: 'Technical Writing',
        code: 'HS501',
        mode: 'Tutorial',
        faculty: 'Dr. Pillai',
        topics: ['Report structure'],
        status: 'present',
        tone: 'teal',
      },
    ],
  },
  {
    sem: 'Sem 4',
    short: 'Sem 4',
    final: true,
    summary: { overall: 91, present: 206, total: 226, threshold: 75, thisMonth: 91, trend: '+1%' },
    byCourse: [
      {
        code: 'CS401',
        name: 'Design & Analysis of Algorithms',
        pct: 94,
        present: 47,
        total: 50,
        tone: 'orange',
      },
      { code: 'CS402', name: 'Microprocessors', pct: 88, present: 40, total: 45, tone: 'teal' },
      {
        code: 'CS403',
        name: 'Theory of Computation',
        pct: 90,
        present: 45,
        total: 50,
        tone: 'orange',
      },
      {
        code: 'CS404',
        name: 'Software Engineering',
        pct: 93,
        present: 42,
        total: 45,
        tone: 'teal',
      },
      {
        code: 'MA401',
        name: 'Discrete Mathematics',
        pct: 89,
        present: 32,
        total: 36,
        tone: 'orange',
      },
    ],
    modes: [
      { mode: 'Lecture', count: 120, pct: 53, icon: 'user', tone: 'orange' },
      { mode: 'Lab', count: 52, pct: 23, icon: 'code', tone: 'teal' },
      { mode: 'Tutorial', count: 34, pct: 15, icon: 'edit', tone: 'orange' },
      { mode: 'Online', count: 20, pct: 9, icon: 'play', tone: 'teal' },
    ],
    trend: [88, 92, 90, 93, 91, 92],
    log: [],
  },
  {
    sem: 'Sem 3',
    short: 'Sem 3',
    final: true,
    summary: { overall: 85, present: 188, total: 221, threshold: 75, thisMonth: 85, trend: '-2%' },
    byCourse: [
      {
        code: 'CS301',
        name: 'Object-Oriented Programming',
        pct: 90,
        present: 45,
        total: 50,
        tone: 'teal',
      },
      {
        code: 'CS302',
        name: 'Digital Logic Design',
        pct: 80,
        present: 36,
        total: 45,
        tone: 'orange',
      },
      {
        code: 'CS303',
        name: 'Computer Architecture',
        pct: 86,
        present: 43,
        total: 50,
        tone: 'teal',
      },
      { code: 'MA301', name: 'Linear Algebra', pct: 88, present: 40, total: 45, tone: 'orange' },
      {
        code: 'HS301',
        name: 'Economics for Engineers',
        pct: 74,
        present: 24,
        total: 31,
        tone: 'orange',
        low: true,
      },
    ],
    modes: [
      { mode: 'Lecture', count: 128, pct: 58, icon: 'user', tone: 'orange' },
      { mode: 'Lab', count: 44, pct: 20, icon: 'code', tone: 'teal' },
      { mode: 'Tutorial', count: 30, pct: 14, icon: 'edit', tone: 'orange' },
      { mode: 'Online', count: 19, pct: 8, icon: 'play', tone: 'teal' },
    ],
    trend: [84, 80, 88, 83, 86, 85],
    log: [],
  },
];

export const ATT_REGUL: RegRequest[] = [
  {
    id: 'rg1',
    date: 'Mon, 12 May',
    periods: [],
    type: 'OD',
    reason: 'Represented the college at the inter-university hackathon (SIH regional round).',
    doc: 'OD_letter_hackathon.pdf',
    status: 'Approved',
    submitted: '5 days ago',
    note: 'Approved by Dr. Rao — OD letter verified.',
  },
  {
    id: 'rg2',
    date: 'Fri, 9 May',
    periods: ['11:00 · Computer Networks'],
    type: 'Present',
    reason:
      'Down with viral fever; marked absent for the Computer Networks lab. Medical certificate attached.',
    doc: 'medical_certificate.pdf',
    status: 'Pending',
    submitted: '2 days ago',
    note: null,
  },
  {
    id: 'rg3',
    date: 'Wed, 7 May',
    periods: ['10:00 · Operating Systems'],
    type: 'Late entry',
    reason: 'Bus breakdown — reached 15 minutes late for the OS lecture and was marked absent.',
    doc: null,
    status: 'Rejected',
    submitted: '1 week ago',
    note: 'Rejected — no supporting document; please re-raise with proof.',
  },
];

// Weekly timetable (weekday 0=Sun … 6=Sat) → the periods that meet that day.
// Used to populate "specific periods" in the request modal. With the real API this
// comes from GET /timetable/getStudentClassesForDate?date=YYYY-MM-DD.
const TIMETABLE: Record<number, { time: string; course: string }[]> = {
  1: [
    { time: '09:00', course: 'Operating Systems' },
    { time: '10:00', course: 'Data Structures' },
    { time: '11:00', course: 'Computer Networks' },
    { time: '14:00', course: 'Probability & Stats' },
  ],
  2: [
    { time: '09:00', course: 'Database Systems' },
    { time: '10:00', course: 'Operating Systems' },
    { time: '11:00', course: 'Technical Writing' },
    { time: '14:00', course: 'Data Structures' },
  ],
  3: [
    { time: '09:00', course: 'Computer Networks' },
    { time: '10:00', course: 'Probability & Stats' },
    { time: '11:00', course: 'Operating Systems' },
    { time: '14:00', course: 'Database Systems' },
  ],
  4: [
    { time: '09:00', course: 'Data Structures' },
    { time: '10:00', course: 'Technical Writing' },
    { time: '11:00', course: 'Database Systems' },
    { time: '14:00', course: 'Computer Networks' },
  ],
  5: [
    { time: '09:00', course: 'Operating Systems' },
    { time: '10:00', course: 'Computer Networks' },
    { time: '11:00', course: 'Data Structures' },
    { time: '14:00', course: 'Probability & Stats' },
  ],
  6: [
    { time: '09:00', course: 'Technical Writing' },
    { time: '10:00', course: 'Database Systems' },
  ],
  0: [],
};

export const REG_WINDOW = 15; // regularization allowed within the last N days
const WDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const toISO = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromISO = (s: string): Date => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
};
export const fmtDateLabel = (d: Date): string =>
  `${WDAYS[d.getDay()]}, ${d.getDate()} ${MONS[d.getMonth()]}`;
export const periodsForISO = (iso: string): string[] => {
  if (!iso) return [];
  return (TIMETABLE[fromISO(iso).getDay()] ?? []).map((p) => `${p.time} · ${p.course}`);
};
