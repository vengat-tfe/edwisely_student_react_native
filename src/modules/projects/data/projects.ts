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
  if (Math.abs(diff) < 36e5) return 'due now';
  // Overdue: report HOURS under a day so a checkpoint due a few hours ago isn't shown
  // as "1 day ago" (the old `Math.round(diff/day)` rounded −6h to 0 days, then the
  // `|| 1` floor forced "1 day ago"). Only roll up to days once it's ≥ 24h overdue.
  if (diff < 0) {
    const hours = Math.abs(diff) / 36e5;
    if (hours < 24) {
      const h = Math.max(1, Math.round(hours));
      return `${h} hour${h > 1 ? 's' : ''} ago`;
    }
    const d = Math.round(hours / 24);
    return `${d} day${d > 1 ? 's' : ''} ago`;
  }
  const days = Math.round(diff / 864e5);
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
// UPCOMING → upcoming (DUE_SOON honoured if the backend sends it), BUT a project whose
// start time hasn't arrived yet is always treated as upcoming — even if the API already
// marked it ACTIVE — so students can never submit before it opens. Falls back to pure
// date logic when no status string is present (tolerates null dates).
export const prDerive = (p: Project): ProjDerived => {
  const v = (p.apiStatus ?? '').toUpperCase();
  // Closed/completed always wins.
  if (v.includes('CLOS') || v.includes('COMPLET')) return 'closed';
  if (p.status === 'closed') return 'closed';

  const t = p.timeline;
  const now = Date.now();
  const s = t ? new Date(t.startISO).getTime() : NaN;
  const e = t ? new Date(t.endISO).getTime() : NaN;
  // Effective deadline = end_time + late-buffer days (buffer 0 → the end_time itself).
  // e.g. end 2026-07-01 17:00 + late_buffer 2 → 2026-07-03 17:00.
  const refinedEnd = Number.isNaN(e) ? NaN : e + (t?.bufferDays ?? 0) * 864e5;

  // Not started yet → upcoming. This overrides an early ACTIVE from the backend: the
  // project (and its checkpoints) must not become submittable before the start time.
  if (!Number.isNaN(s) && now < s) return 'scheduled';

  // Past the buffered deadline → closed, even if the backend still reports ACTIVE. This
  // moves a finished project to "Completed" and blocks any further submission.
  if (!Number.isNaN(refinedEnd) && now > refinedEnd) return 'closed';

  if (v.includes('UPCOM') || v.includes('SCHEDUL')) return 'scheduled';
  if (v.includes('DUE')) return 'due-soon';
  // Past the nominal end but still inside the buffer → due-soon (late window still open).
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

/** A checkpoint's effective submission deadline = its OWN due_date + the project's
 *  late-buffer days (buffer 0 → the due_date itself). e.g. due 2 Jul 16:35 with buffer 2
 *  → 4 Jul 16:35. NaN when the checkpoint has no valid due date (→ treated as no deadline). */
export const prStepDeadline = (p: Project, step: Step): number => {
  const due = new Date(step.dueISO).getTime();
  if (Number.isNaN(due)) return NaN;
  return due + Math.max(0, p.timeline?.bufferDays ?? 0) * 864e5;
};

/** True once a checkpoint can no longer be submitted because its OWN window
 *  (due_date + late-buffer) has elapsed — independent of the project-level window. */
export const prStepClosed = (p: Project, step: Step): boolean => {
  const dl = prStepDeadline(p, step);
  return !Number.isNaN(dl) && Date.now() > dl;
};

export const prStepAvail = (p: Project, steps: Step[], i: number): StepAvail => {
  const st = steps[i];
  const ms = st?.sub?.state;
  if (ms === 'graded') return 'graded';
  if (ms === 'submitted') return 'submitted';
  // Whole project closed (past its buffered end_time, or API CLOSED) → no more submission.
  if (prDerive(p) === 'closed') return 'closed';
  // This checkpoint's OWN window has elapsed → closed, even while the project is still
  // active. Window = due_date + late-buffer days (buffer 0 → the due_date itself). e.g.
  // Check 1 due 2 Jul 16:35 with buffer 0 is submittable only until 16:35.
  if (st && prStepClosed(p, st)) return 'closed';
  // A GATED earlier checkpoint blocks this one. If that gated checkpoint's own window has
  // ALSO elapsed without a submission, its gate can never be satisfied → every checkpoint
  // after it is permanently closed too. Otherwise this one is only locked until the gated
  // checkpoint is submitted & graded.
  for (let k = 0; k < i; k++) {
    const sk = steps[k];
    if (sk?.gate && sk.sub?.state !== 'graded') {
      if (sk.sub?.state !== 'submitted' && prStepClosed(p, sk)) return 'closed';
      return 'locked';
    }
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

/** Why a checkpoint is 'closed' (shown in place of the submit button). Mirrors the
 *  precedence in prStepAvail: whole-project close → this checkpoint's own window elapsed
 *  → a gated earlier checkpoint that closed without a submission. */
export const prClosedMsg = (p: Project, steps: Step[], i: number): string => {
  if (prDerive(p) === 'closed')
    return 'This project has closed — submissions are no longer accepted.';
  const st = steps[i];
  if (st && prStepClosed(p, st)) {
    const buf = p.timeline?.bufferDays ?? 0;
    return buf > 0
      ? `Submission window closed — this checkpoint was due ${prFmtDate(st.dueISO)} with a ${buf}-day late buffer.`
      : `Submission window closed — this checkpoint was due ${prFmtDate(st.dueISO)}.`;
  }
  for (let k = 0; k < i; k++) {
    const sk = steps[k];
    if (
      sk?.gate &&
      sk.sub?.state !== 'graded' &&
      sk.sub?.state !== 'submitted' &&
      prStepClosed(p, sk)
    )
      return `Locked — the gated checkpoint “${sk.title}” closed without a submission, so the later checkpoints can no longer be submitted.`;
  }
  return 'Submission is no longer allowed for this checkpoint.';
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
  closed: { label: 'Closed', c: T.muted, s: T.surfaceAlt },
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
