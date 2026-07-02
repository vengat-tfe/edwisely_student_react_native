// 🔧 FAKE API — the prototype features with NO backend endpoint (AI adaptive-track
// wizard, reference Solution screen, extra hint tiers). Replace each body with a
// real `gc.get/post(...)` call when endpoints exist; keep names + return types.
import { HINT_TIER_COUNT } from '../constants';
import type { GeneratedTrack, HintTier, WizardGoal, WizardTopic } from '../types';

const delay = <T>(value: T): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(value), 400));

export const WIZARD_GOALS: WizardGoal[] = [
  { id: 'interview', label: 'Prepare for Job Interviews' },
  { id: 'language', label: 'Learn a New Language' },
  { id: 'cp', label: 'Competitive Programming' },
  { id: 'dsa', label: 'Master Data Structures' },
  { id: 'projects', label: 'Build Projects' },
];

export const WIZARD_TOPICS: WizardTopic[] = [
  { id: 'arrays', label: 'Arrays & Hashing' },
  { id: 'twoptr', label: 'Two Pointers' },
  { id: 'trees', label: 'Trees' },
  { id: 'graphs', label: 'Graphs' },
  { id: 'dp', label: 'Dynamic Programming' },
  { id: 'backtracking', label: 'Backtracking' },
  { id: 'sorting', label: 'Sorting & Searching' },
  { id: 'linked', label: 'Linked Lists' },
];

export const fakeGoCode = {
  getWizardGoals: (): Promise<WizardGoal[]> => delay(WIZARD_GOALS),
  getWizardTopics: (): Promise<WizardTopic[]> => delay(WIZARD_TOPICS),

  generateTrack: (goal: string, topics: string[]): Promise<GeneratedTrack> =>
    delay({
      title: WIZARD_GOALS.find((g) => g.id === goal)?.label ?? 'Learn a New Language',
      language: 'Python',
      languageEmoji: '🐍',
      level: 'Intermediate',
      timeframe: '1 Month',
      topics: topics.map((id) => WIZARD_TOPICS.find((t) => t.id === id)?.label ?? id).slice(0, 3),
      problems: [
        { n: 1, name: 'Linear Search', difficulty: 'Easy' },
        { n: 2, name: 'Binary Search Basics', difficulty: 'Easy' },
        { n: 3, name: 'Merge Sort', difficulty: 'Medium' },
        { n: 4, name: 'Quick Sort', difficulty: 'Medium' },
        { n: 5, name: 'Search in Rotated Array', difficulty: 'Hard' },
        { n: 6, name: 'Kth Largest Element', difficulty: 'Medium' },
      ],
    }),
};

/** Real `hint` is a single string → tier 1 real, remaining tiers padded (MOCK). */
export const padHints = (realHint: string): HintTier[] => {
  const mock = [
    'Think about the time complexity of the naive approach before optimising.',
    'Can an auxiliary data structure turn a repeated lookup into O(1)?',
  ];
  const tiers: HintTier[] = [];
  for (let i = 0; i < HINT_TIER_COUNT; i++) {
    if (i === 0 && realHint?.trim()) tiers.push({ n: 1, text: realHint.trim(), mock: false });
    else tiers.push({ n: i + 1, text: mock[(i - 1 + mock.length) % mock.length]!, mock: true });
  }
  return tiers;
};
