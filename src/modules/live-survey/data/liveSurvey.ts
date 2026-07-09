// Fake Live Survey seed — 1:1 with the prototype's SURVEY / SV_LIKERT / SV_EMOJI.
// No API yet: the whole flow runs off this, and a real service swaps in later
// (per CONVENTIONS — "No API yet → fake data lives only in data/").
import type { Survey } from '../types';

export const SV_LIKERT = [
  'Strongly disagree',
  'Disagree',
  'Neutral',
  'Agree',
  'Strongly agree',
] as const;

export const SV_EMOJI = [
  { e: '😣', l: 'Rough' },
  { e: '😕', l: 'Meh' },
  { e: '😐', l: 'OK' },
  { e: '🙂', l: 'Good' },
  { e: '😄', l: 'Great' },
] as const;

export const SURVEY: Survey = {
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
