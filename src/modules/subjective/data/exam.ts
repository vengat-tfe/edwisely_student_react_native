// FAKE subjective-exam dataset — transcribed 1:1 from the prototype. No API yet.
import type { Exam, Question, SubjectiveConfig } from '../types';

type BaseQuestion = Omit<Question, 'score'>;

const BASE: BaseQuestion[] = [
  {
    part: 'A',
    topic: 'Scheduling',
    marks: 10,
    q: 'Explain the difference between preemptive and non-preemptive scheduling. Compute the average waiting time using SRTF and show the Gantt chart.',
    answer:
      'Preemptive scheduling lets a shorter / higher-priority job interrupt a running process; non-preemptive runs each job to completion. SRTF Gantt: P1(0–1), P2(1–5), P4(5–10), P1(10–17), P3(17–26). Average waiting time = 6.5 ms.',
    feedback:
      'Excellent — SRTF and the average waiting time are correct and the Gantt chart is clear.',
    strengths: ['Correct average waiting time', 'Clean, readable Gantt chart'],
    improve: ['Briefly justify each preemption point'],
    file: 'q1_srtf_gantt.pdf',
    fsize: '1.4',
  },
  {
    part: 'A',
    topic: 'Synchronisation',
    marks: 10,
    q: 'State the producer–consumer problem. Write a semaphore-based solution and prove it satisfies mutual exclusion and avoids deadlock.',
    answer:
      'Producer adds items to a bounded buffer, consumer removes them. Semaphores empty(=N), full(=0), binary mutex. Producer: wait(empty);wait(mutex);…signal(mutex);signal(full).',
    feedback: 'Good setup, but the deadlock-freedom argument is informal. Tighten the proof.',
    strengths: ['Correct use of wait(S)/signal(S)'],
    improve: ['State the buffer invariant', 'Argue no circular wait explicitly'],
    file: 'q2_producer_consumer.pdf',
    fsize: '0.9',
  },
  {
    part: 'B',
    topic: 'Memory',
    marks: 10,
    q: 'A system uses paging with 4 KB page size and 32-bit logical address space. Derive the number of pages, page-table size, and discuss multi-level paging.',
    answer:
      'Page size 4 KB = 2¹² B; 32-bit space → 2²⁰ pages. Table size = 2²⁰ × 4 B = 4 MB. Multi-level tables page the table itself, allocating only used portions.',
    feedback: 'Very good — derivation is correct and the multi-level discussion is sound.',
    strengths: ['All working shown', 'Correct page-table size'],
    improve: ['Quantify the multi-level savings'],
    file: 'q3_paging_derivation.jpg',
    fsize: '1.1',
  },
  {
    part: 'B',
    topic: 'Deadlock',
    marks: 10,
    q: "Describe the Banker's algorithm. For the given matrices, determine whether the system is in a safe state and give a safe sequence.",
    answer:
      "Banker's runs a safety check: Need = Max − Allocation, then repeatedly finds a process whose Need ≤ Available. System is safe with sequence ⟨P1, P3, P4, P0, P2⟩.",
    feedback: 'Correct safe state, but show more of the safe-sequence search.',
    strengths: ["Correct understanding of Banker's algorithm", 'Right final answer'],
    improve: ['Show the Need matrix', 'List the available vector at each step'],
    file: 'q4_bankers_safe_seq.jpg',
    fsize: '2.2',
  },
  {
    part: 'B',
    topic: 'File systems',
    marks: 10,
    q: 'Compare contiguous, linked, and indexed file allocation. Discuss trade-offs with a worked example for a 1 MB file with 4 KB blocks.',
    answer:
      'Contiguous gives fast access but external fragmentation. Linked removes fragmentation but slows random access. Indexed supports random access at metadata cost. 1 MB / 4 KB = 256 blocks → one index block.',
    feedback: 'Solid comparison; it needs a concrete worked example to score higher.',
    strengths: ['Clear contrast of the three methods'],
    improve: [
      'Add the 1 MB / 4 KB worked example',
      'Cover random-access cost of linked allocation',
    ],
    file: 'q5_file_allocation.pdf',
    fsize: '1.6',
  },
];

const SCORES5 = [9, 6, 9, 7, 6];
const TOPICS20 = [
  'Process states',
  'Scheduling',
  'Context switch',
  'Threads',
  'Semaphores',
  'Mutex & locks',
  'Monitors',
  'Deadlock',
  'Banker’s algo',
  'Paging',
  'Segmentation',
  'TLB & caching',
  'Page replacement',
  'Thrashing',
  'Virtual memory',
  'File allocation',
  'Directory structures',
  'Disk scheduling',
  'RAID levels',
  'I/O systems',
];
const SCORES20 = [5, 4, 5, 3, 5, 4, 2, 5, 4, 5, 3, 4, 5, 2, 4, 5, 3, 4, 5, 3];

export const buildExam = (count: 5 | 20): Exam => {
  const questions: Question[] =
    count === 5
      ? BASE.map((b, i) => ({ ...b, score: SCORES5[i] ?? 0 }))
      : Array.from({ length: 20 }).map((_, i) => {
          const b = BASE[i % 5] as BaseQuestion;
          return {
            ...b,
            part: i < 8 ? 'A' : 'B',
            topic: TOPICS20[i] ?? b.topic,
            marks: 5,
            score: SCORES20[i] ?? 0,
          };
        });
  const total = questions.reduce((sum, q) => sum + q.marks, 0);
  const scored = questions.reduce((sum, q) => sum + q.score, 0);
  const pct = Math.round((scored / total) * 100);
  const sections =
    count === 5
      ? [
          { n: 'Part A · Short answer', range: 'Q1–2' },
          { n: 'Part B · Long answer', range: 'Q3–5' },
        ]
      : [
          { n: 'Part A · Process & sync', range: 'Q1–8' },
          { n: 'Part B · Memory & I/O', range: 'Q9–20' },
        ];
  const grade = pct >= 80 ? 'A' : pct >= 70 ? 'A−' : pct >= 60 ? 'B+' : 'B';
  return {
    title: 'Operating Systems — Theory Assignment',
    course: 'Operating Systems',
    code: 'CS2006-A3',
    qCount: count,
    durationMin: count === 5 ? 90 : 150,
    totalMarks: total,
    scored,
    upload: { maxFiles: 3, maxSizeMB: 10, formats: ['PDF', 'DOCX', 'PNG', 'JPG'] },
    sections,
    instructions: [
      `This is a subjective (descriptive) assessment with ${count} questions totalling ${total} marks.`,
      'You may upload one combined answer file for the whole paper, or answer question by question.',
      'Write clearly, show all derivations, and label diagrams. Handwritten answers may be scanned as PDF or images.',
      'Accepted formats: PDF, DOCX, PNG, JPG. Up to 3 files, max 10 MB each.',
      'The test is full screen and monitored. Submit before the timer ends; late submissions are not accepted.',
    ],
    questions,
    graded: {
      by: 'Dr. S. Menon',
      on: '2 Jun 2026',
      grade,
      overall:
        'A strong, well-structured submission. Your scheduling and memory answers were excellent and clearly presented. To reach the top band, make your synchronisation proofs more rigorous and add a fully worked example in the file-systems comparison.',
      integrity: {
        warnings: 3,
        events: [
          { sev: 'warn', msg: 'Switched away from the test tab', at: '00:12:18' },
          { sev: 'warn', msg: 'Window lost focus for 22 seconds', at: '00:19:04' },
          { sev: 'info', msg: 'Network connection dropped briefly', at: '00:24:40' },
          { sev: 'danger', msg: 'Exited full screen during the test', at: '00:31:55' },
        ],
      },
    },
  };
};

/** Default config — detailed feedback, 5 questions, integrity on. */
export const DEFAULT_CONFIG: SubjectiveConfig = { count: 5, feedback: 'detailed', integ: 'on' };

/** Strip the simple <b> markers the prototype embeds in question text. */
export const stripTags = (html: string): string => html.replace(/<\/?[^>]+>/g, '');
