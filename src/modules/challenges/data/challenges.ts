// Fake Challenges data — transcribed 1:1 from the prototype (NO API yet).
import type {
  AptitudeData,
  AptitudeStats,
  CodingData,
  DailyStats,
  LeaderboardRow,
  PastQuestion,
  RunRecord,
  TopicAcc,
} from '../types';

export const DAILY_STATS: DailyStats = {
  aptStreak: 12,
  codeStreak: 5,
  solvedTotal: 146,
  xpFromDaily: 1840,
  accuracy: 84,
  rank: 9,
  rankTotal: 58,
  bestStreak: 21,
};

export const APTITUDE: AptitudeData = {
  xp: 20,
  topic: 'Time, Speed & Distance',
  difficulty: 'Medium',
  q: 'A train 150 m long crosses a platform 350 m long in 20 s. Find its speed in km/h.',
  options: ['72 km/h', '90 km/h', '54 km/h', '108 km/h'],
  answer: 1,
  fig: 'train',
  explanation: 'Total distance = 150 + 350 = 500 m in 20 s → 25 m/s. Convert: 25 × 18/5 = 90 km/h.',
};

export const APTITUDE_STATS: AptitudeStats = {
  streak: 12,
  accuracy: 84,
  solvedTotal: 146,
  avgTime: '1m 12s',
  rankToday: 9,
  rankTotal: 58,
  week: [true, true, true, true, true, false, false],
};

export const APTITUDE_TOPICS: TopicAcc[] = [
  { name: 'Time & Distance', acc: 88 },
  { name: 'Probability', acc: 72 },
  { name: 'Permutations', acc: 64 },
];

export const CODING: CodingData = {
  xp: 80,
  topic: 'Strings · Sliding Window',
  difficulty: 'Medium',
  daysLeft: 4,
  solvedThisWeek: 312,
  q: 'Return the length of the longest substring without repeating characters.',
  examples: [
    { in: '"abcabcbb"', out: '3', note: '"abc"' },
    { in: '"bbbbb"', out: '1', note: '"b"' },
    { in: '"pwwkew"', out: '3', note: '"wke"' },
  ],
  starter: 'function lengthOfLongestSubstring(s) {\n  // your code here\n  \n}',
  tests: [
    { in: '"abcabcbb"', exp: '3' },
    { in: '"bbbbb"', exp: '1' },
    { in: '"pwwkew"', exp: '3' },
    { in: '""', exp: '0' },
    { in: '"dvdf"', exp: '3' },
  ],
  hint: 'Slide a window with two pointers; track seen characters in a set and shrink from the left on a repeat.',
};

// Prior runs & submissions for this week's problem (history populated before this session).
export const SEED_RUNS: RunRecord[] = [
  {
    id: 'h-sub1',
    kind: 'submit',
    at: 'Yesterday · 9:14 PM',
    passed: 5,
    total: 8,
    verdict: 'Wrong answer',
    lang: 'JavaScript',
    ms: 96,
    mem: '43.2',
    code: 'function lengthOfLongestSubstring(s) {\n  // brute force — check every substring\n  let max = 0;\n  for (let i = 0; i < s.length; i++) {\n    for (let j = i; j < s.length; j++) {\n      const sub = s.slice(i, j + 1);\n      if (new Set(sub).size === sub.length) max = Math.max(max, sub.length);\n    }\n  }\n  return max;\n}',
  },
  {
    id: 'h-run2',
    kind: 'run',
    at: 'Yesterday · 9:06 PM',
    passed: 4,
    total: 5,
    lang: 'JavaScript',
    ms: 71,
    code: 'function lengthOfLongestSubstring(s) {\n  let max = 0;\n  for (let i = 0; i < s.length; i++) {\n    for (let j = i; j < s.length; j++) {\n      const sub = s.slice(i, j + 1);\n      if (new Set(sub).size === sub.length) max = Math.max(max, sub.length);\n    }\n  }\n  return max;\n}',
  },
  {
    id: 'h-run1',
    kind: 'run',
    at: 'Yesterday · 8:52 PM',
    passed: 2,
    total: 5,
    lang: 'JavaScript',
    ms: 64,
    code: 'function lengthOfLongestSubstring(s) {\n  // first attempt — count unique chars overall\n  return new Set(s).size;\n}',
  },
];

export const DAILY_TOPICS: TopicAcc[] = [
  { name: 'Greedy', acc: 55 },
  { name: 'Dynamic Programming', acc: 58 },
  { name: 'Graphs · BFS/DFS', acc: 61 },
  { name: 'Permutations', acc: 64 },
  { name: 'Sliding Window', acc: 67 },
  { name: 'Hashing', acc: 70 },
  { name: 'Probability', acc: 72 },
  { name: 'Percentages', acc: 79 },
  { name: 'Number Systems', acc: 83 },
  { name: 'Time, Speed & Distance', acc: 88 },
];

export const DAILY_LEADERBOARD: LeaderboardRow[] = [
  { rank: 1, name: 'Priya S.', av: 'PS', xp: 2240, streak: 18 },
  { rank: 2, name: 'Karan M.', av: 'KM', xp: 2090, streak: 9 },
  { rank: 3, name: 'Diya R.', av: 'DR', xp: 1980, streak: 7 },
  { rank: 4, name: 'Sneha P.', av: 'SP', xp: 1960, streak: 14 },
  { rank: 5, name: 'Rohan K.', av: 'RK', xp: 1925, streak: 11 },
  { rank: 6, name: 'Ananya I.', av: 'AI', xp: 1908, streak: 6 },
  { rank: 7, name: 'Vikram N.', av: 'VN', xp: 1890, streak: 4 },
  { rank: 8, name: 'Meera J.', av: 'MJ', xp: 1862, streak: 8 },
  { rank: 9, name: 'You', av: 'AM', xp: 1840, streak: 12, self: true },
  { rank: 10, name: 'Aditya R.', av: 'AR', xp: 1812, streak: 5 },
  { rank: 11, name: 'Nisha T.', av: 'NT', xp: 1788, streak: 3 },
  { rank: 12, name: 'Farhan A.', av: 'FA', xp: 1760, streak: 9 },
  { rank: 13, name: 'Pooja M.', av: 'PM', xp: 1724, streak: 2 },
  { rank: 14, name: 'Sahil G.', av: 'SG', xp: 1690, streak: 6 },
  { rank: 15, name: 'Tara V.', av: 'TV', xp: 1655, streak: 4 },
];

export const DAILY_HEATMAP: number[] = [
  2, 1, 2, 1, 2, 0, 0, 2, 2, 1, 2, 1, 1, 0, 1, 2, 2, 1, 2, 0, 1, 2, 1, 2, 2, 1, 0, 0,
];
export const DAILY_HEATMAP_WEEKS = 4;

const PAST_SEED: PastQuestion[] = [
  {
    id: 'd1',
    date: 'Yesterday',
    kind: 'aptitude',
    topic: 'Probability',
    q: 'Two dice are rolled. What is the probability the sum is 9?',
    options: ['1/9', '1/6', '1/12', '5/36'],
    yourAns: 0,
    correct: 0,
    xp: 20,
    solution: 'Favourable: (3,6),(4,5),(5,4),(6,3) = 4 ways out of 36. 4/36 = 1/9.',
  },
  {
    id: 'd2',
    date: 'Wed',
    kind: 'aptitude',
    topic: 'Permutations',
    q: 'How many 3-letter words (no repeats) from {A,B,C,D,E}?',
    options: ['60', '120', '125', '10'],
    yourAns: 2,
    correct: 0,
    xp: 20,
    solution: '5 × 4 × 3 = 60 ordered selections. 125 would be with repetition (5³).',
  },
  {
    id: 'd3',
    date: 'Tue',
    kind: 'aptitude',
    topic: 'Time & Work',
    q: 'A does a job in 12 days, B in 18. Together, how many days?',
    options: ['7.2', '6', '7.5', '8'],
    yourAns: 0,
    correct: 0,
    xp: 20,
    solution: 'Rates 1/12 + 1/18 = 5/36 per day → 36/5 = 7.2 days.',
  },
  {
    id: 'd4',
    date: 'Mon',
    kind: 'coding',
    topic: 'Arrays · Two Pointers',
    q: 'Given a sorted array, return indices of two numbers that add to target.',
    yourAns: null,
    correct: null,
    xp: 80,
    solved: true,
    solution:
      'Two-pointer from both ends: move left up if sum < target, right down if sum > target. O(n).',
  },
  {
    id: 'd5',
    date: 'Sun',
    kind: 'aptitude',
    topic: 'Ratios',
    q: 'If a:b = 2:3 and b:c = 4:5, find a:c.',
    options: ['8:15', '2:5', '8:5', '6:5'],
    yourAns: 0,
    correct: 0,
    xp: 20,
    solution: 'a:b:c = 8:12:15 (scale b to 12). So a:c = 8:15.',
  },
  {
    id: 'd6',
    date: 'Sat',
    kind: 'coding',
    topic: 'Strings · Sliding Window',
    q: 'Length of the longest substring without repeating characters.',
    yourAns: null,
    correct: null,
    xp: 80,
    solved: true,
    solution:
      'Maintain a window with a set; expand right, shrink left on a repeat. Track max window size. O(n).',
  },
  {
    id: 'd7',
    date: 'Fri',
    kind: 'aptitude',
    topic: 'Percentages',
    q: 'A price rises 20% then falls 20%. Net change?',
    options: ['0%', '-4%', '+4%', '-2%'],
    yourAns: 1,
    correct: 1,
    xp: 20,
    solution: '1.2 × 0.8 = 0.96 → a 4% net decrease. Successive percentage changes do not cancel.',
  },
  {
    id: 'd8',
    date: 'Thu',
    kind: 'aptitude',
    topic: 'Number Systems',
    q: 'What is 0b1011 in decimal?',
    options: ['9', '11', '13', '10'],
    yourAns: 2,
    correct: 1,
    xp: 20,
    solution: '1·8 + 0·4 + 1·2 + 1·1 = 11.',
  },
  {
    id: 'd9',
    date: 'Wed',
    kind: 'coding',
    topic: 'Arrays · Kadane',
    q: 'Maximum subarray sum of a 1D array.',
    yourAns: null,
    correct: null,
    xp: 80,
    solved: true,
    solution: 'Kadane: running = max(x, running + x); best = max(best, running). O(n), O(1) space.',
  },
  {
    id: 'd10',
    date: 'Tue',
    kind: 'aptitude',
    topic: 'Averages',
    q: 'Average of 5 numbers is 18. If one number 12 is removed, new average?',
    options: ['19.5', '18', '20', '21'],
    yourAns: 0,
    correct: 0,
    xp: 20,
    solution: 'Sum = 90; remove 12 → 78 over 4 numbers = 19.5.',
  },
  {
    id: 'd11',
    date: 'Mon',
    kind: 'aptitude',
    topic: 'Probability',
    q: 'P(at least one head in 2 fair coin tosses)?',
    options: ['1/2', '3/4', '1/4', '2/3'],
    yourAns: 1,
    correct: 1,
    xp: 20,
    solution: '1 − P(no heads) = 1 − 1/4 = 3/4.',
  },
];

const buildPast = (): PastQuestion[] => {
  const past = [...PAST_SEED];
  const aptTopics = [
    'Time & Distance',
    'Probability',
    'Ratios',
    'Averages',
    'Percentages',
    'Permutations',
    'Number Systems',
    'Time & Work',
    'Mixtures',
    'Profit & Loss',
  ];
  const codeTopics = [
    'Arrays · Two Pointers',
    'Strings · Sliding Window',
    'Trees · DFS',
    'Graphs · BFS',
    'DP · Knapsack',
    'Greedy',
    'Hashing',
    'Stacks',
  ];
  for (let i = 0; i < 36; i++) {
    const coding = i % 3 === 0;
    const wk = Math.floor(i / 7) + 2;
    if (coding) {
      const t = codeTopics[i % codeTopics.length] as string;
      past.push({
        id: 'g' + i,
        date: `${wk}w ago`,
        kind: 'coding',
        topic: t,
        q: `Solve the ${t.split(' · ')[1] || t} problem efficiently.`,
        yourAns: null,
        correct: null,
        xp: 80,
        solved: i % 4 !== 0,
        solution: `Apply the standard ${t} technique; aim for optimal time complexity.`,
      });
    } else {
      const t = aptTopics[i % aptTopics.length] as string;
      const correct = i % 4;
      past.push({
        id: 'g' + i,
        date: `${wk}w ago`,
        kind: 'aptitude',
        topic: t,
        q: `A ${t.toLowerCase()} problem from week ${wk}.`,
        options: ['Option A', 'Option B', 'Option C', 'Option D'],
        yourAns: i % 5 === 0 ? (correct + 1) % 4 : correct,
        correct,
        xp: 20,
        solution: `Worked solution for this ${t.toLowerCase()} question.`,
      });
    }
  }
  return past;
};

export const DAILY_PAST: PastQuestion[] = buildPast();
