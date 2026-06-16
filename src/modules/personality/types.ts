// Personality (Big Five) data model — fake, no API. Mirrors the prototype.
import type { Tone } from './theme';

export type TraitKey = 'O' | 'C' | 'E' | 'A' | 'N';

export interface BigFiveTrait {
  key: TraitKey;
  name: string;
  tone: Tone;
  blurb: string;
  high: string;
  low: string;
  facets: string[];
}

export interface BfiItem {
  t: TraitKey;
  /** reverse-scored */
  r: boolean;
  q: string;
}

export type Scores = Record<TraitKey, number>;

export interface PersonalityType {
  name: string;
  desc: string;
  tone: Tone;
}

export interface HistoryEntry {
  sem: string;
  when: string;
  scores: Scores;
  type: string;
}

export interface SimilarPeer {
  name: string;
  av: string;
  match: number;
  type: string;
  tone: Tone;
}

export type PersonalityStackParamList = {
  PersonalityHome: undefined;
};
