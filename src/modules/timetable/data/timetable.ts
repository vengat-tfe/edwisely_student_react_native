// Fake Weekly Timetable data — transcribed 1:1 from the prototype (NO API yet).
import type { ClassItem, WeekTimetable } from '../types';

export const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const o = (s: string, e: string, subj: string, room: string): ClassItem => ({
  s,
  e,
  subj,
  room,
  tone: 'orange',
});
const t = (s: string, e: string, subj: string, room: string): ClassItem => ({
  s,
  e,
  subj,
  room,
  tone: 'teal',
});

export const WEEK_TIMETABLE: WeekTimetable = {
  Mon: [
    o('09:00', '09:50', 'Operating Systems', 'R204'),
    t('10:00', '10:50', 'Maths · Probability', 'R110'),
    o('14:00', '15:40', 'OS Lab', 'Lab 1'),
  ],
  Tue: [
    o('09:00', '09:50', 'Computer Networks', 'R110'),
    t('11:00', '11:50', 'Data Structures', 'R204'),
    o('12:00', '12:50', 'Technical Writing', 'R301'),
  ],
  Wed: [t('10:00', '10:50', 'Database Systems', 'R204'), o('11:00', '12:40', 'DBMS Lab', 'Lab 3')],
  Thu: [
    t('09:00', '09:50', 'Data Structures', 'R204'),
    o('10:00', '10:50', 'Operating Systems', 'R204'),
    t('14:00', '14:50', 'Computer Networks', 'R110'),
  ],
  Fri: [
    t('09:00', '09:50', 'Data Structures', 'R204'),
    o('10:00', '10:50', 'Operating Systems', 'R204 · Live'),
    t('12:00', '12:50', 'Database Systems', 'Lab 3'),
    o('14:00', '14:50', 'Computer Networks', 'R110'),
  ],
  Sat: [t('10:00', '11:40', 'Project mentoring', 'R401')],
};

export const TODAY = 'Fri';
