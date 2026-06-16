// Small display helpers shared by GoCode screens.
import type {
  DashboardTrack,
  Difficulty,
  GoCodeCategory,
  GoCodeCategoryType,
  GoCodeLevel,
} from './types';

/** Numeric difficulty_level → label (1 Easy, 2 Medium, 3 Hard). */
export const diffFromLevel = (n: number): Difficulty =>
  n >= 3 ? 'Hard' : n === 2 ? 'Medium' : 'Easy';

export const formatNumber = (n: number): string => n.toLocaleString('en-US');

/** Sphere-Engine verdict → display meta. Only `accepted` (15) is confirmed. */
export const verdictMeta = (
  statusName: string,
  accepted: boolean,
): { label: string; fg: string; bg: string } => {
  const name = (statusName || '').trim();
  const label = name
    ? name.charAt(0).toUpperCase() + name.slice(1)
    : accepted
      ? 'Accepted'
      : 'Error';
  if (accepted) return { label, fg: '#1A9462', bg: '#E0F2EA' };
  if (/wrong/i.test(name)) return { label, fg: '#D83A2A', bg: '#FBE7E2' };
  if (/time|tle/i.test(name)) return { label, fg: '#C2810C', bg: '#FBF0DC' };
  if (/compil|error|runtime/i.test(name)) return { label, fg: '#D83A2A', bg: '#FBE7E2' };
  return { label, fg: '#6A6A65', bg: '#F2EFE8' };
};

/** Find the language category type group. */
export const languageGroup = (
  categories: GoCodeCategoryType[] | undefined,
): GoCodeCategoryType | undefined => categories?.find((c) => c.category_type_name === 'language');

/** Best level to resume in a category (most progress, else first). */
export const bestLevel = (levels: GoCodeLevel[]): GoCodeLevel | undefined => {
  if (!levels.length) return undefined;
  const withProgress = [...levels].sort((a, b) => b.solved_questions - a.solved_questions);
  return (withProgress[0]?.solved_questions ?? 0) > 0 ? withProgress[0] : levels[0];
};

/** Regroup the dashboard's flat per-level tracks back into categories (each
 *  `DashboardTrack` is a `GoCodeLevel` + its category), preserving first-seen
 *  order, so the Home list renderer can reuse the `GoCodeCategory` shape. */
export const groupTracks = (tracks: DashboardTrack[]): GoCodeCategory[] => {
  const byId = new Map<number, GoCodeCategory>();
  for (const t of tracks) {
    let cat = byId.get(t.category_id);
    if (!cat) {
      cat = { category_id: t.category_id, category_name: t.category_name, levels: [] };
      byId.set(t.category_id, cat);
    }
    cat.levels.push({
      category_level_id: t.category_level_id,
      level_id: t.level_id,
      level_name: t.level_name,
      total_questions: t.total_questions,
      solved_questions: t.solved_questions,
      topics: t.topics,
    });
  }
  return [...byId.values()];
};

/** Sum solved/total across a category's levels. */
export const sumLevels = (levels: GoCodeLevel[]): { solved: number; total: number } =>
  levels.reduce(
    (acc, l) => ({ solved: acc.solved + l.solved_questions, total: acc.total + l.total_questions }),
    { solved: 0, total: 0 },
  );
