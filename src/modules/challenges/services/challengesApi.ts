// Challenges endpoints. These live on the DEFAULT host (studenthackathon.edwisely
// .com/challenges) — same backend as auth — so we use the shared `api` directly
// (the collection's localhost:5003 is only the local Flask dev URL). The axios
// client injects the Bearer token and throws on in-body error status, so each call
// just unwraps `data`. DTO→view-model mapping happens here so screens stay thin.
//
// Source of truth = the SAVED Postman response bodies, not the prose schemas.
import { api } from '@core/api';

import type {
  ChallengeEnvelope,
  HomeDataDTO,
  HomeVM,
  LeaderPageVM,
  LeaderRowDTO,
  LeaderRowVM,
  LeaderboardDTO,
  MathContent,
  PastPageVM,
  PastQuestionDTO,
  PastQuestionVM,
  PastQuestionsDTO,
  QodDTO,
  QodDetailDTO,
  QodDetailVM,
  QodOptionDTO,
} from '../types';

// Same fixed-boundary multipart trick auth uses — the backend reads raw form
// fields; plain values here never contain the boundary.
const BOUNDARY = '----EdwiselyFormBoundary7MA4YWxkTrZu0gW';
const FORM_HEADERS = { 'Content-Type': `multipart/form-data; boundary=${BOUNDARY}` };
const form = (fields: Record<string, string>): string =>
  `${Object.entries(fields)
    .map(([k, v]) => `--${BOUNDARY}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`)
    .join('')}--${BOUNDARY}--\r\n`;

// ── small mapping helpers ───────────────────────────────────────────────────
const isUrl = (s: string | null | undefined): boolean => !!s && /^https?:\/\//i.test(s.trim());

const difficultyOf = (level: number): string =>
  level >= 3 ? 'Hard' : level === 2 ? 'Medium' : 'Easy';

const initials = (name: string | null | undefined): string => {
  const w = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (w.length >= 2) return (w[0]![0]! + w[1]![0]!).toUpperCase();
  return (w[0] ?? '').slice(0, 2).toUpperCase() || '?';
};

const toMath = (o: QodOptionDTO | null | undefined): MathContent => ({
  value: o?.value ?? '',
  image: o?.image || undefined,
});

/** Runs a mapper and, if it throws, logs WHICH mapper + the raw error before
 *  rethrowing — otherwise a mapper TypeError surfaces only as "errors.unknown". */
const safeMap = <T>(label: string, fn: () => T): T => {
  try {
    return fn();
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error(`[challenges:${label}] mapping failed`, e);
    throw e;
  }
};

/**
 * Resolve an option reference to a 0-based array index.
 * The API is now 1-BASED everywhere: `selected_answer`/`answer`/`correct_answer`
 * are the option NUMBER (1 = first option … N = last), and submit sends the same
 * 1-based number. null / 0 / out-of-range (e.g. -1 = "not answered") → null.
 */
const toIndex = (v: number | string | null | undefined, options: QodOptionDTO[]): number | null => {
  if (v == null) return null;
  const max = options.length > 0 ? options.length : 4;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/\D/g, '')); // "option2" → 2
  return Number.isFinite(n) && n >= 1 && n <= max ? n - 1 : null; // 1-based → 0-based
};

const lbRow = (r: LeaderRowDTO): LeaderRowVM => ({
  rank: r?.rank ?? 0,
  name: r?.is_current_user === 1 ? 'You' : (r?.name ?? ''),
  av: initials(r?.name),
  xp: r?.xp ?? 0,
  streak: r?.streak ?? 0,
  self: r?.is_current_user === 1,
});

// ── DTO → view-model mappers ────────────────────────────────────────────────
// NOTE: mappers MUST be null-safe. They run inside the query's promise chain, so
// any thrown TypeError escapes as a RAW error (not an ApiError) and surfaces as a
// confusing "unknown" error. The home payload's `qod`/`stats` can legitimately be
// null (e.g. once the daily QOD is answered there's no question left), so guard all.
const mapHome = (d: HomeDataDTO): HomeVM => {
  const lb = d?.leaderboard;
  const qod = d?.qod;
  const stats = d?.stats;
  const coding = d?.coding_challenge;

  const preview = (lb?.leaderboard ?? []).map(lbRow);
  const hasSelf = preview.some((r) => r.self);
  const yourRank = lb?.your_rank ?? 0;
  // Outside the top-N the payload gives `your_rank` (+ `your_xp`/`your_streak` once
  // the backend adds them — fall back to 0 until then) → synthesize a self row.
  const selfRow: LeaderRowVM | null =
    hasSelf || !yourRank
      ? null
      : {
          rank: yourRank,
          name: 'You',
          av: 'YOU',
          xp: lb?.your_xp ?? 0, // from your_xp when present, else 0
          streak: lb?.your_streak ?? 0, // from your_streak when present, else 0
          self: true,
          placeholder: lb?.your_xp == null && lb?.your_streak == null,
        };

  return {
    // null ⇒ the hub hides the QOD card (no question today).
    qod: qod
      ? {
          id: qod.id ?? 0,
          topic: qod.topic ?? '',
          xp: qod.xp ?? 0,
          // QOD card streak = the qod object's own `streak` (the daily QOD streak that
          // increments on answering), NOT stats.apt_streak (an aptitude-wide streak).
          streak: qod.streak ?? 0,
          bestStreak: stats?.best_streak ?? 0, // ⚠️ no QOD-specific best-streak field; reuse overall best
          isAnswered: qod.is_answered === 1,
        }
      : null,
    // null ⇒ the hub hides the coding card.
    coding: coding
      ? {
          // `||` (not `??`) so an empty-string topic falls back to the title.
          topic: coding.topic || coding.title || '',
          xp: coding.xp ?? coding.points ?? 0,
          streak: coding.current_streak ?? 0,
        }
      : null,
    stats: {
      aptStreak: stats?.apt_streak ?? 0,
      solvedTotal: stats?.total_solved ?? 0,
      accuracy: Math.round(stats?.accuracy ?? 0),
      xpFromDaily: stats?.xp_from_daily ?? 0,
      rank: stats?.class_rank ?? 0,
      bestStreak: stats?.best_streak ?? 0,
    },
    heatmap: (d?.heatmap?.days ?? []).map((x) => Math.min(2, x?.total_activity ?? 0)),
    // Row labels = the first week's day_labels (the 4-week window can start on ANY
    // weekday, so a hard-coded M–S strip mislabels the rows). One letter each.
    heatDayLabels: (d?.heatmap?.days ?? [])
      .slice(0, 7)
      .map((x) => (x?.day_label ?? '').trim().charAt(0).toUpperCase()),
    heatActiveDays: d?.heatmap?.active_days ?? 0,
    heatBestRun: d?.heatmap?.best_run ?? 0,
    topics: (d?.accuracy_by_topic ?? []).map((t) => ({
      name: t?.topic ?? '',
      acc: Math.round(t?.accuracy ?? 0),
    })),
    leaderPreview: preview,
    leaderSelfRow: selfRow,
    yourRank,
    totalStudents: lb?.total_students ?? 0,
  };
};

const mapQodDetail = (d: QodDetailDTO): QodDetailVM => {
  // v2 renamed the key to `question_of_the_day`; fall back to the old `qod`.
  const q: Partial<QodDTO> = d?.question_of_the_day ?? d?.qod ?? {};
  const options = q.options ?? [];
  // Keep each rhythm day's own label (the window can start on any weekday, so a
  // hard-coded M–S strip would mis-label the active day). Compact to one letter.
  const week = (d?.rhythm ?? []).slice(-7).map((r) => ({
    label: (r?.day_label ?? '').trim().charAt(0).toUpperCase(),
    active: r?.is_active === 1,
  }));
  return {
    id: q.id ?? 0,
    topic: q.topic ?? '',
    // Prefer the server label; fall back to the numeric level only if absent.
    difficulty: q.difficulty_level_text || difficultyOf(q.level ?? 1),
    xp: q.xp ?? 0,
    question: { value: q.name ?? '', image: q.question_image || undefined },
    options: options.map(toMath),
    isAnswered: q.is_answered === 1,
    selectedIndex: toIndex(q.selected_answer ?? null, options),
    correctIndex: toIndex(q.answer ?? null, options),
    correctlyAnswered: q.correctly_answered === 1,
    solution: q.solution ? q.solution : null,
    stats: {
      streak: d?.stats?.day_streak ?? 0,
      accuracy: Math.round(d?.stats?.accuracy ?? 0),
      solved: d?.stats?.solved ?? 0,
      avgTime: d?.stats?.avg_time ?? '0s',
    },
    rankToday: d?.rank_today ?? 0,
    rankTotal: d?.section_total ?? 0,
    week,
  };
};

const mapPast = (p: PastQuestionDTO): PastQuestionVM => {
  const opts = Array.isArray(p?.options) ? p.options : [];
  const sol = p?.solution ?? '';
  return {
    id: String(p?.id ?? ''),
    date: p?.date ?? '',
    kind: p?.type === 'coding' ? 'coding' : 'aptitude',
    topic: p?.topic ?? '',
    question: { value: p?.name ?? '', image: p?.question_image || undefined },
    options: opts.length > 0 ? opts.map(toMath) : null,
    yourAns: toIndex(p?.selected_answer ?? null, opts),
    correct: toIndex(p?.correct_answer ?? null, opts),
    isCorrect: p?.is_correct === 1,
    solved: p?.type === 'coding' ? p?.is_correct === 1 : undefined,
    solutionUrl: isUrl(sol) ? sol.trim() : null,
    solutionText: !isUrl(sol) && sol ? sol : null,
  };
};

export const challengesApi = {
  /** GET /challenges/getChallengesHomeData — dashboard payload. */
  getHomeData: (): Promise<HomeVM> =>
    api
      .get<ChallengeEnvelope<HomeDataDTO>>('/challenges/getChallengesHomeData')
      .then((res) => safeMap('home', () => mapHome(res.data))),

  /** GET /challenges/getQODDetailData — the daily MCQ solve page. */
  getQODDetail: (): Promise<QodDetailVM> =>
    api
      .get<ChallengeEnvelope<QodDetailDTO>>('/challenges/getQODDetailData')
      .then((res) => safeMap('qod', () => mapQodDetail(res.data))),

  /** POST /challenges/submitQOD — answer is the 1-based option number ("2"). */
  submitQOD: (input: { id: number; answer: string; timespent?: number }): Promise<unknown> =>
    api.post(
      '/challenges/submitQOD',
      form({
        id: String(input.id),
        answer: input.answer,
        ...(input.timespent != null ? { timespent: String(input.timespent) } : {}),
      }),
      { headers: FORM_HEADERS },
    ),

  /** GET /challenges/getPastQuestions — paginated history (has_more, per_page 20). */
  getPastQuestions: (params: {
    page: number;
    search?: string;
    filter_type?: 'all' | 'aptitude' | 'coding';
  }): Promise<PastPageVM> =>
    api
      .get<ChallengeEnvelope<PastQuestionsDTO>>('/challenges/getPastQuestions', {
        params: {
          page: params.page,
          search: params.search ?? '',
          filter_type: params.filter_type ?? 'all',
        },
      })
      .then((res) =>
        safeMap('past', () => ({
          items: (res.data?.questions ?? []).map(mapPast),
          page: res.data?.page ?? params.page,
          hasMore: res.data?.has_more ?? false,
          total: res.data?.total ?? 0,
        })),
      ),

  /** GET /challenges/getChallengesLeaderboard — full board, paginated. */
  getLeaderboard: (params: { page: number; per_page?: number }): Promise<LeaderPageVM> =>
    api
      .get<ChallengeEnvelope<LeaderboardDTO>>('/challenges/getChallengesLeaderboard', {
        params: { page: params.page, per_page: params.per_page ?? 20 },
      })
      .then((res) =>
        safeMap('leaderboard', () => ({
          items: (res.data?.leaderboard ?? []).map(lbRow),
          page: res.data?.page ?? params.page,
          hasMore: res.data?.has_more ?? false,
          yourRank: res.data?.your_rank ?? 0,
          total: res.data?.total_students ?? 0,
        })),
      ),
};
