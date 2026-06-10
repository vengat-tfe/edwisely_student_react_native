// Fake Projects data — transcribed 1:1 from the prototype (NO API yet). Dates are
// computed live relative to "now" so the flow always has active/closed/upcoming.
import { colorForName, ORANGE, PT, ST, T, type Tone } from '../theme';
import type {
  Classmate,
  FacultyDir,
  MentorMode,
  MentorPoolItem,
  ProjDerived,
  Project,
  Step,
  StepAvail,
} from '../types';

// ── live date helpers ──
const _now = new Date();
const _Y = _now.getFullYear();
const _M = _now.getMonth();
const _D = _now.getDate();
const at = (d: number, h = 23, mn = 59): string => new Date(_Y, _M, _D + d, h, mn, 0).toISOString();
const ago = (d: number, h = 9, mn = 0): string => new Date(_Y, _M, _D - d, h, mn, 0).toISOString();

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const prFmtDate = (iso?: string): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  let h = d.getHours();
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${d.getDate()} ${MON[d.getMonth()]} · ${h}:${String(d.getMinutes()).padStart(2, '0')} ${ap}`;
};
export const prRelDue = (iso: string): string => {
  const diff = new Date(iso).getTime() - Date.now();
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

export const STUDENT = {
  name: 'Aarav Menon',
  program: 'B.Tech · Computer Science',
  meta: 'Semester 5 · Section A',
};

export const PR_CLASSMATES: Classmate[] = [
  { name: 'Aarav Sharma', av: 'AS' },
  { name: 'Diya Nair', av: 'DN' },
  { name: 'Karan Mehta', av: 'KM' },
  { name: 'Isha Rao', av: 'IR' },
  { name: 'Vikram Tej', av: 'VT' },
  { name: 'Nisha Kumar', av: 'NK' },
  { name: 'Rohan Das', av: 'RD' },
  { name: 'Ananya Pillai', av: 'AP' },
  { name: 'Sourav Ghosh', av: 'SG' },
  { name: 'Meera Joshi', av: 'MJ' },
  { name: 'Tanvi Shah', av: 'TS' },
  { name: 'Aditya Verma', av: 'AV' },
];

export const MENTOR_POOL: MentorPoolItem[] = [
  {
    id: 'mp-1',
    name: 'Dr. Anita Kapoor',
    role: 'Associate Professor',
    dept: 'CSE',
    email: 'anita.kapoor@sastra.edu',
    capacity: 5,
    taken: 3,
  },
  {
    id: 'mp-2',
    name: 'Prof. R. Iyer',
    role: 'Professor',
    dept: 'CSE',
    email: 'r.iyer@sastra.edu',
    capacity: 4,
    taken: 4,
  },
  {
    id: 'mp-3',
    name: 'Dr. S. Mehta',
    role: 'Assistant Professor',
    dept: 'CSE',
    email: 's.mehta@sastra.edu',
    capacity: 6,
    taken: 2,
  },
  {
    id: 'mp-4',
    name: 'Dr. Lakshmi N.',
    role: 'Associate Professor',
    dept: 'IT',
    email: 'lakshmi.n@sastra.edu',
    capacity: 5,
    taken: 5,
  },
  {
    id: 'mp-5',
    name: 'Dr. P. Venkat',
    role: 'Professor',
    dept: 'ECE',
    email: 'p.venkat@sastra.edu',
    capacity: 4,
    taken: 1,
  },
];

export const FACULTY_DIR: FacultyDir[] = [
  {
    id: 'f-1',
    name: 'Dr. Anita Kapoor',
    role: 'Associate Professor',
    dept: 'CSE',
    email: 'anita.kapoor@sastra.edu',
  },
  { id: 'f-2', name: 'Prof. R. Iyer', role: 'Professor', dept: 'CSE', email: 'r.iyer@sastra.edu' },
  {
    id: 'f-3',
    name: 'Dr. Meera Rao',
    role: 'Professor',
    dept: 'CSE',
    email: 'meera.rao@sastra.edu',
  },
  {
    id: 'f-4',
    name: 'Dr. K. Subramanian',
    role: 'Professor',
    dept: 'CSE',
    email: 'k.subramanian@sastra.edu',
  },
  {
    id: 'f-5',
    name: 'Dr. Nandini R.',
    role: 'Assistant Professor',
    dept: 'IT',
    email: 'nandini.r@sastra.edu',
  },
  {
    id: 'f-6',
    name: 'Dr. Arjun Das',
    role: 'Associate Professor',
    dept: 'ECE',
    email: 'arjun.das@sastra.edu',
  },
  {
    id: 'f-7',
    name: 'Dr. P. Venkat',
    role: 'Professor',
    dept: 'ECE',
    email: 'p.venkat@sastra.edu',
  },
  {
    id: 'f-8',
    name: 'Dr. Reena Thomas',
    role: 'Professor',
    dept: 'Mathematics',
    email: 'reena.thomas@sastra.edu',
  },
];

export const MENTOR_SCOPE: Record<MentorMode, { label: string; hint: string }> = {
  pool: { label: 'Mentor pool', hint: 'Claim a slot from the pool your faculty published.' },
  mapped: { label: 'Faculty-assigned', hint: 'Your faculty assigns the mentor.' },
  'student-sourced': {
    label: 'Bring your own',
    hint: 'Source your own mentor — your faculty reviews and approves it.',
  },
};

export const buildProjects = (): Project[] => [
  {
    id: 'p1',
    subject: 'Programming in C',
    from: 'Dr. Meera Rao',
    mode: { kind: 'individual' },
    evaluators: ['Dr. Meera Rao'],
    mentors: { enabled: true, mode: 'student-sourced' },
    title: 'Build a CLI todo manager in C',
    description:
      'Build a command-line todo manager in C that persists tasks to a flat file. Practise pointers, file I/O, and basic memory management.',
    instructions:
      'Standard library only — no external dependencies. Submissions that don’t compile on the lab machines are returned for resubmission within the buffer window.',
    timeline: { startISO: ago(5), endISO: at(7), bufferDays: 2, penaltyPctPerDay: 10 },
    steps: [
      {
        id: 's1',
        title: 'Design proposal',
        gate: true,
        description:
          'A 1-page document outlining your data model, the file format for persistence, and a sketch of the CLI interface.',
        dueISO: ago(2),
        formats: ['pdf', 'md', 'txt'],
        maxFiles: 1,
        maxMB: 5,
        maxMarks: 15,
        rubric: [
          {
            id: 'r1',
            criterion: 'Clarity of data model',
            weight: 40,
            descriptors: ['Vague structs', 'Some structs', 'Complete + invariants'],
          },
          {
            id: 'r2',
            criterion: 'CLI interface design',
            weight: 30,
            descriptors: ['Unclear', 'Commands listed', 'Commands + examples'],
          },
          {
            id: 'r3',
            criterion: 'Persistence approach',
            weight: 30,
            descriptors: ['Not addressed', 'Format mentioned', 'Format + edge cases'],
          },
        ],
        sub: {
          state: 'graded',
          files: [{ name: 'proposal.pdf', size: '1.2 MB' }],
          submittedAt: '6 days ago',
          late: false,
          marks: 13,
          rubricScores: { r1: 2, r2: 2, r3: 1 },
          feedback:
            'Strong data model and clear command set. The persistence section needed one more line on how you handle a corrupt file — otherwise excellent.',
          text: 'Data model — the core entity is a Task with id, title, done flag, and timestamp; tasks live in a growable array. File format is line-oriented and tab-separated; corrupt lines are skipped with a warning. The CLI supports add, list, done, and del, and writes back to disk on every mutating command.',
        },
      },
      {
        id: 's2',
        title: 'Working prototype',
        gate: false,
        description:
          'A runnable build supporting add, list, mark-done and delete. Must persist between runs.',
        dueISO: at(2),
        formats: ['zip', 'tar', 'gz'],
        maxFiles: 1,
        maxMB: 25,
        maxMarks: 35,
        rubric: [
          {
            id: 'r1',
            criterion: 'Compiles cleanly',
            weight: 25,
            descriptors: ['Errors', 'Warnings only', 'Clean'],
          },
          {
            id: 'r2',
            criterion: 'Required commands',
            weight: 35,
            descriptors: ['Missing', 'Partial', 'Complete'],
          },
          {
            id: 'r3',
            criterion: 'Persistence works',
            weight: 25,
            descriptors: ['Broken', 'Partial', 'Reliable'],
          },
          {
            id: 'r4',
            criterion: 'Code style',
            weight: 15,
            descriptors: ['Inconsistent', 'Acceptable', 'Clean + commented'],
          },
        ],
      },
      {
        id: 's3',
        title: 'Final submission with tests',
        gate: false,
        description:
          'Final build with a test script demonstrating persistence and edge cases, plus a short README.',
        dueISO: at(7),
        formats: ['zip', 'tar'],
        maxFiles: 1,
        maxMB: 25,
        maxMarks: 50,
        rubric: [
          {
            id: 'r1',
            criterion: 'Test coverage',
            weight: 30,
            descriptors: ['Minimal', 'Basic', 'Comprehensive'],
          },
          {
            id: 'r2',
            criterion: 'Edge cases',
            weight: 25,
            descriptors: ['Crashes', 'Some handled', 'Robust'],
          },
          {
            id: 'r3',
            criterion: 'README quality',
            weight: 15,
            descriptors: ['Missing', 'Brief', 'Thorough'],
          },
          {
            id: 'r4',
            criterion: 'Overall code quality',
            weight: 30,
            descriptors: ['Hard to read', 'OK', 'Excellent'],
          },
        ],
      },
    ],
  },
  {
    id: 'p2',
    subject: 'Data Structures',
    from: 'Dr. Meera Rao',
    evaluators: ['Dr. Meera Rao'],
    mode: { kind: 'group', formation: 'student-formed', groupSize: { min: 2, max: 3 } },
    myGroup: null,
    mentors: { enabled: true, mode: 'pool' },
    formationDeadlineISO: at(2),
    pendingInvite: {
      from: 'Karan Mehta',
      fromAv: 'KM',
      members: [
        { name: 'Karan Mehta', av: 'KM' },
        { name: 'Isha Rao', av: 'IR' },
      ],
    },
    title: 'Recursion problem set · graded portfolio',
    description:
      'A portfolio of five recursion problems with worked solutions. Each needs a written explanation, a worked example, and tested code.',
    instructions:
      'Use the template in materials. Solutions in Python or C — pick one and use it across all five.',
    timeline: { startISO: ago(1), endISO: at(11), bufferDays: 1, penaltyPctPerDay: 15 },
    steps: [
      {
        id: 's1',
        title: 'Group formation + topic split',
        gate: true,
        description: 'Form a group of 2–3 and split the five problems. Submit a 1-page plan.',
        dueISO: at(1),
        formats: ['pdf', 'md'],
        maxFiles: 1,
        maxMB: 3,
        maxMarks: 10,
        rubric: [
          {
            id: 'r1',
            criterion: 'Group composition + roles',
            weight: 50,
            descriptors: ['Unclear', 'OK', 'Clearly split'],
          },
          {
            id: 'r2',
            criterion: 'Plan + timeline',
            weight: 50,
            descriptors: ['Missing', 'Vague', 'Concrete'],
          },
        ],
      },
      {
        id: 's2',
        title: 'Five worked solutions',
        gate: false,
        description:
          'All five solutions with explanations, examples and code. One PDF plus one code archive.',
        dueISO: at(11),
        formats: ['pdf', 'zip'],
        maxFiles: 2,
        maxMB: 20,
        maxMarks: 90,
        rubric: [
          {
            id: 'r1',
            criterion: 'Correctness',
            weight: 40,
            descriptors: ['Wrong', 'Mostly right', 'All correct'],
          },
          {
            id: 'r2',
            criterion: 'Explanations',
            weight: 30,
            descriptors: ['Hard to follow', 'OK', 'Clear + rigorous'],
          },
          {
            id: 'r3',
            criterion: 'Code clarity + tests',
            weight: 20,
            descriptors: ['Messy', 'Acceptable', 'Clean'],
          },
          {
            id: 'r4',
            criterion: 'Contribution balance',
            weight: 10,
            descriptors: ['Imbalanced', 'OK', 'Even'],
          },
        ],
      },
    ],
  },
  {
    id: 'p3',
    subject: 'Department',
    from: 'CSE Department',
    evaluators: ['Dr. Anita Kapoor', 'Prof. R. Iyer'],
    mode: { kind: 'group', formation: 'faculty-defined', groupSize: { min: 3, max: 4 } },
    mentors: { enabled: true, mode: 'mapped' },
    myGroup: {
      name: 'Group 4',
      members: [
        { name: 'You', you: true, av: 'You', role: 'Lead' },
        { name: 'Karthik V.', av: 'KV', role: 'Backend' },
        { name: 'Sneha P.', av: 'SP', role: 'Frontend' },
        { name: 'Rahul N.', av: 'RN', role: 'Docs + testing' },
      ],
      mentor: {
        name: 'Dr. Anita Kapoor',
        role: 'Associate Professor',
        affiliation: 'CSE · SASTRA',
        email: 'anita.kapoor@sastra.edu',
        source: 'mapped',
        status: 'confirmed',
      },
      mentorLog: [
        {
          at: 'Assigned 12 days ago',
          by: 'Dr. Meera Rao',
          action: 'added',
          fromName: null,
          toName: 'Dr. Anita Kapoor',
        },
      ],
    },
    title: 'Minor project · Semester 5',
    description:
      'A semester-long minor project. Pick a topic from the approved list and execute a working prototype with documentation.',
    instructions:
      'Stick to the four phase deadlines. A mentor is assigned to your group for guidance.',
    timeline: { startISO: ago(14), endISO: at(52), bufferDays: 3, penaltyPctPerDay: 5 },
    steps: [
      {
        id: 's1',
        title: 'Topic + group + plan',
        gate: true,
        description: 'Pick a topic, declare the group, submit a 2-page plan with milestones.',
        dueISO: ago(7),
        formats: ['pdf'],
        maxFiles: 1,
        maxMB: 5,
        maxMarks: 10,
        rubric: [
          {
            id: 'r1',
            criterion: 'Topic clarity',
            weight: 50,
            descriptors: ['Vague', 'OK', 'Sharp'],
          },
          {
            id: 'r2',
            criterion: 'Plan feasibility',
            weight: 50,
            descriptors: ['Unrealistic', 'OK', 'Strong'],
          },
        ],
        sub: {
          state: 'graded',
          files: [{ name: 'group4-plan.pdf', size: '0.9 MB' }],
          submittedAt: '8 days ago',
          late: false,
          marks: 9,
          rubricScores: { r1: 2, r2: 1 },
          feedback:
            'Sharp topic and a realistic scope. Tighten the week-by-week milestones for the build phase.',
          group: true,
          text: 'Topic: an offline-first study planner. Group 4 — You (lead), Karthik (backend), Sneha (frontend), Rahul (docs + testing). Milestones across 8 weeks with a mid-review slice at week 4.',
        },
      },
      {
        id: 's2',
        title: 'Mid-review · working slice',
        gate: true,
        description:
          'A working slice of the system, end-to-end, demoing the core idea. Live demo during the review.',
        dueISO: at(14),
        formats: ['zip', 'pdf'],
        maxFiles: 2,
        maxMB: 50,
        maxMarks: 30,
        rubric: [
          {
            id: 'r1',
            criterion: 'Working end-to-end',
            weight: 50,
            descriptors: ['Broken', 'Partial', 'Working'],
          },
          {
            id: 'r2',
            criterion: 'Code quality',
            weight: 25,
            descriptors: ['Messy', 'OK', 'Clean'],
          },
          { id: 'r3', criterion: 'Demo + Q&A', weight: 25, descriptors: ['Weak', 'OK', 'Strong'] },
        ],
      },
      {
        id: 's3',
        title: 'Final · prototype + report',
        gate: false,
        description:
          'Final prototype, full report, and recorded demo. Defense during the final review week.',
        dueISO: at(52),
        formats: ['zip', 'pdf', 'mp4'],
        maxFiles: 3,
        maxMB: 200,
        maxMarks: 60,
        rubric: [
          {
            id: 'r1',
            criterion: 'Prototype completeness',
            weight: 35,
            descriptors: ['Incomplete', 'Partial', 'Complete'],
          },
          {
            id: 'r2',
            criterion: 'Report quality',
            weight: 25,
            descriptors: ['Weak', 'OK', 'Strong'],
          },
          {
            id: 'r3',
            criterion: 'Defense + viva',
            weight: 25,
            descriptors: ['Weak', 'OK', 'Strong'],
          },
          {
            id: 'r4',
            criterion: 'Originality',
            weight: 15,
            descriptors: ['Derivative', 'OK', 'Original'],
          },
        ],
      },
    ],
  },
  {
    id: 'p4',
    subject: 'Programming in C',
    from: 'Dr. Meera Rao',
    mode: { kind: 'individual' },
    evaluators: ['Dr. Meera Rao'],
    status: 'closed',
    title: 'Hello-world walkthrough',
    description:
      'A guided first project — set up a build environment and submit a working hello-world.',
    instructions:
      'Use the linked PDF for setup. Submit the source file plus a screenshot of the output.',
    timeline: { startISO: ago(20), endISO: ago(13), bufferDays: 1, penaltyPctPerDay: 10 },
    steps: [
      {
        id: 's1',
        title: 'Submit source + screenshot',
        gate: false,
        description: 'Source file plus a screenshot of the output.',
        dueISO: ago(13),
        formats: ['c', 'png', 'jpg'],
        maxFiles: 3,
        maxMB: 5,
        maxMarks: 10,
        rubric: [
          { id: 'r1', criterion: 'Compiles', weight: 50, descriptors: ['No', '—', 'Yes'] },
          {
            id: 'r2',
            criterion: 'Output correct',
            weight: 50,
            descriptors: ['Wrong', 'Close', 'Correct'],
          },
        ],
        sub: {
          state: 'graded',
          files: [
            { name: 'hello.c', size: '1 KB' },
            { name: 'output.png', size: '0.3 MB' },
          ],
          submittedAt: '15 days ago',
          late: false,
          marks: 10,
          rubricScores: { r1: 2, r2: 2 },
          feedback: 'Perfect — clean build and correct output. Nice start.',
          text: 'Standard hello-world in C, compiled with gcc, screenshot of the terminal output attached.',
        },
      },
    ],
  },
  {
    id: 'p5',
    subject: 'Programming in C',
    from: 'Dr. Meera Rao',
    mode: { kind: 'individual' },
    evaluators: ['Dr. Meera Rao'],
    title: 'Pointer arithmetic mini-quiz',
    description:
      'Three short problems on pointer arithmetic and memory layout. Designed to be done in one sitting.',
    instructions: 'Submit one PDF with all three solutions. Standard library only.',
    timeline: { startISO: at(3), endISO: at(7), bufferDays: 0, penaltyPctPerDay: 0 },
    steps: [
      {
        id: 's1',
        title: 'Solutions',
        gate: false,
        description: 'All three problems in one PDF.',
        dueISO: at(7),
        formats: ['pdf'],
        maxFiles: 1,
        maxMB: 10,
        maxMarks: 30,
        rubric: [
          {
            id: 'r1',
            criterion: 'Correctness',
            weight: 70,
            descriptors: ['Mostly wrong', 'Partial', 'All correct'],
          },
          {
            id: 'r2',
            criterion: 'Reasoning',
            weight: 30,
            descriptors: ['Missing', 'Sketchy', 'Clear'],
          },
        ],
      },
    ],
  },
];

// ── derivations ──
export const prDerive = (p: Project): ProjDerived => {
  if (p.status === 'closed') return 'closed';
  const t = p.timeline;
  if (!t) return 'scheduled';
  const now = Date.now();
  const s = new Date(t.startISO).getTime();
  const e = new Date(t.endISO).getTime();
  const buf = (t.bufferDays || 0) * 864e5;
  if (now < s) return 'scheduled';
  if (now > e + buf) return 'closed';
  if (now > e) return 'due-soon';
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
export const mIni = (n = ''): string =>
  n
    .replace(/^Dr\.?\s*|^Prof\.?\s*/i, '')
    .split(' ')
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
