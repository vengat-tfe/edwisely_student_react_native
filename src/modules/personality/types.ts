// Personality (Big Five / OCEAN) types. User data comes from the API (see
// services/personalityApi.ts for the report/questions VMs); the types here are the shared
// primitives + the static educational-content shapes.
import type { Tone } from './theme';

export type TraitKey = 'O' | 'C' | 'E' | 'A' | 'N';

/** Static trait explainer (overview "What it measures"); also the trait scaffold — key/name/
 *  tone — the report bars render against. `high`/`low`/`facets` are FALLBACKs used only when
 *  the report's API insight text is absent. */
export interface BigFiveTrait {
  key: TraitKey;
  name: string;
  tone: Tone;
  blurb: string;
  high: string;
  low: string;
  facets: string[];
}

export type Scores = Record<TraitKey, number>;

export interface PersonalityType {
  name: string;
  desc: string;
  tone: Tone;
}

export type PersonalityStackParamList = {
  PersonalityHome: undefined;
};
