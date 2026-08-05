// Static, NON-user educational content for the Personality flow: the five-trait explainer
// (overview "What it measures"), the Likert scale, and the archetype descriptions. All USER
// data (scores, report text, facets, history, peers) now comes from the API — see
// services/personalityApi.ts. Neuroticism is shown RAW (high = more reactive).
import { ORANGE, TEAL } from '../theme';
import type { BigFiveTrait, PersonalityType, TraitKey } from '../types';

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
    name: 'Neuroticism',
    tone: TEAL,
    blurb: 'Sensitivity to stress and how strongly you feel negative emotions.',
    high: 'You feel stress and emotion intensely — sharpening awareness but tiring you.',
    low: 'You stay calm under pressure and recover quickly.',
    facets: ['Anxiety', 'Emotional reactivity', 'Self-consciousness', 'Vulnerability'],
  },
];

// Likert scale — labels aligned to the handoff (option_id 1–5).
export const SCALE: { v: number; l: string }[] = [
  { v: 1, l: 'Disagree strongly' },
  { v: 2, l: 'Disagree a little' },
  { v: 3, l: 'Neither agree nor disagree' },
  { v: 4, l: 'Agree a little' },
  { v: 5, l: 'Agree strongly' },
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

export const TRAIT_KEYS: TraitKey[] = ['O', 'C', 'E', 'A', 'N'];
