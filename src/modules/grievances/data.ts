// Static grievance vocabulary (categories, levels, status labels) — same values as the
// student web app's features/Grievances/data.ts and the prototype's CATS / LEVEL / STATUS.
import type { IconName } from './Icons';
import type {
  GrievanceCategoryKey,
  GrievanceFilter,
  GrievanceLevel,
  GrievanceStatus,
} from './types';

export const MENTOR_TERM = 'Counsellor';

// The college sets these (Principal's SLA settings). The numbers below are only the
// defaults used until the server's values arrive; applySlaConfig overwrites them when the
// grievance config loads, before any screen that shows them renders.
export const SLA = { ackDays: 2, resolveDays: 15, autoCloseDays: 7 };

export const applySlaConfig = (sla: {
  ack_days: number;
  resolve_days: number;
  auto_close_days: number;
}): void => {
  SLA.ackDays = sla.ack_days;
  SLA.resolveDays = sla.resolve_days;
  SLA.autoCloseDays = sla.auto_close_days;
};

export const LEVELS: GrievanceLevel[] = ['counsellor', 'hod', 'principal'];

export const LEVEL_LABEL: Record<GrievanceLevel, string> = {
  counsellor: MENTOR_TERM,
  hod: 'Head of Department',
  principal: 'Principal’s office',
};

export const LEVEL_SHORT: Record<GrievanceLevel, string> = {
  counsellor: MENTOR_TERM,
  hod: 'HOD',
  principal: 'Principal',
};

export interface GrievanceCategory {
  key: GrievanceCategoryKey;
  label: string;
  hint: string;
  icon: IconName;
  sensitive?: boolean;
}

export const GRIEVANCE_CATEGORIES: GrievanceCategory[] = [
  {
    key: 'academic',
    label: 'Academics & teaching',
    hint: 'Classes, syllabus, electives, mentoring',
    icon: 'book',
  },
  {
    key: 'exam',
    label: 'Examinations & evaluation',
    hint: 'Marks, revaluation, hall tickets, results',
    icon: 'docs',
  },
  { key: 'attendance', label: 'Attendance', hint: 'Wrongly marked, condonation', icon: 'cal' },
  {
    key: 'conduct',
    label: 'Faculty / staff conduct',
    hint: 'Behaviour of a teacher or staff member',
    icon: 'user',
    sensitive: true,
  },
  {
    key: 'ragging',
    label: 'Ragging',
    hint: 'Any form of ragging, on or off campus',
    icon: 'alert',
    sensitive: true,
  },
  {
    key: 'harassment',
    label: 'Harassment / discrimination',
    hint: 'Including sexual harassment, bias',
    icon: 'shield',
    sensitive: true,
  },
  { key: 'hostel', label: 'Hostel & mess', hint: 'Rooms, food, water, wardens', icon: 'bed' },
  {
    key: 'infra',
    label: 'Infrastructure & facilities',
    hint: 'Labs, classrooms, library, Wi-Fi',
    icon: 'building',
  },
  {
    key: 'fees',
    label: 'Fees & scholarships',
    hint: 'Fee payment, refunds, scholarships',
    icon: 'wallet',
  },
  {
    key: 'admin',
    label: 'Certificates & administration',
    hint: 'Bonafide, transcripts, ID card',
    icon: 'edit',
  },
  { key: 'transport', label: 'Transport', hint: 'College bus routes and timings', icon: 'bus' },
  { key: 'other', label: 'Something else', hint: 'Anything not listed here', icon: 'help' },
];

const OTHER_CATEGORY: GrievanceCategory = {
  key: 'other',
  label: 'Something else',
  hint: 'Anything not listed here',
  icon: 'help',
};

export const categoryOf = (key: GrievanceCategoryKey): GrievanceCategory =>
  GRIEVANCE_CATEGORIES.find((c) => c.key === key) ?? OTHER_CATEGORY;

/** Pill tone per status — the prototype's STATUS map (new / warn / primary / resolved / closed). */
export type PillTone =
  | 'new'
  | 'warn'
  | 'primary'
  | 'resolved'
  | 'closed'
  | 'accent'
  | 'soft'
  | 'danger';

export const STATUS_META: Record<GrievanceStatus, { label: string; tone: PillTone }> = {
  submitted: { label: 'Submitted', tone: 'new' },
  review: { label: 'Under review', tone: 'warn' },
  info: { label: 'Needs your reply', tone: 'primary' },
  resolved: { label: 'Resolved · confirm', tone: 'resolved' },
  closed: { label: 'Closed', tone: 'closed' },
};

export const FILTERS: { key: GrievanceFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'submitted', label: 'Submitted' },
  { key: 'review', label: 'Under review' },
  { key: 'resolved', label: 'Resolved' },
  { key: 'closed', label: 'Closed' },
];
