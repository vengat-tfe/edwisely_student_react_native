// Adaptive (IRT) RESULTS endpoints — Adaptive_Result_FRONTEND_HANDOFF. A SEPARATE Lambda
// host (…/student), env-driven stage. Endpoint 1 = the main results page (ability model +
// per-tab aggregates); Endpoint 2 = full question review for the Adaptive-Path tab. All keys
// are mapped here to the SAME VMs the redesigned AdaptiveResultsScreen already consumes, so
// the real data drops into the existing ability-model UI (no synthetic cohort).
import { apiFor } from '@core/api';
import { env } from '@core/config/env';
import { logger } from '@core/utils';

import { ST, T } from '../theme';
import type {
  AbilityBoardEntry,
  AbilityMastery,
  AbilityModel,
  AbilityPathEntry,
  AbilityTopic,
} from '../types';

const results = apiFor(
  `https://vtsj0orq5a.execute-api.ap-south-1.amazonaws.com/${env.environment.appEnvironment}/student`,
);

const safeMap = <U>(label: string, fn: () => U): U => {
  try {
    return fn();
  } catch (err) {
    logger.error(err, { label: `adaptiveResults:${label}` });
    throw err;
  }
};

// ── envelope + DTOs ──
interface Envelope<D> {
  status?: number;
  message?: string;
  data?: D;
}
interface TimeQDTO {
  question_id?: number;
  timetaken?: number; // class MEAN seconds for that question
  time_spent_per_question?: number; // this student's seconds
  is_correct?: number; // 1 correct · 0 wrong · -1 unattempted
  theta_value?: number; // difficulty aimed at
  difficulty_level?: number;
}
interface DiffBreakdownDTO {
  level?: number;
  label?: string;
  attempted?: number;
  correct?: number;
  percentage?: number;
}
interface TopicDTO {
  name?: string;
  code?: string;
  total_questions_count?: number;
  correct_questions_count?: number;
  performance?: number;
  initial_theta?: number;
  final_theta?: number;
  theta_improvement?: number;
  mastery_band?: string;
  mastery_level?: string;
}
interface BloomDTO {
  name?: string;
  total?: number;
  correct?: number;
}
interface LeaderDTO {
  id?: number;
  name?: string;
  roll_number?: string;
  questions_count?: number;
  percentage?: number;
  rank?: number;
  is_self?: number;
}
interface ResultsDTO {
  name?: string; // legacy — the test name now lives in test_details.name
  test_details?: { name?: string; subject?: string; results_release_time?: string | null };
  results?: number; // 1 = class analytics done (results viewable); 0 = not yet. Absent → treat as ready
  theta_trend?: number[];
  overall_theta?: number;
  overall_theta_improvement?: number;
  percentile?: number;
  rank?: string; // "1 / 66"
  total_time?: number;
  percentage?: number; // ability score (NOT %-correct)
  mastery_band?: string;
  mastery_level?: string; // Expert | Advanced | Intermediate | Beginner | Struggling (fallback for band)
  theta_improvement?: number; // fallback for overall_theta_improvement
  initial_avg_theta?: number; // fallbacks when theta_trend is empty
  final_avg_theta?: number;
  learning_efficiency?: number;
  grade_achieved?: string;
  class_average_ability?: number;
  total_questions_count?: number;
  correct_answered_count?: number;
  wrong_answered_count?: number;
  unanswered_count?: number;
  peak_difficulty?: string;
  cumulative_accuracy?: number[];
  difficulty_breakdown?: DiffBreakdownDTO[];
  integrity?: { status?: string } | null;
  topicWise_data?: TopicDTO[];
  bloom_analytics?: BloomDTO[];
  time_per_question?: TimeQDTO[];
  leaderboard?: LeaderDTO[];
}
interface ReviewOptionDTO {
  id?: number;
  name?: string;
  is_answer?: number; // 1 = correct key
  selected_option_id?: number | null; // FLAG: 1 = the student selected this option, 0 = not
  option_img?: string;
}
interface ReviewQDTO {
  question_id?: number;
  id?: number;
  name?: string;
  solution?: string;
  solution_image?: string;
  question_img?: string;
  selected_option_id?: number | null; // question-level picked option ID (legacy shape, if sent)
  test_questions_options?: ReviewOptionDTO[];
}

// ── VMs (Endpoint 1 → these; the screen consumes `ab` + `d`) ──
export interface AdaResultsComputed {
  total: number;
  correct: number;
  wrong: number;
  unanswered: number;
  pct: number; // accuracy % (correct / total) — shown SEPARATELY from ability
  peakLabel: string;
  times: number[]; // per-Q seconds spent
  totalT: number;
  avgT: number;
  fastest: number;
  slowest: number;
  byDiff: { d: string; c: string; n: number; cc: number; acc: number }[];
  byTopic: { topic: string; c: number; n: number; acc: number }[];
  byBloom: { bloom: string; n: number; c: number; acc: number }[];
  cumTrend: number[]; // cumulative accuracy in answered order
  perQ: { correct: boolean; skipped: boolean; diff: string }[]; // pattern dots / path chips / time bars
  integrityAvailable: boolean;
  grade: string | null; // grade_achieved ("A+", "B" …), null when absent
  learningEfficiency: number | null; // learning_efficiency (%), null when absent
}
export interface AdaptiveResultsVM {
  title: string;
  /** false only when the backend explicitly says results aren't released yet (`results: 0`). */
  ready: boolean;
  /** "23 Oct, 10:00 AM" from test_details.results_release_time, or null when unknown. */
  releaseLabel: string | null;
  ab: AbilityModel;
  d: AdaResultsComputed;
}
/** One reviewable question (Endpoint 2), merged with its per-Q meta on the screen. */
export interface AdaptiveReviewQ {
  questionId: number;
  q: string;
  options: string[];
  answer: number; // index of the correct option (-1 if hidden)
  picked: number | null; // index the student selected
  sol: string;
  qImg?: string;
  optionImgs: (string | undefined)[];
  solImg?: string;
}

const DIFF_COLOR: Record<string, string> = {
  Easy: ST.success,
  Medium: ST.warning,
  Hard: ST.danger,
};
const DIFF_LABEL: Record<number, string> = { 1: 'Easy', 2: 'Medium', 3: 'Hard' };

// mastery_band / mastery_level → theme tone, matching the mock masteryOf. Both scales map onto
// the same three tones (strong / middling / weak).
const MASTERY_TONE: Partial<Record<AbilityMastery['label'], string>> = {
  Expert: ST.success,
  Advanced: ST.success,
  Proficient: ST.success,
  Intermediate: ST.warning,
  Developing: ST.warning,
  Beginner: ST.danger,
  Beginning: ST.danger,
  Struggling: ST.danger,
};
const masteryToneOf = (band?: string): AbilityMastery => {
  const known = band != null && band in MASTERY_TONE;
  const label = known ? (band as AbilityMastery['label']) : 'Unknown';
  return { label, tone: MASTERY_TONE[label] ?? T.mutedSoft };
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// "2026-10-23 10:00:00" (IST wall-clock) → "23 Oct, 10:00 AM". Parsed by hand — no Intl/timezone
// math (Hermes), the string is already IST.
const releaseLabelOf = (s?: string | null): string | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(s ?? '');
  if (!m) return null;
  const month = MONTHS[Number(m[2]) - 1];
  if (!month) return null;
  const h = Number(m[4]);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${Number(m[3])} ${month}, ${h12}:${m[5]} ${h < 12 ? 'AM' : 'PM'}`;
};

const rankNumber = (rank?: string): number => {
  const n = Number((rank ?? '').split('/')[0]?.trim());
  return Number.isFinite(n) ? n : 0;
};

const mapAbility = (d: ResultsDTO): AbilityModel => {
  const trend = d.theta_trend ?? [];
  const tpq = d.time_per_question ?? [];
  const path: AbilityPathEntry[] = tpq.map((t, i) => ({
    order: i + 1,
    thetaValue: t.theta_value ?? 0,
    isCorrect: t.is_correct === 1,
    state: t.is_correct === 1 ? 'correct' : t.is_correct === -1 ? 'skipped' : 'wrong',
    timeSec: t.time_spent_per_question ?? 0,
    classSec: t.timetaken ?? 0,
  }));
  const board: AbilityBoardEntry[] = (d.leaderboard ?? []).map((l) => ({
    id: String(l.id ?? ''),
    name: l.name ?? '',
    abilityScore: l.percentage ?? 0,
    served: l.questions_count ?? 0,
    you: l.is_self === 1,
    rank: l.rank ?? 0,
    rollNumber: l.roll_number,
  }));
  const topics: AbilityTopic[] = (d.topicWise_data ?? []).map((tp) => ({
    topic: tp.name ?? '',
    served: tp.total_questions_count ?? 0,
    correct: tp.correct_questions_count ?? 0,
    initialTheta: tp.initial_theta ?? 0,
    finalTheta: tp.final_theta ?? 0,
    delta: +(tp.theta_improvement ?? 0).toFixed(2),
    mastery: masteryToneOf(tp.mastery_band || tp.mastery_level),
    acc: Math.round(tp.performance ?? 0),
  }));
  return {
    trend,
    path,
    initialTheta: trend[0] ?? d.initial_avg_theta ?? 0,
    finalTheta: d.overall_theta ?? trend[trend.length - 1] ?? d.final_avg_theta ?? 0,
    growth: +(d.overall_theta_improvement ?? d.theta_improvement ?? 0).toFixed(2),
    abilityScore: +(d.percentage ?? 0).toFixed(2),
    mastery: masteryToneOf(d.mastery_band || d.mastery_level),
    correctCount: d.correct_answered_count ?? 0,
    wrongCount: d.wrong_answered_count ?? 0,
    servedCount: d.total_questions_count ?? 0,
    totalTimeSec: d.total_time ?? 0,
    rank: rankNumber(d.rank),
    percentile: Math.round(d.percentile ?? 0),
    board,
    classAvgAbility: +(d.class_average_ability ?? 0).toFixed(2),
    topics,
  };
};

const mapComputed = (d: ResultsDTO): AdaResultsComputed => {
  const tpq = d.time_per_question ?? [];
  const times = tpq.map((t) => t.time_spent_per_question ?? 0);
  const total = d.total_questions_count ?? tpq.length;
  const correct = d.correct_answered_count ?? 0;
  const totalT = d.total_time ?? times.reduce((a, b) => a + b, 0);
  const byDiff = (d.difficulty_breakdown ?? []).map((x) => ({
    d: x.label ?? DIFF_LABEL[x.level ?? 0] ?? '—',
    c: DIFF_COLOR[x.label ?? ''] ?? ST.warning,
    n: x.attempted ?? 0,
    cc: x.correct ?? 0,
    acc: Math.round(x.percentage ?? 0),
  }));
  const byTopic = (d.topicWise_data ?? [])
    .map((tp) => ({
      topic: tp.name ?? '',
      c: tp.correct_questions_count ?? 0,
      n: tp.total_questions_count ?? 0,
      acc: Math.round(tp.performance ?? 0),
    }))
    .sort((a, b) => b.acc - a.acc);
  const byBloom = (d.bloom_analytics ?? [])
    .filter((b) => (b.total ?? 0) > 0)
    .map((b) => ({
      bloom: b.name ?? '',
      n: b.total ?? 0,
      c: b.correct ?? 0,
      acc: b.total ? Math.round(((b.correct ?? 0) / b.total) * 100) : 0,
    }));
  return {
    total,
    correct,
    wrong: d.wrong_answered_count ?? 0,
    unanswered: d.unanswered_count ?? 0,
    pct: total ? Math.round((correct / total) * 100) : 0,
    peakLabel: d.peak_difficulty ?? '—',
    times,
    totalT,
    avgT: total ? totalT / total : 0,
    fastest: times.length ? Math.min(...times) : 0,
    slowest: times.length ? Math.max(...times) : 1,
    byDiff,
    byTopic,
    byBloom,
    cumTrend: d.cumulative_accuracy ?? [],
    perQ: tpq.map((t) => ({
      correct: t.is_correct === 1,
      skipped: t.is_correct === -1,
      diff: DIFF_LABEL[t.difficulty_level ?? 0] ?? '—',
    })),
    integrityAvailable: !!d.integrity && d.integrity.status !== 'not_available',
    grade: d.grade_achieved?.trim() || null,
    learningEfficiency:
      typeof d.learning_efficiency === 'number' ? Math.round(d.learning_efficiency) : null,
  };
};

export const adaptiveResultsApi = {
  /** Endpoint 1 — the main adaptive results page (ability model + per-tab aggregates). */
  getResults: (testId: number): Promise<AdaptiveResultsVM> =>
    results
      .get<Envelope<ResultsDTO>>('/getStudentAdaptiveTestResults', { params: { test_id: testId } })
      .then((res) =>
        safeMap('results', () => {
          const d = res.data ?? {};
          const title = d.test_details?.name || d.name || 'Adaptive assessment';
          return {
            title,
            ready: d.results !== 0,
            releaseLabel: releaseLabelOf(d.test_details?.results_release_time),
            ab: mapAbility(d),
            d: mapComputed(d),
          };
        }),
      ),

  /** Endpoint 2 — full question review for the Adaptive-Path tab. */
  getReviewQuestions: (testId: number): Promise<AdaptiveReviewQ[]> =>
    results
      .get<Envelope<ReviewQDTO[]>>('/getAdaptiveTestQuestions', { params: { test_id: testId } })
      .then((res) =>
        safeMap('review', () =>
          (res.data ?? []).map((q) => {
            const opts = q.test_questions_options ?? [];
            // Per-option selected_option_id is a 1/0 FLAG (not an id). Fall back to a
            // question-level picked option id if the backend ever sends one.
            const flagged = opts.findIndex((o) => o.selected_option_id === 1);
            const byId =
              q.selected_option_id != null
                ? opts.findIndex((o) => o.id === q.selected_option_id)
                : -1;
            const pickedIdx = flagged >= 0 ? flagged : byId;
            return {
              questionId: q.question_id ?? q.id ?? 0,
              q: q.name ?? '',
              options: opts.map((o) => o.name ?? ''),
              answer: opts.findIndex((o) => o.is_answer === 1),
              picked: pickedIdx >= 0 ? pickedIdx : null,
              sol: q.solution ?? '',
              qImg: q.question_img || undefined,
              optionImgs: opts.map((o) => o.option_img || undefined),
              solImg: q.solution_image || undefined,
            };
          }),
        ),
      ),
};
