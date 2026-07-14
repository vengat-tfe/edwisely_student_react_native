// Small display helpers shared by GoCode screens.
import { ASSIGNMENT_TYPE_ID } from './constants';
import type {
  DashboardTrack,
  Difficulty,
  GoCodeCategory,
  GoCodeCategoryType,
  GoCodeLanguage,
  GoCodeLevel,
  GoCodeQuestionDetails,
  SubmissionTypeValue,
  SubmitGoCodeBody,
} from './types';

/**
 * Build the run/submit body, encoding the se_language_id trap (both `language_id`
 * AND `compiler_id` = se_language_id, never the platform language_id). Shared by
 * the Editor and the Run-output Submit so the encoding lives in exactly one place.
 */
export const buildSubmitBody = (args: {
  submissionType: SubmissionTypeValue;
  inputData: string;
  source: string;
  details: GoCodeQuestionDetails;
  language: GoCodeLanguage | undefined;
  categoryLevelId: number;
  questionId: number;
  timeSpent: number;
}): SubmitGoCodeBody => ({
  time_spent: args.timeSpent,
  source: args.source,
  submission_type: args.submissionType,
  compiler_id: args.language?.se_language_id ?? 0,
  input_data: args.inputData,
  sphere_engine_problem_id: args.details.sphere_engine_problem_id,
  question_id: args.questionId,
  assignment_type_id: ASSIGNMENT_TYPE_ID,
  language_id: args.language?.se_language_id ?? 0,
  category_level_id: args.categoryLevelId,
});

/** Numeric difficulty_level → label (1 Easy, 2 Medium, 3 Hard). */
export const diffFromLevel = (n: number): Difficulty =>
  n >= 3 ? 'Hard' : n === 2 ? 'Medium' : 'Easy';

export const formatNumber = (n: number): string => n.toLocaleString('en-US');

/**
 * Uppercase relative-time label ("2 HR AGO") from an API datetime string
 * ("YYYY-MM-DD HH:mm:ss"). The submission-history endpoint returns an absolute
 * timestamp (no pre-formatted `time_ago`), so we derive it for display.
 */
export const timeAgo = (timestamp: string): string => {
  const then = new Date(timestamp.replace(' ', 'T')).getTime();
  if (Number.isNaN(then)) return '';
  const secs = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (secs < 60) return 'JUST NOW';
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins} MIN AGO`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} HR AGO`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days} DAY${days > 1 ? 'S' : ''} AGO`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks} WK AGO`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} MO AGO`;
  return `${Math.floor(days / 365)} YR AGO`;
};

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
