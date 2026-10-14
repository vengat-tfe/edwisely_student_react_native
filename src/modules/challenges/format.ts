// Small display helpers shared by the Challenges screens.

/**
 * Rank display. The backend's rank is DENSE, all-time and section-scoped, and **0
 * means unranked** (0 XP) — handoff §4.3 is explicit that this must never render as
 * "#0" or "0th". Every rank on the page goes through here: stats `class_rank`, the
 * leaderboard sheet subtitle and the QOD page's `rank_today`.
 */
export const rankLabel = (rank: number, fallback = '—'): string =>
  rank > 0 ? `#${rank}` : fallback;

/** "#9 of 58" for a ranked student, "Not ranked yet" at 0 XP. */
export const rankOfTotal = (rank: number, total: number): string =>
  rank > 0 ? `#${rank} of ${total}` : 'Not ranked yet';

/** A judge0 time/memory pair, skipping whatever the grader didn't report. */
export const execMeta = (ms: number | null, memory: number | null): string =>
  [ms != null ? `${ms}ms` : '', memory != null ? `${memory}MB` : ''].filter(Boolean).join(' · ');
