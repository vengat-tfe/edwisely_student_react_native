// 🔧 NO API YET — static demo data 1:1 with the prototype's SURVEY + LESSON
// objects. When the realtime backend lands, move these behind a services/ layer
// (keep the SurveySession / LessonSession shapes as the contract). Fake data
// lives ONLY in this file.
import type { LessonAnswer, LessonQuestion, LessonSession, SurveySession } from '../types';

/** Likert scale labels (shared by likert-5 answering + results). */
export const LIKERT = [
  'Strongly disagree',
  'Disagree',
  'Neutral',
  'Agree',
  'Strongly agree',
] as const;

// ⚠️ The emoji scale is intentional CONTENT (a mood rating the student picks),
// not an icon stand-in — so these stay as emoji to match the prototype exactly.
export const EMOJI_SCALE: ReadonlyArray<{ e: string; l: string }> = [
  { e: '😣', l: 'Rough' },
  { e: '😕', l: 'Meh' },
  { e: '😐', l: 'OK' },
  { e: '🙂', l: 'Good' },
  { e: '😄', l: 'Great' },
];

/** True/False labels (lesson true-false answering + review). */
export const TF = ['True', 'False'] as const;

export const SURVEY: SurveySession = {
  id: 'sv1',
  title: 'Mid-class pulse',
  course: 'CS501 · Operating Systems',
  faculty: 'Dr. A. Rao',
  code: 'OS-4821',
  anonymous: true,
  revealResults: true,
  joined: 42,
  total: 58,
  questions: [
    {
      id: 'q1',
      kind: 'mcq-single',
      prompt: 'How is the pace right now?',
      options: ['Too slow', 'Just right', 'Too fast'],
      dist: [8, 27, 7],
      seconds: 25,
    },
    {
      id: 'q2',
      kind: 'rating-5',
      prompt: 'How well are you following along?',
      labelMin: 'Lost',
      labelMax: 'Crystal clear',
      dist: [2, 4, 9, 14, 13],
      seconds: 20,
    },
    {
      id: 'q3',
      kind: 'mcq-multi',
      prompt: 'Which topics feel weakest? Pick all that apply.',
      options: ['Paging', 'Page replacement', 'Thrashing', 'Segmentation'],
      dist: [18, 22, 9, 7],
      seconds: 35,
    },
    {
      id: 'q4',
      kind: 'likert-5',
      prompt: 'I can explain demand paging in my own words.',
      dist: [3, 6, 10, 16, 7],
      seconds: 25,
    },
    {
      id: 'q5',
      kind: 'emoji',
      prompt: 'How are you feeling about this unit?',
      dist: [2, 5, 9, 18, 8],
      seconds: 15,
    },
    {
      id: 'q6',
      kind: 'yes-no',
      prompt: 'Should I rewind the last concept?',
      dist: [20, 22],
      seconds: 15,
    },
    {
      id: 'q7',
      kind: 'nps',
      prompt: 'How likely are you to recommend this unit to a peer?',
      dist: [0, 0, 1, 1, 2, 3, 4, 6, 9, 8, 8],
      seconds: 30,
    },
    {
      id: 'q8',
      kind: 'word-cloud',
      prompt: 'One word for how today’s topic feels.',
      words: [
        { t: 'tricky', n: 9 },
        { t: 'clearer', n: 7 },
        { t: 'fast', n: 5 },
        { t: 'dense', n: 4 },
        { t: 'fun', n: 3 },
        { t: 'okay', n: 3 },
      ],
      seconds: 20,
    },
    {
      id: 'q9',
      kind: 'short-text',
      prompt: 'One thing I should do differently next time?',
      placeholder: 'Anonymous · be honest',
      samples: [
        'More worked examples please',
        'Slow down on the proofs',
        'Loved the diagrams today',
      ],
      seconds: 40,
      hideResults: true,
    },
  ],
};

export const LESSON: LessonSession = {
  id: 'ls1',
  title: 'Demand paging · concept check',
  course: 'CS501 · Operating Systems',
  faculty: 'Dr. A. Rao',
  code: 'OS-7290',
  revealMode: 'immediate',
  participants: 42,
  questions: [
    {
      id: 'l1',
      kind: 'mcq-single',
      topic: 'Page replacement',
      bloom: 'Understand',
      prompt: 'Which page-replacement algorithm can suffer from Belady’s anomaly?',
      options: ['LRU', 'Optimal (OPT)', 'FIFO', 'LFU'],
      correct: 2,
      dist: [6, 4, 28, 4],
      points: 10,
      seconds: 30,
      explain:
        'FIFO can produce more page faults as frames increase — Belady’s anomaly. Stack algorithms like LRU and OPT cannot.',
    },
    {
      id: 'l2',
      kind: 'true-false',
      topic: 'Address translation',
      bloom: 'Understand',
      prompt: 'A TLB miss always causes a page fault.',
      correct: 1,
      dist: [12, 30],
      points: 10,
      seconds: 20,
      explain:
        'False. On a TLB miss the page may still be resident — the page table resolves it with no page fault.',
    },
    {
      id: 'l3',
      kind: 'mcq-multi',
      topic: 'Page replacement',
      bloom: 'Remember',
      prompt: 'Select all that are page-replacement algorithms.',
      options: ['FIFO', 'SJF', 'LRU', 'Optimal', 'Round Robin'],
      correct: [0, 2, 3],
      dist: [34, 7, 30, 24, 5],
      points: 15,
      seconds: 35,
      explain: 'SJF and Round Robin are CPU-scheduling algorithms, not page-replacement.',
    },
    {
      id: 'l4',
      kind: 'numeric',
      topic: 'Page replacement',
      bloom: 'Apply',
      prompt:
        'Reference string 1, 2, 3, 4, 1, 2, 5 with 3 frames using FIFO — how many page faults?',
      answer: '6',
      dist: null,
      points: 15,
      seconds: 45,
      explain: 'Tracing FIFO with 3 frames over that string gives 6 page faults.',
    },
    {
      id: 'l5',
      kind: 'mcq-single',
      topic: 'Paging basics',
      bloom: 'Remember',
      prompt: 'The valid (present) bit in a page-table entry indicates that the page is…',
      options: [
        'modified / dirty',
        'currently in physical memory',
        'read-only',
        'shared between processes',
      ],
      correct: 1,
      dist: [5, 34, 2, 1],
      points: 10,
      seconds: 25,
      explain:
        'The valid/present bit tells the MMU whether the page is currently resident in physical memory.',
    },
    {
      id: 'l6',
      kind: 'true-false',
      topic: 'Thrashing',
      bloom: 'Understand',
      prompt: 'Thrashing increases CPU utilization.',
      correct: 1,
      dist: [7, 35],
      points: 10,
      seconds: 20,
      explain:
        'False. During thrashing the CPU spends most of its time waiting on paging, so utilisation collapses.',
    },
  ],
};

/** Bloom levels in canonical order (results "Bloom's level analysis" sort). */
export const BLOOM_ORDER = [
  'Remember',
  'Understand',
  'Apply',
  'Analyze',
  'Evaluate',
  'Create',
] as const;

/* ── Grading helpers (1:1 with the prototype's gradeLesson / label helpers) ── */
const isBlank = (ans: LessonAnswer): boolean =>
  ans == null ||
  (Array.isArray(ans) && ans.length === 0) ||
  (typeof ans === 'string' && !ans.trim());

export const gradeLesson = (q: LessonQuestion, ans: LessonAnswer): boolean => {
  if (isBlank(ans)) return false;
  if (q.kind === 'mcq-single' || q.kind === 'true-false') return ans === q.correct;
  if (q.kind === 'mcq-multi') {
    const a = Array.isArray(ans) ? [...ans] : [];
    const c = Array.isArray(q.correct) ? [...q.correct] : [];
    return a.sort((x, y) => x - y).join(',') === c.sort((x, y) => x - y).join(',');
  }
  if (q.kind === 'numeric') return String(ans).trim() === String(q.answer);
  return false;
};

export const lessonAnsLabel = (q: LessonQuestion, ans: LessonAnswer): string => {
  if (isBlank(ans)) return 'No answer';
  if (q.kind === 'mcq-single') return q.options?.[ans as number] ?? '';
  if (q.kind === 'true-false') return TF[ans as number] ?? '';
  if (q.kind === 'mcq-multi') {
    return (Array.isArray(ans) ? ans : []).map((i) => q.options?.[i] ?? '').join(', ');
  }
  return String(ans);
};

export const lessonCorrectLabel = (q: LessonQuestion): string => {
  if (q.kind === 'mcq-single') return q.options?.[q.correct as number] ?? '';
  if (q.kind === 'true-false') return TF[q.correct as number] ?? '';
  if (q.kind === 'mcq-multi') {
    return (Array.isArray(q.correct) ? q.correct : []).map((i) => q.options?.[i] ?? '').join(', ');
  }
  if (q.kind === 'numeric') return String(q.answer);
  return '';
};
