// Dashboard Home data — the LAYOUT and each SECTION are separate queries (see dashboardApi
// below), so the screen loads the layout first and then streams each section in independently
// rather than waiting on all of them. Every section is mapped from the live Student Dashboard
// V2 API and falls back to the static data when empty. Still FAKE (no endpoint): student
// gamification (xp/level/streak/rank). Momentum + resume were removed from the design.
import type {
  ChallengeItem,
  ClassSlot,
  Course,
  FacultyItem,
  Game,
  Insight,
  InsightKind,
  KnowledgeByte,
  KnowledgeReader,
  Kpi,
  LiveActivity,
  Peer,
  PlanData,
  StudentHeader,
} from '../types';
import { dashboardRemote } from './dashboardRemote';

const STUDENT: StudentHeader = {
  name: 'Aarav Menon',
  first: 'Aarav',
  avatar: 'AM',
  program: 'B.Tech · CSE',
  meta: 'Semester 5 · Section A',
  roll: '21CSE042',
  level: 14,
  xp: 2640,
  xpNext: 3000,
  streak: 12,
  rank: 6,
};

const KPIS: Kpi[] = [
  {
    label: 'Attendance',
    value: '92%',
    sub: 'this sem',
    trend: '+3%',
    good: true,
    iconKey: 'users',
  },
  { label: 'CGPA', value: '8.6', sub: '/ 10', trend: '+0.2', good: true, iconKey: 'trend' },
  { label: 'Due this week', value: '3', sub: 'tasks', iconKey: 'flag' },
  { label: 'Class rank', value: '#9', sub: 'of 58', trend: '+2', good: true, iconKey: 'trophy' },
  { label: 'Challenge streak', value: '12', sub: 'days', accent: 'orange', iconKey: 'flame' },
];

const TODAY: ClassSlot[] = [
  {
    course: 'Operating Systems',
    code: 'CS501',
    time: '9:00',
    end: '9:50',
    room: 'Block C-105',
    mode: 'Lecture',
    start: 9 * 60,
  },
  {
    course: 'Database Systems',
    code: 'CS502',
    time: '11:00',
    end: '11:50',
    room: 'Block B-210',
    mode: 'Lecture',
    start: 11 * 60,
  },
  {
    course: 'Data Structures Lab',
    code: 'CS504',
    time: '14:00',
    end: '15:40',
    room: 'Lab C-3',
    mode: 'Lab',
    start: 14 * 60,
  },
  {
    course: 'Discrete Math',
    code: 'MA501',
    time: '16:00',
    end: '16:50',
    room: 'Block A-004',
    mode: 'Tutorial',
    start: 16 * 60,
  },
];

const FACULTY: FacultyItem[] = [
  {
    id: 'f0',
    type: 'Announcement',
    from: 'Dr. Rao',
    course: 'Operating Systems',
    title: 'Tomorrow’s quiz covers Units 3–4 only — bring rough sheets',
    day: 'Today',
    start: null,
    end: null,
    due: null,
    mins: null,
    questions: null,
    status: 'pinned',
    action: 'Read',
  },
  {
    id: 'fcr1',
    type: 'Curiosity Check',
    from: 'Dr. Nair',
    course: 'Cybersecurity I',
    title: 'SQL Injection — A Primer · ask, don’t answer',
    day: 'Today',
    start: null,
    end: null,
    due: 'Fri · 11:59 PM',
    mins: 15,
    questions: 5,
    status: 'new',
    action: 'Start',
  },
  {
    id: 'fe1',
    type: 'Objective Test',
    from: 'Dr. Rao',
    course: 'Operating Systems',
    title: 'Unit Test 2 · Process & Memory Management',
    day: 'Today',
    start: null,
    end: null,
    due: 'Today · open now',
    mins: 30,
    questions: 10,
    status: 'new',
    action: 'Start',
  },
  {
    id: 'f1',
    type: 'Live class',
    from: 'Dr. Rao',
    course: 'Operating Systems',
    title: 'Memory Management — live walkthrough',
    day: 'Today',
    start: '10:00',
    end: '10:50',
    due: null,
    mins: 50,
    questions: null,
    status: 'live',
    action: 'Join',
  },
  {
    id: 'f2',
    type: 'Quiz',
    from: 'Dr. Rao',
    course: 'Operating Systems',
    title: 'Paging & Page Replacement',
    day: 'Tomorrow',
    start: '09:00',
    end: '09:30',
    due: 'Tomorrow · 9:00 AM',
    mins: 30,
    questions: 15,
    status: 'new',
    action: 'Start',
  },
  // The cards only render the first 4; the rest drive the "View all N activities" count.
  {
    id: 'fe3',
    type: 'Subjective Test',
    from: 'Dr. Rao',
    course: 'Operating Systems',
    title: 'Theory Assignment 3 · descriptive answers',
    day: 'Fri',
    end: '23:59',
    due: 'Fri · 11:59 PM',
    mins: 90,
    questions: 5,
    status: 'open',
    action: 'Open',
  },
  {
    id: 'f3',
    type: 'Assignment',
    from: 'Dr. Iyer',
    course: 'Database Systems',
    title: 'Normalization problem set · A4',
    day: 'Mon',
    endDay: 'Fri',
    start: '9:00 AM',
    end: '11:59 PM',
    due: 'Fri · 11:59 PM',
    questions: 4,
    status: 'open',
    action: 'Open',
  },
  {
    id: 'fe4',
    type: 'Coding Test',
    from: 'Dr. Menon',
    course: 'Data Structures',
    title: 'DSA Coding Test · 2 problems',
    day: 'Today',
    due: 'Today · open now',
    mins: 60,
    questions: 2,
    status: 'new',
    action: 'Start',
  },
  {
    id: 'f5',
    type: 'Doubt reply',
    from: 'Dr. Rao',
    course: 'Data Structures',
    title: 'Dr. Rao answered your AVL trees question',
    day: 'Today',
    status: 'reply',
    action: 'View',
  },
  {
    id: 'f6',
    type: 'Material',
    from: 'Dr. Menon',
    course: 'Probability',
    title: 'New notes: Bayes Theorem',
    day: 'Today',
    status: 'new',
    action: 'Read',
  },
  {
    id: 'f8',
    type: 'Objective Test',
    from: 'Dr. Iyer',
    course: 'Database Systems',
    title: 'Graded · SQL JOINs pre-class test',
    day: 'Wed',
    mins: 20,
    questions: 10,
    status: 'graded',
    action: 'Review',
  },
  {
    id: 'f10',
    type: 'Lesson Hook',
    from: 'Dr. Nair',
    course: 'Computer Networks',
    title: 'Watch: how packets actually travel',
    day: '2 days ago',
    mins: 5,
    status: 'new',
    action: 'Watch',
  },
];

const COURSES: Course[] = [
  {
    code: 'CS501',
    name: 'Operating Systems',
    progress: 62,
    next: 'Page Replacement',
    grade: 'A-',
    rank: 6,
  },
  {
    code: 'CS502',
    name: 'Database Systems',
    progress: 48,
    next: 'Normalization',
    grade: 'B+',
    rank: 11,
  },
  {
    code: 'CS504',
    name: 'Data Structures',
    progress: 73,
    next: 'Balanced trees',
    grade: 'A',
    rank: 4,
  },
  {
    code: 'CS503',
    name: 'Computer Networks',
    progress: 35,
    next: 'TCP flow control',
    grade: 'B',
    rank: 9,
  },
  { code: 'MA501', name: 'Discrete Math', progress: 81, next: 'Graph theory', grade: 'A', rank: 3 },
];

const CHALLENGE: ChallengeItem = {
  title: 'Sliding window substring',
  kind: 'Coding',
  xp: 60,
  difficulty: 'Medium',
  streak: 12,
};

const PLAN: PlanData = {
  weekGoal: 5,
  weekDone: 3,
  goalLabel: 'Solve 5 aptitude questions',
  tasks: [
    { id: 'p0', title: 'Finish OS revision notes', done: false },
    { id: 'p2', title: 'Revise Paging & Page Replacement', self: true, done: false },
    { id: 'p4', title: 'Read OSTEP Ch. 21', self: true, done: true },
  ],
};

const INSIGHTS: Insight[] = [
  {
    id: 'i1',
    kind: 'urgent',
    title: 'OS quiz tomorrow — revise Paging & Page Replacement first',
    meta: 'You dipped to 55% on the practice set. ~15 focused minutes should fix it.',
    cta: 'Start revision',
    plannable: true,
  },
  {
    id: 'i2',
    kind: 'attention',
    title: "You're 2 topics behind in Database Systems",
    meta: 'Normalization and Transactions are pending before Friday’s class.',
    cta: 'Catch up now',
    plannable: true,
  },
  {
    id: 'i3',
    kind: 'attention',
    title: 'Attendance in Computer Networks slipped to 78%',
    meta: 'Attend the next 2 classes to stay safely above 75%.',
    cta: 'View attendance',
    plannable: false,
  },
  {
    id: 'i4',
    kind: 'opportunity',
    title: 'Placement aptitude drive opens Monday',
    meta: 'Practice sets unlocked now. 5+ sets correlated with 20% higher scores.',
    cta: 'Start practice',
    plannable: true,
  },
  {
    id: 'i5',
    kind: 'good',
    title: 'You mastered Data Structures · Trees',
    meta: '9/10 on the last assessment — a tougher set just unlocked.',
    cta: 'Try the challenge',
    plannable: false,
  },
  {
    id: 'i6',
    kind: 'good',
    title: '12-day streak — keep it alive',
    meta: 'Solve today’s coding question to reach 13 days.',
    cta: 'Solve coding',
    plannable: false,
  },
];

const GAMES: Game[] = [
  { name: 'Quiz Duel', tag: '1v1 · live', iconKey: 'users', accent: 'orange', meta: '48 online' },
  { name: 'Code Sprint', tag: 'Beat the clock', iconKey: 'zap', accent: 'teal', meta: 'New' },
  {
    name: 'Logic Grid',
    tag: 'Aptitude puzzles',
    iconKey: 'grid',
    accent: 'orange',
    meta: '+30 XP',
  },
];

// Carousel CARDS (prototype `KNOWLEDGE`).
const KNOWLEDGE: KnowledgeByte[] = [
  {
    tag: 'Study tip',
    title: 'Spaced repetition beats cramming',
    excerpt: 'Short spaced reviews can lift recall ~40% over one long cram session.',
    source: 'Learning Lab · 3 min',
    accent: 'orange',
  },
  {
    tag: 'Career',
    title: 'What recruiters look for in CS interns',
    excerpt: 'One project you can explain deeply beats a long list of buzzwords.',
    source: 'Placements Cell · 4 min',
    accent: 'teal',
  },
  {
    tag: 'Tech',
    title: 'How databases really store your data',
    excerpt: 'A friendly visual on B-trees, indexes, and why queries get slow.',
    source: 'Byte-sized · 5 min',
    accent: 'teal',
  },
];

// READER content (prototype `KNOWLEDGE_BYTES`) — a SEPARATE set; card `i` opens
// reader `i % 3`, so the open title differs from the card title (1:1 with the HTML).
const KNOWLEDGE_BYTES: KnowledgeReader[] = [
  {
    title: 'The Two-Pointer Technique',
    cat: 'DSA',
    mins: 4,
    accent: 'teal',
    summary:
      'A pattern for problems on sorted arrays or linked lists where two indices move toward each other or in tandem.',
    body: [
      'Two pointers replace a nested loop with a single pass, cutting many O(n²) brute-force solutions to O(n).',
      'Classic uses: pair-sum in a sorted array, reversing in place, removing duplicates, and cycle detection (fast/slow).',
      'The key is the movement rule — when to advance left vs right — based on the current comparison.',
    ],
    tags: ['Arrays', 'Optimization', 'Interview favourite'],
  },
  {
    title: 'Normalization in Databases',
    cat: 'DBMS',
    mins: 5,
    accent: 'orange',
    summary:
      'Organizing tables to reduce redundancy and avoid update anomalies, in progressive normal forms.',
    body: [
      '1NF removes repeating groups; 2NF removes partial dependencies; 3NF removes transitive dependencies.',
      'Over-normalizing can hurt read performance, so real systems denormalize selectively for speed.',
      'Knowing when NOT to normalize is as important as the forms themselves.',
    ],
    tags: ['Schema design', 'Anomalies'],
  },
  {
    title: 'Big-O in One Minute',
    cat: 'Fundamentals',
    mins: 2,
    accent: 'teal',
    summary:
      'Big-O describes how an algorithm scales as input grows — the shape of the curve, not the exact time.',
    body: [
      'Drop constants and lower-order terms: O(2n + 5) is just O(n).',
      'Common ranks, best to worst: O(1), O(log n), O(n), O(n log n), O(n²), O(2ⁿ).',
      'Always ask about the worst case unless told otherwise.',
    ],
    tags: ['Complexity', 'Interview favourite'],
  },
];

const PEERS: Peer[] = [
  {
    id: 'pr1',
    who: 'Priya S.',
    av: 'PS',
    accent: 'orange',
    what: 'earned the',
    highlight: 'Streak Star',
    tail: 'badge',
    iconKey: 'flame',
    when: '20m ago',
    claps: 12,
  },
  {
    id: 'pr2',
    who: 'Karan M.',
    av: 'KM',
    accent: 'teal',
    what: 'solved this week’s',
    highlight: 'hardest coding problem',
    tail: '',
    iconKey: 'code',
    when: '1h ago',
    claps: 23,
  },
  {
    id: 'pr3',
    who: 'Diya R.',
    av: 'DR',
    accent: 'orange',
    what: 'reached',
    highlight: 'Level 15',
    tail: '',
    iconKey: 'trophy',
    when: '2h ago',
    claps: 8,
  },
];

// ── Raw API shapes (from the Student Dashboard V2 sample responses) ──
interface RawInsight {
  type: string;
  title: string;
  description: string;
  action_label: string;
  action_key: string;
  priority: number;
}
interface RawKnowledge {
  id: number;
  title: string;
  content: string;
  image?: string | null;
  source_url?: string | null;
  category: string;
  search_words?: string | null;
  seen?: 0 | 1;
  position?: number;
}
interface RawPeer {
  student_id: number | null;
  student_name: string;
  event_type: string;
  event_label: string;
  time_ago: string;
  reactions: number;
}
interface RawPlanner {
  goals: {
    id: number;
    title: string;
    progress: number;
    target: number;
    unit: string;
    reset_info: string;
  }[];
  tasks: { id: number; title: string; added: string; due: string; overdue: boolean }[];
}
interface RawChallengeQ {
  title: string;
  difficulty: string;
  xp: number;
}
interface RawChallenges {
  aptitude: { question: RawChallengeQ | null };
  coding: { question: RawChallengeQ | null };
}

// ── Mappers: raw API → existing view-model types ──
const initials = (name: string | null | undefined): string =>
  (name ?? '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? '')
    .join('')
    .toUpperCase() || '?';

const INSIGHT_KIND: Record<string, InsightKind> = {
  needs_action: 'urgent',
  urgent: 'urgent',
  heads_up: 'attention',
  attention: 'attention',
  opportunity: 'opportunity',
  good: 'good',
};
const mapInsights = (raw: RawInsight[]): Insight[] =>
  [...raw]
    .sort((a, b) => a.priority - b.priority)
    .map((r, i) => ({
      id: r.action_key || `i${i}`,
      kind: INSIGHT_KIND[r.type] ?? 'attention',
      title: r.title,
      meta: r.description,
      cta: r.action_label,
      plannable: false, // not provided by the API yet
    }));

const knAccent = (i: number): 'orange' | 'teal' => (i % 2 === 0 ? 'orange' : 'teal');
// "https://www.dataversity.net/ai…" → "dataversity.net" (card's source label).
const domainOf = (url?: string | null): string => {
  const m = /^https?:\/\/(?:www\.)?([^/?#]+)/i.exec(url ?? '');
  return m?.[1] ?? '';
};
// No read_time in the API → rough estimate from the content length (~200 wpm, min 1).
const readMins = (text?: string | null): number =>
  Math.max(1, Math.round((text ?? '').trim().split(/\s+/).filter(Boolean).length / 200));
// Order by `position` (defensive — response is usually already ordered).
const byPosition = (a: RawKnowledge, b: RawKnowledge): number =>
  (a.position ?? 0) - (b.position ?? 0);

const mapKnowledgeCards = (raw: RawKnowledge[]): KnowledgeByte[] =>
  [...raw].sort(byPosition).map((r, i) => ({
    tag: r.category,
    title: r.title,
    excerpt: r.content,
    source: domainOf(r.source_url),
    accent: knAccent(i),
  }));
// Reader body/tags aren't in the API → summary = content, body/tags empty; mins estimated.
const mapKnowledgeBytes = (raw: RawKnowledge[]): KnowledgeReader[] =>
  [...raw].sort(byPosition).map((r, i) => ({
    title: r.title,
    cat: r.category,
    mins: readMins(r.content),
    accent: knAccent(i),
    summary: r.content,
    body: [],
    tags: [],
  }));

const PEER_ICON: Record<string, Peer['iconKey']> = {
  badge_earned: 'flame',
  coding_solved: 'code',
  level_up: 'trophy',
  streak: 'flame',
  quiz: 'target',
};
const mapPeers = (raw: RawPeer[]): Peer[] =>
  raw.map((r, i) => ({
    id: `p${i}`,
    who: r.student_name,
    av: initials(r.student_name),
    accent: knAccent(i),
    what: r.event_label, // API gives one combined string → shown as-is (no bold split)
    highlight: '',
    tail: '',
    iconKey: PEER_ICON[r.event_type] ?? 'flame',
    when: r.time_ago,
    claps: r.reactions,
  }));

const mapPlanner = (raw: RawPlanner): PlanData => {
  const g = raw.goals?.[0];
  return {
    weekGoal: g?.target ?? 0,
    weekDone: g?.progress ?? 0,
    goalLabel: g?.title ?? 'Weekly goal',
    tasks: (raw.tasks ?? []).map((t) => ({
      id: String(t.id),
      title: t.title,
      self: false,
      done: false,
    })),
  };
};

const mapChallenge = (raw: RawChallenges): ChallengeItem => {
  const q = raw.coding?.question ?? raw.aptitude?.question;
  return {
    title: q?.title ?? CHALLENGE.title,
    kind: raw.coding?.question ? 'Coding' : 'Aptitude',
    xp: q?.xp ?? 0,
    difficulty: q?.difficulty ?? '',
    streak: CHALLENGE.streak, // API has no streak field yet
  };
};

interface RawLiveActivity {
  activity_id: number;
  feature_id: number;
  display_name?: string | null;
  activity_name?: string | null;
  subject_name?: string | null;
  faculty_name?: string | null;
  phase_label?: string | null;
  questions_count?: number | null;
  marks?: number | null;
}
const mapLive = (r: RawLiveActivity | null): import('../types').LiveActivity | null =>
  r
    ? {
        activityId: r.activity_id,
        featureId: r.feature_id,
        kind: r.display_name ?? '',
        title: r.activity_name ?? '',
        subject: r.subject_name ?? '',
        faculty: (r.faculty_name ?? '').trim(),
        phaseLabel: r.phase_label ?? 'Ongoing',
        questions: r.questions_count ?? null,
        marks: r.marks ?? null,
      }
    : null;

// ── faculty_feed → FacultyItem[] ──
interface RawFaculty {
  activity_id: number;
  feature_id: number;
  display_name: string;
  activity_name: string;
  subject_name: string;
  start_time: string;
  end_time: string;
  time_limit: number | null;
  questions_count: number | null;
  phase: string;
  phase_label: string;
  attempted: boolean;
  results_released: boolean;
  faculty_name: string;
}
// display_name (Subjective / Objective / Coding / Live) → the label FAC_ICON & the card key on.
const FAC_TYPE: Record<string, string> = {
  Subjective: 'Subjective Test',
  Objective: 'Objective Test',
  Coding: 'Coding Test',
  Live: 'Live class',
  Survey: 'Survey',
};
// "2026-06-30 18:00:00" → Date (Hermes needs the 'T' separator, not a space).
const parseDT = (s: string): Date => new Date((s ?? '').replace(' ', 'T'));
const fmtWhen = (s: string): string => {
  const d = parseDT(s);
  if (isNaN(d.getTime())) return '';
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · ${d.toLocaleTimeString(
    'en-US',
    { hour: 'numeric', minute: '2-digit' },
  )}`;
};
const mapFaculty = (rows: RawFaculty[]): FacultyItem[] =>
  rows.map((r) => {
    let status: FacultyItem['status'];
    let action: string;
    let due: string | null;
    if (r.phase === 'ongoing') {
      status = 'open';
      action = r.attempted ? 'Resume' : 'Start';
      due = `Ends ${fmtWhen(r.end_time)}`;
    } else if (r.phase === 'pending_review') {
      status = 'active';
      action = 'View';
      due = 'Pending review';
    } else if (r.results_released) {
      status = 'graded';
      action = 'Review';
      due = 'Results out';
    } else {
      status = 'active';
      action = r.attempted ? 'View' : 'Closed';
      due = `Closed ${fmtWhen(r.end_time)}`;
    }
    return {
      id: `f${r.activity_id}`,
      activityId: r.activity_id,
      featureId: r.feature_id,
      type: FAC_TYPE[r.display_name] ?? r.display_name,
      from: (r.faculty_name ?? '').trim() || 'Faculty',
      course: (r.subject_name ?? '').trim(),
      title: r.activity_name,
      day: fmtWhen(r.start_time),
      start: null,
      end: null,
      due,
      mins: r.time_limit ? Math.round(r.time_limit / 60) : null,
      questions: r.questions_count ?? null,
      status,
      action,
    };
  });

// ── my_courses → Course[] ──
interface RawCourse {
  subject_id: number;
  subject_name: string;
  subject_code: string | null;
  units_count: number;
  topics_count: number;
  stats: { participation: number; performance: number; course_completion_percentage: number };
}
const gradeFromPerf = (p: number): string =>
  p >= 90
    ? 'A+'
    : p >= 80
      ? 'A'
      : p >= 70
        ? 'B+'
        : p >= 60
          ? 'B'
          : p >= 50
            ? 'C'
            : p >= 40
              ? 'D'
              : 'E';
const mapCourses = (rows: RawCourse[]): Course[] =>
  rows.map((r, i) => ({
    code: r.subject_code || `SUB${r.subject_id}`,
    name: (r.subject_name ?? '').trim(),
    // course_completion_percentage drives the ring; performance → an indicative grade.
    progress: Math.round(r.stats?.course_completion_percentage ?? 0),
    next: `${r.units_count} units · ${r.topics_count} topics`,
    grade: gradeFromPerf(r.stats?.performance ?? 0),
    rank: i + 1,
  }));

// ── today_timetable → ClassSlot[] ──
interface RawTimetable {
  subject_name: string;
  class_type: string;
  class_label: string;
  start_time: string;
  end_time: string;
  location: string | null;
}
const CLASS_MODE: Record<string, ClassSlot['mode']> = {
  lecture: 'Lecture',
  lab: 'Lab',
  tutorial: 'Tutorial',
};
const mapTimetable = (rows: RawTimetable[]): ClassSlot[] =>
  rows.map((r) => {
    const [h, m] = (r.start_time ?? '0:0').split(':').map((n) => Number(n));
    return {
      course: (r.subject_name ?? '').trim(),
      code: '',
      time: r.start_time,
      end: r.end_time,
      room: r.location ?? '',
      mode: CLASS_MODE[(r.class_type ?? '').toLowerCase()] ?? 'Lecture',
      start: (h ?? 0) * 60 + (m ?? 0),
    };
  });

// ── play_learn → Game[] ──
interface RawGame {
  title: string;
  subtitle: string;
  icon: string;
  badge_label: string;
}
const GAME_ICON: Record<string, Game['iconKey']> = {
  quiz_duel: 'bulb',
  code_sprint: 'code',
  logic_grid: 'grid',
};
const mapGames = (rows: RawGame[]): Game[] =>
  rows.map((r, i) => ({
    name: r.title,
    tag: r.subtitle,
    iconKey: GAME_ICON[r.icon] ?? 'play',
    accent: i % 2 === 0 ? 'orange' : 'teal',
    meta: r.badge_label,
  }));

// ── stats → Kpi[] (Quick stats) ──
// Real shape: an OBJECT keyed by stat id (attendance / cgpa / tasks_due / day_streak /
// class_rank), each with its own fields — value+unit, max, rank+total, delta(+delta_unit).
interface RawStat {
  label: string;
  value?: number | string | null;
  unit?: string | null;
  sublabel?: string | null;
  max?: number | null;
  rank?: number | null;
  total?: number | null;
  delta?: number | null;
  delta_unit?: string | null;
}
type RawStats = Record<string, RawStat>;
// Fixed display order + icon/accent per known stat key (the response is an unordered object).
const STAT_META: { key: string; iconKey: Kpi['iconKey']; accent?: 'orange' | 'teal' }[] = [
  { key: 'attendance', iconKey: 'users' },
  { key: 'cgpa', iconKey: 'trend' },
  { key: 'tasks_due', iconKey: 'flag' },
  { key: 'class_rank', iconKey: 'trophy' },
  { key: 'day_streak', iconKey: 'flame', accent: 'orange' },
];
const mapStats = (raw: RawStats): Kpi[] =>
  STAT_META.filter((m) => raw[m.key]).map((m) => {
    const s = raw[m.key]!;
    // '%' glues to the value (e.g. "0%"); word units (tasks/days) become the sublabel.
    const symbolUnit = s.unit === '%' ? s.unit : '';
    const wordUnit = s.unit && s.unit !== '%' ? s.unit : undefined;
    const value = s.rank != null ? `#${s.rank}` : `${s.value ?? ''}${symbolUnit}`;
    const sub =
      s.sublabel ??
      (s.max != null ? `/ ${s.max}` : undefined) ??
      (s.total != null ? `of ${s.total}` : undefined) ??
      wordUnit;
    const trend =
      s.delta != null ? `${s.delta >= 0 ? '+' : ''}${s.delta}${s.delta_unit ?? ''}` : undefined;
    return {
      label: s.label,
      value,
      sub: sub ?? undefined,
      trend,
      good: s.delta != null ? s.delta >= 0 : undefined,
      iconKey: m.iconKey,
      accent: m.accent,
    };
  });

// Resolve a remote call, falling back to static data on error/empty (so the Home never
// breaks while sections are missing/broken/hidden).
const safe = async <T>(p: Promise<T>, fallback: T): Promise<T> => {
  try {
    const v = await p;
    return v == null ? fallback : v;
  } catch {
    return fallback;
  }
};

// Full default order (keys = both API section_keys AND the app-only sections that have no
// endpoint yet). Used when getDashboardLayout is unavailable, so the Home still looks
// complete. When the layout loads, its `user_layout` order/visibility wins. NOTE: `stats` is
// NOT here — it's pinned at the top by the screen (backend: fixed, not part of the layout).
const DEFAULT_ORDER = [
  'wellness_checkin',
  'personality',
  'live_activity',
  'today_timetable',
  'faculty_feed',
  'challenges',
  'my_planner',
  'my_courses',
  'insights_actions',
  'play_learn',
  'knowledge_bytes',
  'around_you',
];

// Sections the app renders but the backend layout doesn't track (no endpoint). Always woven
// into the order so they survive once the real getDashboardLayout response replaces the default.
const APP_ONLY_SECTIONS = ['personality'];

// A layout array (user_layout / default_layout) → ordered, visible section_keys (null if empty).
const layoutOrder = (
  rows?: { section_key: string; display_order: number; is_visible: 0 | 1 }[],
): string[] | null =>
  rows?.length
    ? rows
        .filter((s) => s.is_visible)
        .sort((a, b) => a.display_order - b.display_order)
        .map((s) => s.section_key)
    : null;

// Weave the app-only sections (no endpoint, absent from the layout) back in at their
// DEFAULT_ORDER anchor — after the nearest preceding default section that survived. Without
// this they'd vanish the moment a real layout replaces the default. Null layout → full default.
const weaveOrder = (serverOrder: string[] | null): string[] => {
  if (!serverOrder) return DEFAULT_ORDER;
  const order = serverOrder.slice();
  for (const key of APP_ONLY_SECTIONS) {
    if (order.includes(key)) continue;
    const di = DEFAULT_ORDER.indexOf(key);
    let insertAt = 0;
    for (let i = di - 1; i >= 0; i--) {
      const at = order.indexOf(DEFAULT_ORDER[i]!);
      if (at >= 0) {
        insertAt = at + 1;
        break;
      }
    }
    order.splice(insertAt, 0, key);
  }
  return order;
};

// Layout order (visible section keys) for the render, plus the default layout (Reset target).
export interface DashboardOrder {
  order: string[];
  defaultOrder: string[];
}

// The fake header base (gamification stats have no endpoint yet). The screen merges the real
// identity from the auth session over this.
export const FALLBACK_STUDENT: StudentHeader = STUDENT;

// Each section is its OWN endpoint + query now — the screen fetches the layout first, then
// each section independently so they stream in one-by-one (no 6-10s wait on all of them). Every
// getter maps the live response and falls back to the static data when the section is empty.
export const dashboardApi = {
  getLayout: async (): Promise<DashboardOrder> => {
    const layout = await safe(dashboardRemote.getLayout('mobile'), null);
    return {
      order: weaveOrder(layoutOrder(layout?.user_layout)),
      defaultOrder: weaveOrder(layoutOrder(layout?.default_layout)),
    };
  },

  getStats: async (): Promise<Kpi[]> => {
    const raw = await safe(dashboardRemote.getSection<RawStats>('stats'), {} as RawStats);
    return Object.keys(raw).length ? mapStats(raw) : KPIS;
  },
  getTimetable: async (): Promise<ClassSlot[]> => {
    const raw = await safe(dashboardRemote.getSection<RawTimetable[]>('today_timetable'), []);
    return raw.length ? mapTimetable(raw) : TODAY;
  },
  getFaculty: async (): Promise<FacultyItem[]> => {
    const raw = await safe(dashboardRemote.getSection<RawFaculty[]>('faculty_feed'), []);
    return raw.length ? mapFaculty(raw) : FACULTY;
  },
  getCourses: async (): Promise<Course[]> => {
    const raw = await safe(dashboardRemote.getSection<RawCourse[]>('my_courses'), []);
    return raw.length ? mapCourses(raw) : COURSES;
  },
  getGames: async (): Promise<Game[]> => {
    const raw = await safe(dashboardRemote.getSection<RawGame[]>('play_learn'), []);
    return raw.length ? mapGames(raw) : GAMES;
  },
  getInsights: async (): Promise<Insight[]> => {
    const raw = await safe(dashboardRemote.getSection<RawInsight[]>('insights_actions'), []);
    return raw.length ? mapInsights(raw) : INSIGHTS;
  },
  getKnowledge: async (): Promise<{ cards: KnowledgeByte[]; bytes: KnowledgeReader[] }> => {
    const raw = await safe(dashboardRemote.getSection<RawKnowledge[]>('knowledge_bytes'), []);
    return raw.length
      ? { cards: mapKnowledgeCards(raw), bytes: mapKnowledgeBytes(raw) }
      : { cards: KNOWLEDGE, bytes: KNOWLEDGE_BYTES };
  },
  getPeers: async (): Promise<Peer[]> => {
    const raw = await safe(dashboardRemote.getSection<RawPeer[]>('around_you'), []);
    return raw.length ? mapPeers(raw) : PEERS;
  },
  getPlanner: async (): Promise<PlanData> => {
    const raw = await safe(dashboardRemote.getSection<RawPlanner | null>('my_planner'), null);
    return raw ? mapPlanner(raw) : PLAN;
  },
  getChallenge: async (): Promise<ChallengeItem> => {
    const raw = await safe(dashboardRemote.getSection<RawChallenges | null>('challenges'), null);
    return raw ? mapChallenge(raw) : CHALLENGE;
  },
  getLive: async (): Promise<LiveActivity | null> => {
    // The live_activity response already carries `display_name` → no getFeaturesList call needed.
    const raw = await safe(
      dashboardRemote.getSection<RawLiveActivity | null>('live_activity', 'preview'),
      null,
    );
    return mapLive(raw);
  },
};
