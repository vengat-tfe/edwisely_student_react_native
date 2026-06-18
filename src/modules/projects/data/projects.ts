// Projects domain helpers (status/step derivations, mentor helpers, formatting)
// and a few static constants the API does not provide. Project data itself now
// comes from academicProjectsV2/* (see services/projectsApi.ts + data/adapters.ts).
import { colorForName, ORANGE, PT, ST, T, type Tone } from '../theme';
import type { MentorMode, ProjDerived, Project, Step, StepAvail } from '../types';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const prFmtDate = (iso?: string): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  let h = d.getHours();
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${d.getDate()} ${MON[d.getMonth()]} · ${h}:${String(d.getMinutes()).padStart(2, '0')} ${ap}`;
};
export const prRelDue = (iso: string): string => {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return 'no deadline';
  const diff = t - Date.now();
  const days = Math.round(diff / 864e5);
  if (Math.abs(diff) < 36e5) return 'due now';
  if (diff < 0) {
    const a = Math.abs(days) || 1;
    return `${a} day${a > 1 ? 's' : ''} ago`;
  }
  if (days === 0) return 'due today';
  if (days === 1) return 'due tomorrow';
  return `in ${days} days`;
};

// Program/section are not in the projects API — shown in the List hero as a label.
export const STUDENT = {
  program: 'B.Tech · Computer Science',
  meta: 'Semester 5 · Section A',
};

export const MENTOR_SCOPE: Record<MentorMode, { label: string; hint: string }> = {
  pool: { label: 'Mentor pool', hint: 'Claim a slot from the pool your faculty published.' },
  mapped: { label: 'Faculty-assigned', hint: 'Your faculty assigns the mentor.' },
  'student-sourced': {
    label: 'Bring your own',
    hint: 'Source your own mentor — your faculty reviews and approves it.',
  },
};

// ── derivations ──
// Driven by the API `status` key: ACTIVE → active, CLOSED → completed,
// UPCOMING → upcoming (DUE_SOON honoured if the backend sends it). Falls back to
// date logic only when no status string is present (tolerates null dates).
export const prDerive = (p: Project): ProjDerived => {
  const v = (p.apiStatus ?? '').toUpperCase();
  if (v) {
    if (v.includes('CLOS') || v.includes('COMPLET')) return 'closed';
    if (v.includes('UPCOM') || v.includes('SCHEDUL')) return 'scheduled';
    if (v.includes('DUE')) return 'due-soon';
    if (v.includes('ACTIV') || v.includes('RUN') || v.includes('OPEN') || v.includes('ONGOING'))
      return 'running';
  }
  if (p.status === 'closed') return 'closed';
  const t = p.timeline;
  const now = Date.now();
  const s = t ? new Date(t.startISO).getTime() : NaN;
  const e = t ? new Date(t.endISO).getTime() : NaN;
  if (!Number.isNaN(s) && now < s) return 'scheduled';
  if (!Number.isNaN(e) && now > e) return 'due-soon';
  return 'running';
};

export interface StatusMeta {
  label: string;
  c: string;
  s: string;
}
export const prStatusMeta = (st: ProjDerived): StatusMeta => {
  switch (st) {
    case 'running':
      return { label: 'Active', c: ST.success, s: ST.successSoft };
    case 'due-soon':
      return { label: 'Due soon', c: ST.warning, s: ST.warningSoft };
    case 'scheduled':
      return { label: 'Upcoming', c: PT.ink, s: PT.soft };
    case 'closed':
      return { label: 'Completed', c: T.muted, s: T.surfaceAlt };
  }
};

export const prStepAvail = (p: Project, steps: Step[], i: number): StepAvail => {
  const st = steps[i];
  const ms = st?.sub?.state;
  if (ms === 'graded') return 'graded';
  if (ms === 'submitted') return 'submitted';
  for (let k = 0; k < i; k++) {
    const sk = steps[k];
    if (sk?.gate && sk.sub?.state !== 'graded') return 'locked';
  }
  if (prDerive(p) === 'scheduled') return 'upcoming';
  if (i > 0) {
    const ps = steps[i - 1]?.sub?.state;
    if (ps !== 'submitted' && ps !== 'graded') return 'upcoming';
  }
  return 'open';
};

export const prOpensMsg = (p: Project, steps: Step[], i: number): string | null => {
  for (let k = 0; k < i; k++) {
    const sk = steps[k];
    if (sk?.gate && sk.sub?.state !== 'graded') {
      const g = sk.sub?.state;
      return g === 'submitted'
        ? `Opens once “${sk.title}” is graded — it’s submitted and awaiting evaluation.`
        : `Opens once “${sk.title}” is submitted and graded.`;
    }
  }
  if (prDerive(p) === 'scheduled')
    return `Opens when the project starts · ${prFmtDate(p.timeline.startISO)}`;
  if (i > 0) {
    const prev = steps[i - 1];
    const ps = prev?.sub?.state;
    if (ps !== 'submitted' && ps !== 'graded')
      return `Opens as soon as you submit “${prev?.title}”.`;
  }
  return null;
};

export interface StepMeta {
  label: string;
  c: string;
  s: string;
}
export const STEP_META: Record<StepAvail, StepMeta> = {
  graded: { label: 'Graded', c: ST.success, s: ST.successSoft },
  submitted: { label: 'Submitted', c: PT.ink, s: PT.soft },
  open: { label: 'Open', c: ST.warning, s: ST.warningSoft },
  upcoming: { label: 'Upcoming', c: T.muted, s: T.surfaceAlt },
  locked: { label: 'Locked', c: T.mutedSoft, s: T.surfaceAlt },
};

// ── mentor helpers ──
export const isGroupP = (p: Project): boolean => p.mode.kind === 'group';
export const mentorMode = (p: Project): MentorMode | null =>
  p.mentors?.enabled ? p.mentors.mode : null;
export const mentorOf = (p: Project) =>
  isGroupP(p) ? (p.myGroup?.mentor ?? null) : (p.soloMentor ?? null);
export const mentorLogOf = (p: Project) => (isGroupP(p) ? p.myGroup?.mentorLog : p.mentorLog) ?? [];
export const canSetMentor = (p: Project): boolean => {
  const md = mentorMode(p);
  return !!md && md !== 'mapped' && prDerive(p) !== 'closed' && (isGroupP(p) ? !!p.myGroup : true);
};
export const mentorAllowed = (mode: MentorMode | null): ('pool' | 'college' | 'external')[] =>
  mode === 'pool'
    ? ['pool']
    : mode === 'student-sourced'
      ? ['college', 'external']
      : ['pool', 'college', 'external'];
export const mIni = (n?: string | null): string =>
  (n ?? '')
    .replace(/^Dr\.?\s*|^Prof\.?\s*/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export const srcLabelOf = (source: string): string =>
  source === 'pool'
    ? 'From mentor pool'
    : source === 'mapped'
      ? 'Assigned by faculty'
      : source === 'college'
        ? 'College faculty'
        : source === 'external'
          ? 'External mentor'
          : 'Mentor';

export const srcToneOf = (source: string): Tone => (source === 'external' ? ORANGE : PT);

/** Deterministic avatar background color (solid) for a name. */
export const colorForNameSolid = (n = ''): string => colorForName(n).solid;
