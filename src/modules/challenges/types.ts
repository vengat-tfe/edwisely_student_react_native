// Challenges data model (fake — no API yet). Mirrors the prototype.
import type { Tone } from './theme';

export interface DailyStats {
  aptStreak: number;
  codeStreak: number;
  solvedTotal: number;
  xpFromDaily: number;
  accuracy: number;
  rank: number;
  rankTotal: number;
  bestStreak: number;
}

export interface TopicAcc {
  name: string;
  acc: number;
}

export interface LeaderboardRow {
  rank: number;
  name: string;
  av: string;
  xp: number;
  streak: number;
  self?: boolean;
}

export type ChallengeKind = 'aptitude' | 'coding';

export interface PastQuestion {
  id: string;
  date: string;
  kind: ChallengeKind;
  topic: string;
  q: string;
  options?: string[];
  yourAns: number | null;
  correct: number | null;
  xp: number;
  solved?: boolean;
  solution: string;
}

export interface AptitudeData {
  xp: number;
  topic: string;
  difficulty: string;
  q: string;
  options: string[];
  answer: number;
  fig?: string;
  explanation: string;
}

export interface AptitudeStats {
  streak: number;
  accuracy: number;
  solvedTotal: number;
  avgTime: string;
  rankToday: number;
  rankTotal: number;
  week: boolean[];
}

export interface CodingExample {
  in: string;
  out: string;
  note: string;
}
export interface CodingTest {
  in: string;
  exp: string;
}
export interface CodingData {
  xp: number;
  topic: string;
  difficulty: string;
  daysLeft: number;
  solvedThisWeek: number;
  q: string;
  examples: CodingExample[];
  starter: string;
  tests: CodingTest[];
  hint: string;
}

export interface RunResult extends CodingTest {
  pass: boolean;
}
export interface RunRecord {
  id: string;
  kind: 'run' | 'submit';
  at: string;
  passed: number;
  total: number;
  lang: string;
  ms: number;
  code: string;
  results?: RunResult[];
  verdict?: string;
  mem?: string;
}

export const TONE_FOR: (k: ChallengeKind) => Tone = (k) =>
  k === 'coding'
    ? { solid: '#9A6AA8', soft: '#F1E8F4', ink: '#6B3E78' }
    : { solid: '#7E4A8E', soft: '#EFE6F2', ink: '#5A3066' };

export type ChallengesStackParamList = {
  ChallengesHub: undefined;
  AptitudeSolve: undefined;
  CodingSolve: undefined;
};
