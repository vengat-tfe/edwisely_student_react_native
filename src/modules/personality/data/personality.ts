// Fake Personality (Big Five / BFI-44) data — transcribed 1:1 from the prototype.
import { ORANGE, TEAL } from '../theme';
import type {
  BfiItem,
  BigFiveTrait,
  HistoryEntry,
  PersonalityType,
  Scores,
  SimilarPeer,
  TraitKey,
} from '../types';

export const BIG_FIVE: BigFiveTrait[] = [
  {
    key: 'O',
    name: 'Openness',
    tone: TEAL,
    blurb: 'Curiosity, imagination and openness to new ideas and experiences.',
    high: 'You enjoy novelty, abstract ideas and creative exploration.',
    low: 'You prefer the familiar, practical and concrete.',
    facets: ['Imagination', 'Curiosity', 'Artistic interest', 'Adventurousness'],
  },
  {
    key: 'C',
    name: 'Conscientiousness',
    tone: ORANGE,
    blurb: 'Organisation, discipline and goal-directed follow-through.',
    high: 'You plan ahead, stay organised and follow through reliably.',
    low: 'You are flexible and spontaneous, sometimes at the cost of structure.',
    facets: ['Organisation', 'Diligence', 'Self-discipline', 'Reliability'],
  },
  {
    key: 'E',
    name: 'Extraversion',
    tone: ORANGE,
    blurb: 'Energy drawn from social interaction and the outer world.',
    high: 'You gain energy around people and enjoy group settings.',
    low: 'You recharge alone and think before you speak.',
    facets: ['Sociability', 'Assertiveness', 'Energy', 'Enthusiasm'],
  },
  {
    key: 'A',
    name: 'Agreeableness',
    tone: TEAL,
    blurb: 'Warmth, cooperation and concern for others.',
    high: 'You are considerate, cooperative and quick to help.',
    low: 'You are direct and competitive, weighing your own view strongly.',
    facets: ['Compassion', 'Cooperation', 'Trust', 'Humility'],
  },
  {
    key: 'N',
    name: 'Emotional stability',
    tone: TEAL,
    blurb: 'How calm and resilient you stay under stress.',
    high: 'You stay calm under pressure and recover quickly.',
    low: 'You feel stress more intensely, which can sharpen awareness but tire you.',
    facets: ['Calmness', 'Resilience', 'Composure', 'Steadiness'],
  },
];

export const BFI_ITEMS: BfiItem[] = [
  { t: 'E', r: false, q: 'is talkative' },
  { t: 'A', r: true, q: 'tends to find fault with others' },
  { t: 'C', r: false, q: 'does a thorough job' },
  { t: 'N', r: false, q: 'is depressed, blue' },
  { t: 'O', r: false, q: 'is original, comes up with new ideas' },
  { t: 'E', r: true, q: 'is reserved' },
  { t: 'A', r: false, q: 'is helpful and unselfish with others' },
  { t: 'C', r: true, q: 'can be somewhat careless' },
  { t: 'N', r: true, q: 'is relaxed, handles stress well' },
  { t: 'O', r: false, q: 'is curious about many different things' },
  { t: 'E', r: false, q: 'is full of energy' },
  { t: 'A', r: true, q: 'starts quarrels with others' },
  { t: 'C', r: false, q: 'is a reliable worker' },
  { t: 'N', r: false, q: 'can be tense' },
  { t: 'O', r: false, q: 'is ingenious, a deep thinker' },
  { t: 'E', r: false, q: 'generates a lot of enthusiasm' },
  { t: 'A', r: false, q: 'has a forgiving nature' },
  { t: 'C', r: true, q: 'tends to be disorganised' },
  { t: 'N', r: false, q: 'worries a lot' },
  { t: 'O', r: false, q: 'has an active imagination' },
  { t: 'E', r: true, q: 'tends to be quiet' },
  { t: 'A', r: false, q: 'is generally trusting' },
  { t: 'C', r: true, q: 'tends to be lazy' },
  { t: 'N', r: true, q: 'is emotionally stable, not easily upset' },
  { t: 'O', r: false, q: 'is inventive' },
  { t: 'E', r: false, q: 'has an assertive personality' },
  { t: 'A', r: true, q: 'can be cold and aloof' },
  { t: 'C', r: false, q: 'perseveres until the task is finished' },
  { t: 'N', r: false, q: 'can be moody' },
  { t: 'O', r: false, q: 'values artistic, aesthetic experiences' },
  { t: 'E', r: true, q: 'is sometimes shy, inhibited' },
  { t: 'A', r: false, q: 'is considerate and kind to almost everyone' },
  { t: 'C', r: false, q: 'does things efficiently' },
  { t: 'N', r: true, q: 'remains calm in tense situations' },
  { t: 'O', r: true, q: 'prefers work that is routine' },
  { t: 'E', r: false, q: 'is outgoing, sociable' },
  { t: 'A', r: true, q: 'is sometimes rude to others' },
  { t: 'C', r: false, q: 'makes plans and follows through with them' },
  { t: 'N', r: false, q: 'gets nervous easily' },
  { t: 'O', r: false, q: 'likes to reflect, play with ideas' },
  { t: 'O', r: true, q: 'has few artistic interests' },
  { t: 'A', r: false, q: 'likes to cooperate with others' },
  { t: 'C', r: true, q: 'is easily distracted' },
  { t: 'O', r: false, q: 'is sophisticated in art, music, or literature' },
];

export const SCALE: { v: number; l: string }[] = [
  { v: 1, l: 'Disagree strongly' },
  { v: 2, l: 'Disagree' },
  { v: 3, l: 'Neutral' },
  { v: 4, l: 'Agree' },
  { v: 5, l: 'Agree strongly' },
];

export const PERSONALITY_HISTORY: HistoryEntry[] = [
  {
    sem: 'Sem 3',
    when: 'Aug 2024',
    scores: { O: 72, C: 58, E: 64, A: 70, N: 55 },
    type: 'The Explorer',
  },
  {
    sem: 'Sem 4',
    when: 'Jan 2025',
    scores: { O: 75, C: 66, E: 61, A: 73, N: 62 },
    type: 'The Collaborator',
  },
];

export const PERSONALITY_TYPES: Record<string, PersonalityType> = {
  Explorer: { name: 'The Explorer', desc: 'Curious, open and quick to try new ideas.', tone: TEAL },
  Collaborator: {
    name: 'The Collaborator',
    desc: 'Warm, cooperative and team-oriented.',
    tone: ORANGE,
  },
  Driver: { name: 'The Driver', desc: 'Organised, assertive and goal-focused.', tone: ORANGE },
  Anchor: { name: 'The Anchor', desc: 'Calm, steady and dependable under pressure.', tone: TEAL },
};

export const SIMILAR_PEERS: SimilarPeer[] = [
  { name: 'Diya R.', av: 'DR', match: 92, type: 'The Explorer', tone: TEAL },
  { name: 'Karan M.', av: 'KM', match: 87, type: 'The Collaborator', tone: ORANGE },
  { name: 'Sneha P.', av: 'SP', match: 81, type: 'The Explorer', tone: TEAL },
];

const TRAIT_KEYS: TraitKey[] = ['O', 'C', 'E', 'A', 'N'];

export const scoreBigFive = (answers: (number | null)[]): Scores => {
  const sums: Record<TraitKey, number[]> = { O: [], C: [], E: [], A: [], N: [] };
  BFI_ITEMS.forEach((it, i) => {
    const a = answers[i];
    if (a == null) return;
    const v = it.r ? 6 - a : a;
    sums[it.t].push(v);
  });
  const out = { O: 0, C: 0, E: 0, A: 0, N: 0 } as Scores;
  TRAIT_KEYS.forEach((k) => {
    const arr = sums[k];
    out[k] = arr.length
      ? Math.round(((arr.reduce((s, x) => s + x, 0) / arr.length - 1) / 4) * 100)
      : 0;
  });
  return out;
};

export const bandLabel = (v: number): 'High' | 'Moderate' | 'Low' =>
  v >= 67 ? 'High' : v >= 34 ? 'Moderate' : 'Low';

export const deriveType = (scores: Scores): PersonalityType => {
  const entries: [TraitKey, string][] = [
    ['O', 'Explorer'],
    ['A', 'Collaborator'],
    ['C', 'Driver'],
    ['N', 'Anchor'],
  ];
  let bestKey = 'Explorer';
  let bestV = -1;
  entries.forEach(([k, t]) => {
    if (scores[k] > bestV) {
      bestV = scores[k];
      bestKey = t;
    }
  });
  return PERSONALITY_TYPES[bestKey] ?? PERSONALITY_TYPES.Explorer!;
};

/** Default partially-filled answers (prototype seeds all but the last 5). */
export const seedAnswers = (): (number | null)[] =>
  BFI_ITEMS.map((_, i) => (i < BFI_ITEMS.length - 5 ? ((i * 7) % 5) + 1 : null));
