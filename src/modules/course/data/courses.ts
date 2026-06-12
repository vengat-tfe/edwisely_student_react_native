// 🔧 FAKE DATA — transcribed 1:1 from the prototype's data objects. This is the only
// place the static records live; when a real API lands, swap these for service calls.
import { Icon } from '../Icons';
import { ORANGE, ST, TEAL, type Tone } from '../theme';
import type {
  Attendance,
  Course,
  CourseDetail,
  DeckCard,
  IconCmp,
  Quiz,
  ReasonKey,
  TaskStatusKey,
  TopicResource,
} from '../types';

export const COURSES: Course[] = [
  {
    code: 'CS501',
    name: 'Operating Systems',
    progress: 62,
    next: 'Quiz · tomorrow',
    grade: 'A-',
    faculty: 'Dr. Rao',
    rank: 6,
    hours: '14h',
  },
  {
    code: 'CS502',
    name: 'Database Systems',
    progress: 48,
    next: 'Assignment · Fri',
    grade: 'B+',
    faculty: 'Dr. Iyer',
    rank: 11,
    hours: '9h',
  },
  {
    code: 'CS504',
    name: 'Data Structures',
    progress: 88,
    next: 'Challenge set',
    grade: 'A',
    faculty: 'Dr. Rao',
    rank: 3,
    hours: '21h',
  },
];

export const REASON_KINDS: Record<ReasonKey, { label: string; icon: IconCmp; color: string }> = {
  trajectory: { label: 'Scores trending down', icon: Icon.trend, color: ST.danger },
  cumulative: { label: 'Weak across several topics', icon: Icon.layers, color: ST.warning },
  idle: { label: 'Not much recent activity', icon: Icon.clock, color: ST.warning },
};

export const COURSE_SWOC: Record<
  string,
  { focus: { topic: string; unit: string; reason: ReasonKey; signal: string }[] }
> = {
  CS501: {
    focus: [
      {
        topic: 'Page Replacement',
        unit: 'Paging & Virtual Memory',
        reason: 'trajectory',
        signal: '78% → 64% → 48% over last 3 checks',
      },
      {
        topic: 'Thrashing & working set',
        unit: 'Paging & Virtual Memory',
        reason: 'cumulative',
        signal: 'Marginal on 4 of 6 sub-topics',
      },
      {
        topic: 'Disk scheduling',
        unit: 'File Systems',
        reason: 'idle',
        signal: 'No practice in 2+ weeks',
      },
    ],
  },
};
export const courseSwoc = (
  code: string,
): { focus: { topic: string; unit: string; reason: ReasonKey; signal: string }[] } =>
  COURSE_SWOC[code] ?? { focus: [] };

export const ATT_BY_COURSE: Record<string, Attendance> = {
  CS501: { pct: 92, present: 23, total: 25 },
  CS502: { pct: 78, present: 18, total: 23 },
  CS504: { pct: 96, present: 24, total: 25 },
};

export const TOPIC_RESOURCES: Record<string, TopicResource[]> = {
  'Page Replacement': [
    {
      title: 'Concept explainer: why paging works',
      kind: 'Explainer',
      mins: 6,
      by: 'Dr. Rao',
      icon: Icon.bulb,
    },
    {
      title: 'Slides: page replacement (LRU, FIFO, Optimal)',
      kind: 'PPT',
      by: 'Dr. Rao',
      icon: Icon.docs,
    },
  ],
  'Paging basics': [
    {
      title: 'Walkthrough: address translation, step by step',
      kind: 'Video',
      mins: 9,
      by: 'Dr. Rao',
      icon: Icon.video,
    },
  ],
};

export const QUIZZES: Quiz[] = [
  {
    id: 'q1',
    code: 'CS501',
    title: 'Paging & Page Replacement',
    scope: '3 topics',
    qCount: 12,
    status: 'active',
    when: 'Assigned today',
  },
  {
    id: 'q4',
    code: 'CS501',
    title: 'CPU Scheduling',
    scope: 'Whole unit',
    qCount: 15,
    status: 'completed',
    score: 86,
    correct: 13,
    total: 15,
    when: '2 days ago',
  },
  {
    id: 'q4b',
    code: 'CS501',
    title: 'Memory Management',
    scope: 'Whole unit',
    qCount: 12,
    status: 'completed',
    score: 74,
    correct: 9,
    total: 12,
    when: 'Last week',
  },
  {
    id: 'q6',
    code: 'CS504',
    title: 'Hashing & Hash Maps',
    scope: '3 topics',
    qCount: 10,
    status: 'completed',
    score: 90,
    correct: 9,
    total: 10,
    when: 'Last week',
  },
];

export const COURSE_DETAIL: Record<string, CourseDetail> = {
  CS501: {
    instructor: {
      name: 'Dr. A. Rao',
      role: 'Professor · Dept. of CSE',
      office: 'Mon & Wed, 3–4 PM · Room CS-214',
    },
    scheduleDays: [
      { day: 'Mon', time: '9:00–9:50 AM', room: 'Block C-105', mode: 'Lecture' },
      { day: 'Wed', time: '11:00–11:50 AM', room: 'Block C-105', mode: 'Lecture' },
      { day: 'Fri', time: '2:00–3:40 PM', room: 'Lab C-3', mode: 'Lab' },
    ],
    credits: 4,
    announcement: {
      title: 'Lab 5 submission window open',
      when: 'Posted yesterday',
      body: 'Thread-scheduling lab is open until Friday 6 PM. Late submissions incur a 10% penalty.',
    },
    resume: {
      topic: 'Paging & Page Replacement',
      unit: 'Paging & Virtual Memory',
      card: 4,
      cards: 9,
    },
    nextClass: { when: 'Tomorrow · 9:00 AM', topic: 'Page Replacement Algorithms', ready: 60 },
    outcomes: [
      {
        code: 'CO1',
        text: 'Explain process & thread management, scheduling and IPC',
        attainment: 82,
      },
      {
        code: 'CO2',
        text: 'Apply memory management and virtual-memory techniques',
        attainment: 68,
      },
      { code: 'CO3', text: 'Analyze concurrency, synchronization and deadlocks', attainment: 74 },
      { code: 'CO4', text: 'Evaluate file systems and secondary storage', attainment: 55 },
      { code: 'CO5', text: 'Compare OS designs across real systems', attainment: 61 },
    ],
    units: [
      {
        name: 'Process Management',
        pct: 100,
        topics: [
          { name: 'Processes & threads', cards: 5, done: true, mastery: 92 },
          { name: 'CPU scheduling', cards: 6, done: true, mastery: 85 },
        ],
      },
      {
        name: 'Memory Management',
        pct: 100,
        topics: [
          { name: 'Contiguous allocation', cards: 4, done: true, mastery: 88 },
          { name: 'Segmentation', cards: 3, done: true, mastery: 79 },
        ],
        materials: [
          {
            title: 'Memory Management — annotated slides',
            kind: 'Slides',
            icon: Icon.docs,
            by: 'Dr. Rao',
            when: '2 days ago',
            done: true,
          },
        ],
      },
      {
        name: 'Paging & Virtual Memory',
        pct: 55,
        current: true,
        topics: [
          { name: 'Paging basics', cards: 4, done: true, mastery: 80 },
          { name: 'Page Replacement', cards: 9, done: false, current: true, mastery: 48 },
          { name: 'Thrashing & working set', cards: 5, done: false, mastery: 0 },
        ],
        materials: [
          {
            title: 'Page replacement worked examples',
            kind: 'PDF',
            icon: Icon.book,
            by: 'Dr. Rao',
            when: 'Yesterday',
            new: true,
          },
          {
            title: 'Virtual memory — recorded walkthrough',
            kind: 'Video',
            icon: Icon.play,
            mins: 18,
            by: 'Dr. Rao',
            when: 'Yesterday',
            new: true,
          },
        ],
      },
      {
        name: 'File Systems',
        pct: 0,
        topics: [
          { name: 'File concepts', cards: 4, done: false, mastery: 0 },
          { name: 'Directory & allocation', cards: 6, done: false, mastery: 0 },
        ],
      },
      {
        name: 'Concurrency & Deadlocks',
        pct: 0,
        topics: [
          { name: 'Synchronization', cards: 7, done: false, mastery: 0 },
          { name: 'Deadlock handling', cards: 5, done: false, mastery: 0 },
        ],
      },
    ],
    spotlight: [
      {
        kind: 'Hook',
        title: 'Why your phone never "runs out" of memory',
        desc: 'A 3-minute read on how virtual memory fakes infinite RAM.',
        icon: Icon.bulb,
        by: 'Dr. Rao',
      },
      {
        kind: 'Did you know',
        title: 'The "Bélády’s anomaly" surprise',
        desc: 'Adding more memory frames can sometimes cause MORE page faults.',
        icon: Icon.sparkles,
        by: 'Dr. Rao',
      },
    ],
    materials: [
      {
        title: 'Memory Management — lecture slides',
        kind: 'Slides',
        icon: Icon.docs,
        by: 'Dr. Rao',
        when: 'Last week',
        done: true,
      },
      {
        title: 'Paging & Page Replacement — reading',
        kind: 'PDF',
        icon: Icon.book,
        by: 'Dr. Rao',
        when: '3 days ago',
        done: true,
      },
      {
        title: 'How virtual memory works',
        kind: 'Video',
        icon: Icon.play,
        mins: 14,
        by: 'Dr. Rao',
        when: 'Yesterday',
        new: true,
      },
      {
        title: 'OSTEP Ch. 21 — Beyond Physical Memory',
        kind: 'Link',
        icon: Icon.docs,
        by: 'Dr. Rao',
        when: 'Yesterday',
        new: true,
      },
    ],
    tasks: [
      {
        type: 'Quiz',
        title: 'Paging & Page Replacement',
        kind: 'pending',
        start: 'Now',
        end: 'Tomorrow · 9:00 AM',
        status: 'todo',
      },
      {
        type: 'Lab',
        title: 'Lab 5 · Thread scheduling',
        kind: 'pending',
        start: 'Now',
        end: 'Fri · 6:00 PM',
        status: 'todo',
      },
      {
        type: 'Assignment',
        title: 'A4 · Virtual memory case study',
        kind: 'upcoming',
        start: 'Mon · 9:00 AM',
        end: 'Next Fri · 6:00 PM',
        status: 'todo',
      },
      {
        type: 'Objective Test',
        title: 'Unit 3 test · Paging',
        kind: 'upcoming',
        start: 'Next Mon · 10:00 AM',
        end: 'Next Mon · 11:00 AM',
        status: 'todo',
      },
      {
        type: 'Assignment',
        title: 'A3 · Memory allocation report',
        kind: 'completed',
        start: '—',
        end: 'Submitted Mon',
        status: 'submitted',
      },
      {
        type: 'Objective Test',
        title: 'Unit 2 test · Memory Management',
        kind: 'completed',
        start: '—',
        end: 'Graded',
        status: 'graded',
        score: '17/20',
      },
    ],
    practice: [
      { title: 'Page replacement — MCQ set', kind: 'Quiz', items: 15, accuracy: 48, weak: true },
      { title: 'Scheduling problems — timed', kind: 'Quiz', items: 10, accuracy: 82 },
      { title: 'OS coding drills', kind: 'Code', items: 6, accuracy: 67 },
      { title: 'Flashcards · all key terms', kind: 'Cards', items: 40, accuracy: null },
    ],
    grades: [
      { name: 'Unit 1 test', score: 18, max: 20, weight: '10%' },
      { name: 'Unit 2 test', score: 17, max: 20, weight: '10%' },
      { name: 'Assignment A1', score: 9, max: 10, weight: '5%' },
      { name: 'Assignment A2', score: 8, max: 10, weight: '5%' },
      { name: 'Mid-sem', score: 38, max: 50, weight: '30%' },
    ],
  },
};

export const COURSE_DETAIL_DEFAULT: CourseDetail = {
  instructor: { name: 'Course faculty', role: 'Dept. of CSE', office: 'By appointment' },
  scheduleDays: [{ day: 'Mon', time: '10:00 AM', room: 'TBA', mode: 'Lecture' }],
  credits: 3,
  announcement: {
    title: 'Welcome to the course',
    when: 'This week',
    body: 'Materials and the weekly plan are posted here. Check the Tasks tab for what is due.',
  },
  resume: { topic: 'Current topic', unit: 'Current unit', card: 1, cards: 5 },
  nextClass: { when: 'This week', topic: 'Next topic', ready: 40 },
  outcomes: [{ code: 'CO1', text: 'Core outcome', attainment: 60 }],
  units: [
    {
      name: 'Foundations',
      pct: 100,
      topics: [{ name: 'Core ideas', cards: 4, done: true, mastery: 85 }],
    },
    {
      name: 'Current unit',
      pct: 50,
      current: true,
      topics: [{ name: 'Current topic', cards: 5, done: false, current: true, mastery: 45 }],
    },
    {
      name: 'Advanced topics',
      pct: 0,
      topics: [{ name: 'Upcoming', cards: 6, done: false, mastery: 0 }],
    },
  ],
  spotlight: [],
  materials: [
    {
      title: 'Latest lecture slides',
      kind: 'Slides',
      icon: Icon.docs,
      by: 'Faculty',
      when: 'This week',
    },
  ],
  tasks: [
    {
      type: 'Assignment',
      title: 'Next assignment',
      kind: 'pending',
      start: 'Now',
      end: 'This week',
      status: 'todo',
    },
  ],
  practice: [{ title: 'Practice set', kind: 'Quiz', items: 10, accuracy: null }],
  grades: [{ name: 'Unit 1 test', score: 16, max: 20, weight: '10%' }],
};

export const DECK_CONTENT: Record<string, DeckCard[]> = {
  'Page Replacement': [
    {
      kind: 'concept',
      kicker: 'Concept',
      title: 'Why we replace pages',
      body: 'When memory is full and a new page is needed, the OS must evict an existing page frame. The replacement policy decides which one — and a good choice minimises future page faults.',
      bullets: [
        'Goal: fewest page faults over the workload',
        'Evicted page is written back only if dirty',
        'Policies trade accuracy for bookkeeping cost',
      ],
    },
    {
      kind: 'visual',
      kicker: 'Algorithm',
      title: 'FIFO replacement',
      body: 'First-In-First-Out evicts the oldest-loaded page, regardless of how often it is used.',
      code: 'queue.push(newPage)\nif frames.full:\n  victim = queue.popleft()\n  evict(victim)',
      callout: 'Simple, but suffers Bélády’s anomaly — more frames can mean MORE faults.',
    },
    {
      kind: 'visual',
      kicker: 'Algorithm',
      title: 'LRU replacement',
      body: 'Least Recently Used evicts the page unused for the longest time — a good approximation of the optimal policy.',
      bullets: [
        'Needs a timestamp or stack per access',
        'Approximated in hardware via reference bits',
        'No Bélády anomaly (it is a stack algorithm)',
      ],
    },
    {
      kind: 'mcq',
      kicker: 'Check yourself',
      title: 'Quick check',
      body: 'Reference string 1,2,3,4,1,2,5 with 3 frames under FIFO — how many page faults?',
      options: ['5', '6', '7', '4'],
      answer: 2,
      explain: 'FIFO gives 7 faults here — each reference misses against the resident set in time.',
    },
    {
      kind: 'concept',
      kicker: 'Wrap up',
      title: 'Choosing a policy',
      body: 'Optimal (evict the page used furthest in the future) is unbeatable but unimplementable. LRU is the practical sweet spot; FIFO is cheap but anomalous.',
      callout: 'Real kernels use clock/second-chance: LRU’s spirit at FIFO’s cost.',
    },
  ],
};

// Synthesise a placeholder deck for any topic without authored content (prototype makeDeck).
export const makeDeck = (topic: string, n: number): DeckCard[] => {
  const cards: DeckCard[] = [];
  for (let i = 0; i < n; i++) {
    if (i === Math.floor(n / 2)) {
      cards.push({
        kind: 'mcq',
        kicker: 'Check yourself',
        title: `Quick check on ${topic}`,
        body: `A short question to test your grasp of ${topic}.`,
        options: ['Option A', 'Option B', 'Option C', 'Option D'],
        answer: 1,
        explain: 'Option B is correct for this illustrative card.',
      });
    } else {
      cards.push({
        kind: 'concept',
        kicker: i === 0 ? 'Start here' : 'Concept',
        title: `${topic} — card ${i + 1}`,
        body: `A focused, single-idea card on ${topic}. In a full deck this holds an explanation, a worked step, or a quick check.`,
        bullets:
          i % 2 === 0
            ? ['One concept per card', 'Progressive disclosure', 'Mix media + a quick check']
            : null,
      });
    }
  }
  return cards;
};

export const typeMeta = (type: string): { tone: Tone; icon: IconCmp } => {
  const m: Record<string, { tone: Tone; icon: IconCmp }> = {
    Quiz: { tone: ORANGE, icon: Icon.target },
    'Objective Test': { tone: ORANGE, icon: Icon.target },
    Assignment: { tone: TEAL, icon: Icon.docs },
    Lab: { tone: TEAL, icon: Icon.code },
    'Case study': { tone: TEAL, icon: Icon.layers },
  };
  return m[type] ?? { tone: ORANGE, icon: Icon.docs };
};

export const TASK_STATUS = (
  tone: Tone,
): Record<TaskStatusKey, { label: string; fg: string; bg: string }> => ({
  todo: { label: 'To do', fg: ORANGE.ink, bg: ORANGE.soft },
  submitted: { label: 'Submitted', fg: tone.ink, bg: tone.soft },
  graded: { label: 'Graded', fg: ST.success, bg: ST.successSoft },
});
