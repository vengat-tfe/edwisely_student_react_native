// Pure helpers — SLA math, filters, date labels. Same rules as the student web app
// (features/Grievances/utils/grievanceUtils.ts); labels follow the mobile prototype.
import { LEVEL_LABEL, MENTOR_TERM, SLA } from './data';
import type { Grievance, GrievanceFilter, GrievanceLogEntry } from './types';

export interface SlaInfo {
  over: boolean;
  kind?: 'ack' | 'resolve';
  label: string;
}

export const grievanceSla = (g: Grievance): SlaInfo | null => {
  if (g.status === 'closed' || g.status === 'resolved') return null;
  if (g.status === 'submitted' && g.ageDays > SLA.ackDays) {
    return {
      over: true,
      kind: 'ack',
      label: `Not acknowledged in ${SLA.ackDays} working days`,
    };
  }
  if (g.ageDays > SLA.resolveDays) {
    return {
      over: true,
      kind: 'resolve',
      label: `Past the ${SLA.resolveDays}-day resolution target`,
    };
  }
  return { over: false, label: `Day ${g.ageDays} of ${SLA.resolveDays}` };
};

// "Open" is the umbrella for anything the college is still working on.
export const isOpen = (g: Grievance): boolean =>
  g.status === 'submitted' || g.status === 'review' || g.status === 'info';

export const matchesFilter = (g: Grievance, f: GrievanceFilter): boolean => {
  if (f === 'all') return true;
  if (f === 'open') return isOpen(g);
  return g.status === f;
};

export const roleLabel = (e: GrievanceLogEntry, g: Grievance): string => {
  if (e.role === 'counsellor') return MENTOR_TERM;
  if (e.role === 'hod') return 'HOD';
  if (e.role === 'principal') return 'Principal';
  if (e.role === 'faculty') return g.referred?.tag ?? 'Faculty';
  return '';
};

export const formatWhen = (iso: string | null | undefined): string => {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return iso;
  const mins = Math.round((Date.now() - then) / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

export const formatDue = (iso: string | null | undefined): string => {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

export const initialsOf = (name: string | null | undefined): string => {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'CL';
  return parts
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
};

/** Display name of whoever currently holds the grievance. */
export const ownerName = (g: Grievance): string => g.handlerName ?? LEVEL_LABEL[g.level];
