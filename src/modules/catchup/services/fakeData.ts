// Catch-up tracks — dummy data (no API yet). 1:1 with the case-study prototype.
// Swap this service layer for real endpoints later; screens import only from here.

export type InsightKind = 'urgent' | 'attention' | 'opportunity' | 'good';

export interface Insight {
  id: string;
  kind: InsightKind;
  title: string;
  meta: string;
  cta: string;
  course?: string;
  topic?: string;
}

export interface FocusArea {
  topic: string;
  unit: string;
  reason: string;
  signal: string;
  sev: number;
}
export interface CourseFocus {
  code: string;
  course: string;
  headline: string;
  overall: string;
  focus: FocusArea[];
  strengths: string[];
}

export interface Course {
  code: string;
  name: string;
  progress: number;
  next: string;
  faculty: string;
}

export type StepKind = 'read' | 'watch' | 'practice' | 'checkpoint';
export interface TrackStep {
  kind: StepKind;
  title: string;
  detail: string;
  mins: number;
}

export interface QuizQuestion {
  q: string;
  options: string[];
  answer: number;
  exp: string;
}

// ── Suggested insights (prototype INSIGHTS) ─────────────────────────
export const INSIGHTS: Insight[] = [
  {
    id: 'i1',
    kind: 'urgent',
    title: 'OS quiz tomorrow — revise Paging & Page Replacement first',
    meta: 'You dipped to 55% on the practice set. About 15 focused minutes should fix it.',
    cta: 'Start a catch-up',
    course: 'Operating Systems',
    topic: 'Paging & Page Replacement',
  },
  {
    id: 'i2',
    kind: 'attention',
    title: "You're 2 topics behind in Database Systems",
    meta: 'Normalization and Transactions are still pending before Friday’s class.',
    cta: 'Start a catch-up',
    course: 'Database Systems',
    topic: 'Normalization + Transactions',
  },
  {
    id: 'i3',
    kind: 'attention',
    title: 'Attendance in Computer Networks slipped to 78%',
    meta: 'Attend the next 2 classes to stay safely above the 75% requirement.',
    cta: 'View attendance',
  },
  {
    id: 'i4',
    kind: 'opportunity',
    title: 'Placement aptitude drive opens Monday',
    meta: 'Practice sets are unlocked now. Students who did 5+ sets scored 20% higher.',
    cta: 'Start a catch-up',
    course: 'Placement prep',
    topic: 'Aptitude practice',
  },
  {
    id: 'i5',
    kind: 'good',
    title: 'You mastered Data Structures · Trees',
    meta: '9/10 on the last assessment — a tougher challenge set just unlocked.',
    cta: 'Try the challenge',
  },
  {
    id: 'i6',
    kind: 'good',
    title: '12-day streak — keep it alive',
    meta: 'Solve today’s coding question to reach 13 days and earn the Streak Star badge.',
    cta: 'Solve coding',
  },
];

// ── Per-course focus areas (prototype COURSE_FOCUS) ─────────────────
export const COURSE_FOCUS: CourseFocus[] = [
  {
    code: 'CS501',
    course: 'Operating Systems',
    headline: 'Strong on fundamentals, slipping on Paging.',
    overall: 'attention',
    focus: [
      {
        topic: 'Page Replacement',
        unit: 'Paging & Virtual Memory',
        reason: 'Scores trending down',
        signal: '78% → 64% → 48% over last 3 checks',
        sev: 48,
      },
      {
        topic: 'Thrashing & working set',
        unit: 'Paging & Virtual Memory',
        reason: 'Weak across several topics',
        signal: 'Marginal on 4 of 6 sub-topics',
        sev: 52,
      },
    ],
    strengths: ['Process scheduling — 85%+ across quizzes', 'Memory hierarchy — top quartile'],
  },
  {
    code: 'CS502',
    course: 'Database Systems',
    headline: 'Steady, with normalization needing attention.',
    overall: 'attention',
    focus: [
      {
        topic: 'Normalization (3NF/BCNF)',
        unit: 'Relational Design',
        reason: 'Weak across several topics',
        signal: 'Marginal across recent sets',
        sev: 55,
      },
      {
        topic: 'Transaction isolation',
        unit: 'Transactions & Concurrency',
        reason: 'Scores trending down',
        signal: '70% → 58% over last 2 checks',
        sev: 58,
      },
    ],
    strengths: ['SQL queries — strong and consistent'],
  },
];

// ── Enrolled courses (prototype COURSES) — used by the new-track picker ──
export const COURSES: Course[] = [
  {
    code: 'CS501',
    name: 'Operating Systems',
    progress: 62,
    next: 'Quiz · tomorrow',
    faculty: 'Dr. Rao',
  },
  {
    code: 'CS502',
    name: 'Database Systems',
    progress: 48,
    next: 'Assignment · Fri',
    faculty: 'Dr. Iyer',
  },
  {
    code: 'CS503',
    name: 'Computer Networks',
    progress: 71,
    next: 'Case study · Mon',
    faculty: 'Dr. Nair',
  },
  {
    code: 'CS504',
    name: 'Data Structures',
    progress: 88,
    next: 'Challenge set',
    faculty: 'Dr. Rao',
  },
  {
    code: 'MA501',
    name: 'Probability & Stats',
    progress: 0,
    next: 'Starts Mon',
    faculty: 'Dr. Menon',
  },
  {
    code: 'HS501',
    name: 'Technical Writing',
    progress: 55,
    next: 'Essay · Thu',
    faculty: 'Dr. Pillai',
  },
];

/** Weak topics flagged for a course code (drives the picker + auto-build). */
export const focusFor = (code: string): string[] =>
  (COURSE_FOCUS.find((c) => c.code === code)?.focus ?? []).map((f) => f.topic);

// ── Auto-built track for a topic (prototype buildTrack) ─────────────
export const buildTrack = (topic: string): TrackStep[] => [
  {
    kind: 'read',
    title: `Concept refresher: ${topic}`,
    detail: 'A short read covering the core idea and where students slip.',
    mins: 5,
  },
  {
    kind: 'watch',
    title: 'Worked example walkthrough',
    detail: 'A 6-minute video solving a representative problem step by step.',
    mins: 6,
  },
  {
    kind: 'practice',
    title: `Practice set · ${topic}`,
    detail: '5 targeted questions, easiest-first, with instant feedback.',
    mins: 10,
  },
  {
    kind: 'checkpoint',
    title: 'Recheck — did it lift?',
    detail: 'A quick checkpoint to confirm the gap closed.',
    mins: 4,
  },
];

// ── Read-step content (prototype readContent) ───────────────────────
export const readContent = (topic: string): string[] => [
  `${topic} trips students up because the rules are easy to state but easy to misapply under exam pressure. This refresher rebuilds the idea from first principles.`,
  'Start with the definition, then look at one clean example and one tricky edge case — the edge case is usually where marks are lost. Try to predict the answer before reading on.',
  'Finally, note the common mistake: rushing the setup. Slow down on what the question is actually asking, and the rest follows. The practice set next puts this to the test.',
];

// ── Practice bank (prototype PRACTICE_BANK) ─────────────────────────
const PRACTICE_BANK: Record<string, QuizQuestion[]> = {
  'Page Replacement': [
    {
      q: 'Which page-replacement algorithm can suffer from Belady’s anomaly?',
      options: ['FIFO', 'LRU', 'Optimal', 'MRU'],
      answer: 0,
      exp: 'FIFO can produce more faults as the number of frames increases — that is Belady’s anomaly.',
    },
    {
      q: 'LRU replaces the page that…',
      options: [
        'was loaded first',
        'has not been used for the longest time',
        'will not be used for the longest time',
        'is the largest',
      ],
      answer: 1,
      exp: 'LRU evicts the least recently used page, approximating optimal using past behaviour.',
    },
    {
      q: 'The Optimal algorithm evicts the page that…',
      options: [
        'was loaded first',
        'is least recently used',
        'will not be used for the longest time in future',
        'is most frequently used',
      ],
      answer: 2,
      exp: 'Optimal looks ahead and evicts the page used farthest in the future. It is a theoretical lower bound.',
    },
  ],
  'Normalization (3NF/BCNF)': [
    {
      q: 'A relation is in 3NF if it is in 2NF and…',
      options: [
        'has no transitive dependency on the key',
        'has no partial dependency',
        'has a single-attribute key',
        'is fully replicated',
      ],
      answer: 0,
      exp: '3NF removes transitive dependencies of non-key attributes on the primary key.',
    },
    {
      q: 'BCNF is stricter than 3NF because…',
      options: [
        'every determinant must be a candidate key',
        'it allows partial dependencies',
        'it removes all foreign keys',
        'it requires no primary key',
      ],
      answer: 0,
      exp: 'In BCNF, for every functional dependency X→Y, X must be a superkey.',
    },
    {
      q: 'Removing partial dependencies on the key achieves…',
      options: ['2NF', '1NF', 'BCNF', '4NF'],
      answer: 0,
      exp: 'Eliminating partial dependencies on a composite key takes a relation from 1NF to 2NF.',
    },
  ],
  default: [
    {
      q: 'Worst-case time complexity of binary search on a sorted array?',
      options: ['O(log n)', 'O(n)', 'O(n log n)', 'O(1)'],
      answer: 0,
      exp: 'Each step halves the search space, giving logarithmic time.',
    },
    {
      q: 'A stack follows which ordering?',
      options: ['LIFO', 'FIFO', 'Priority', 'Random'],
      answer: 0,
      exp: 'Last In, First Out — the most recently pushed item is popped first.',
    },
    {
      q: 'Which structure naturally models FIFO order?',
      options: ['Queue', 'Stack', 'Binary tree', 'Hash map'],
      answer: 0,
      exp: 'A queue serves elements in the order they arrived — First In, First Out.',
    },
  ],
};

export const getQuestions = (topic: string): QuizQuestion[] =>
  PRACTICE_BANK[topic] ?? PRACTICE_BANK.default!;
