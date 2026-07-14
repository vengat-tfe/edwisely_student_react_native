// types.ts — content schema for feature guides.
// One generic schema serves every guide (Objective Assessment, Activity Tracker, …);
// authoring a guide means producing a typed `GuideDoc`, never writing markup.
//
// `Inline` strings support a tiny, safe markup subset rendered by <Rich>:
//   **bold**   *italic*   `code`
// No HTML is ever interpreted, so content is XSS-safe by construction.

export type Inline = string;

export type Tone = 'info' | 'success' | 'warning' | 'danger';
export type Integrity = 'low' | 'medium' | 'high';

export interface ProseBlock {
  type: 'prose';
  /** Slightly larger lead paragraph. */
  lead?: boolean;
  text: Inline;
}

export interface SubheadBlock {
  type: 'subhead';
  text: string;
}

export interface BulletsBlock {
  type: 'bullets';
  items: Inline[];
}

export interface CalloutBlock {
  type: 'callout';
  tone?: Tone;
  text: Inline;
}

export interface LifecycleBlock {
  type: 'lifecycle';
  stages: string[];
}

export interface StepsBlock {
  type: 'steps';
  items: { title: string; desc: Inline }[];
}

export interface StrategiesBlock {
  type: 'strategies';
  items: {
    code: string;
    name: string;
    integrity: Integrity;
    body: Inline;
    bestFor: Inline;
  }[];
}

export interface QTypesBlock {
  type: 'qtypes';
  items: { name: string; desc: string }[];
}

export interface MiniGridBlock {
  type: 'miniGrid';
  items: { title: string; body: Inline }[];
}

export interface RecipeBlock {
  type: 'recipe';
  title: string;
  goal: string;
  steps: Inline[];
}

export interface FaqBlock {
  type: 'faq';
  items: { q: string; a: Inline; open?: boolean }[];
}

export type GuideBlock =
  | ProseBlock
  | SubheadBlock
  | BulletsBlock
  | CalloutBlock
  | LifecycleBlock
  | StepsBlock
  | StrategiesBlock
  | QTypesBlock
  | MiniGridBlock
  | RecipeBlock
  | FaqBlock;

export interface GuideSection {
  /** Stable id — used for the TOC, the URL hash, and deep-links from tours/`?` icons. */
  id: string;
  num: string;
  title: string;
  blocks: GuideBlock[];
}

export interface GuideDoc {
  eyebrow: string;
  title: string;
  standfirst: Inline;
  audiences: string[];
  sections: GuideSection[];
  footer?: string;
}
