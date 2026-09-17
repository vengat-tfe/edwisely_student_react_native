// Pure compute for the results screens (transcribed 1:1 from the prototype's
// objComputed / adaComputed).
import { ADA_RESULT, OBJ_RESULT } from '../data/results';
import { ST, T } from '../theme';
import type {
  AbilityBoardEntry,
  AbilityModel,
  AbilityMastery,
  AbilityPathEntry,
  AbilityTopic,
  AdaResultEntry,
  Difficulty,
} from '../types';

export interface ObjComputed {
  N: number;
  correct: number;
  wrong: number;
  skipped: number;
  marks: number;
  pct: number;
  passed: boolean;
  accAtt: number;
  timeUsed: number;
  bySection: { name: string; total: number; correct: number; pct: number }[];
  byTopic: { k: string; total: number; correct: number; pct: number }[];
  byBloom: { k: string; total: number; correct: number; pct: number }[];
  weakTopic?: { k: string; total: number; correct: number; pct: number };
  avgT: number;
  median: number;
  slowestI: number;
  fastestI: number;
  // Fastest / slowest question straight from the API `time` block (authoritative). `*Sec` is the
  // time in seconds; `*Order` is the 1-based question number (0 when the API sent nothing). The
  // `*I` indices above are kept for the chart / pace-note; the Time tiles read these instead, since
  // perQ can be misaligned with the API's `order` (which caused the "undefineds" bug).
  fastestSec: number;
  fastestOrder: number;
  slowestSec: number;
  slowestOrder: number;
  maxPerQ: number;
  perQ: number[];
  /** Question NUMBER (backend `order`) per bar, aligned with `perQ`/`status` — the Time chart's
   *  x-axis label (was a plain 1-based index). */
  orders: number[];
  ans: (number | null)[];
  penalty: number; // total negative marks (authoritative from the API results)
  status: number[]; // per-question answer_status: 1 correct · 0 wrong · -1 skipped
}

const BLOOM_ORDER = ['Remember', 'Understand', 'Apply', 'Analyze', 'Evaluate', 'Create'];

export const objComputed = (): ObjComputed => {
  const A = OBJ_RESULT;
  const N = A.questions.length;
  const ans = A.answers;
  const perQ = A.perQ;
  let correct = 0;
  let wrong = 0;
  let skipped = 0;
  A.questions.forEach((q, i) => {
    const ua = ans[i];
    if (ua == null) skipped += 1;
    else if (ua === q.answer) correct += 1;
    else wrong += 1;
  });
  const marks = +(correct * A.marksPerQ - wrong * A.negativeMark).toFixed(2);
  const pct = Math.round((marks / A.totalMarks) * 100);
  const passed = pct >= A.passPct;
  const accAtt = correct + wrong ? Math.round((correct / (correct + wrong)) * 100) : 0;
  const timeUsed = perQ.reduce((a, b) => a + b, 0);
  const bySection = A.sections.map((s) => {
    let t = 0;
    let c = 0;
    for (let i = s.from; i <= s.to && i < N; i += 1) {
      t += 1;
      const ua = ans[i];
      if (ua != null && ua === A.questions[i]!.answer) c += 1;
    }
    return { name: s.name, total: t, correct: c, pct: t ? Math.round((c / t) * 100) : 0 };
  });
  const grp = (
    key: 'topic' | 'bloom',
  ): { k: string; total: number; correct: number; pct: number }[] => {
    const m: Record<string, { total: number; correct: number }> = {};
    A.questions.forEach((q, i) => {
      const k = q[key] || 'General';
      m[k] = m[k] || { total: 0, correct: 0 };
      m[k]!.total += 1;
      const ua = ans[i];
      if (ua != null && ua === q.answer) m[k]!.correct += 1;
    });
    return Object.entries(m).map(([k, v]) => ({
      k,
      total: v.total,
      correct: v.correct,
      pct: Math.round((v.correct / v.total) * 100),
    }));
  };
  const byTopic = grp('topic').sort((a, b) => b.pct - a.pct);
  const byBloom = grp('bloom').sort((a, b) => BLOOM_ORDER.indexOf(a.k) - BLOOM_ORDER.indexOf(b.k));
  const weakTopic = [...byTopic].sort((a, b) => a.pct - b.pct)[0];
  const answeredT = A.questions
    .map((_, i) => (ans[i] == null ? null : perQ[i]))
    .filter((x): x is number => x != null && x > 0);
  const avgT = answeredT.length ? answeredT.reduce((a, b) => a + b, 0) / answeredT.length : 0;
  const sortedT = [...answeredT].sort((a, b) => a - b);
  const median = sortedT.length
    ? sortedT.length % 2
      ? sortedT[(sortedT.length - 1) / 2]!
      : (sortedT[sortedT.length / 2 - 1]! + sortedT[sortedT.length / 2]!) / 2
    : 0;
  const ansIdx = A.questions.map((_, i) => (ans[i] == null ? -1 : i)).filter((i) => i >= 0);
  const slowestI = ansIdx.length
    ? ansIdx.reduce((a, b) => (perQ[b]! > perQ[a]! ? b : a), ansIdx[0]!)
    : -1;
  const fastestI = ansIdx.length
    ? ansIdx.reduce((a, b) => (perQ[b]! < perQ[a]! ? b : a), ansIdx[0]!)
    : -1;
  const maxPerQ = Math.max(1, ...perQ);
  const penalty = +(wrong * A.negativeMark).toFixed(2);
  const status = A.questions.map((q, i) => {
    const ua = ans[i];
    return ua == null ? -1 : ua === q.answer ? 1 : 0;
  });
  return {
    N,
    correct,
    wrong,
    skipped,
    marks,
    pct,
    passed,
    accAtt,
    timeUsed,
    bySection,
    byTopic,
    byBloom,
    weakTopic,
    avgT,
    median,
    slowestI,
    fastestI,
    // Mock/demo path has no API `time` block → derive from perQ/index.
    fastestSec: fastestI >= 0 ? (perQ[fastestI] ?? 0) : 0,
    fastestOrder: fastestI >= 0 ? fastestI + 1 : 0,
    slowestSec: slowestI >= 0 ? (perQ[slowestI] ?? 0) : 0,
    slowestOrder: slowestI >= 0 ? slowestI + 1 : 0,
    maxPerQ,
    perQ,
    // Mock/demo path has no server `order` → a simple 1-based sequence.
    orders: A.questions.map((_, i) => i + 1),
    ans,
    penalty,
    status,
  };
};

export interface AdaComputed {
  total: number;
  correct: number;
  pct: number;
  peakLabel: string;
  times: number[];
  totalT: number;
  avgT: number;
  fastest: number;
  slowest: number;
  byDiff: { d: string; c: string; n: number; cc: number; acc: number }[];
  byTopic: { topic: string; c: number; n: number; acc: number }[];
  byBloom: { bloom: string; n: number; c: number; acc: number }[];
  trend: number[];
  H: AdaResultEntry[];
}

export const adaComputed = (): AdaComputed => {
  const H = ADA_RESULT.history;
  const total = H.length;
  const correct = H.filter((h) => h.correct).length;
  const pct = total ? Math.round((correct / total) * 100) : 0;
  const rank: Record<string, number> = { Easy: 1, Medium: 2, Hard: 3 };
  const peak = H.reduce((mx, h) => Math.max(mx, rank[h.d] ?? 0), 0);
  const peakLabel = ['—', 'Easy', 'Medium', 'Hard'][peak] ?? '—';
  const times = H.map((h) => (h.timeMs || 0) / 1000);
  const totalT = times.reduce((a, b) => a + b, 0);
  const avgT = total ? totalT / total : 0;
  const fastest = times.length ? Math.min(...times) : 0;
  const slowest = times.length ? Math.max(...times) : 1;
  const DIFFS = [
    { d: 'Easy', c: ST.success },
    { d: 'Medium', c: ST.warning },
    { d: 'Hard', c: ST.danger },
  ];
  const byDiff = DIFFS.map((o) => {
    const rs = H.filter((h) => h.d === o.d);
    const cc = rs.filter((h) => h.correct).length;
    return {
      d: o.d,
      c: o.c,
      n: rs.length,
      cc,
      acc: rs.length ? Math.round((cc / rs.length) * 100) : 0,
    };
  }).filter((x) => x.n > 0);
  const tMap: Record<string, { c: number; n: number }> = {};
  H.forEach((h) => {
    const k = h.topic || 'General';
    tMap[k] = tMap[k] || { c: 0, n: 0 };
    tMap[k]!.n += 1;
    if (h.correct) tMap[k]!.c += 1;
  });
  const byTopic = Object.entries(tMap)
    .map(([k, v]) => ({ topic: k, c: v.c, n: v.n, acc: Math.round((v.c / v.n) * 100) }))
    .sort((a, b) => b.acc - a.acc);
  const BL = ['Understand', 'Apply', 'Analyze'];
  const bMap: Record<string, { c: number; n: number }> = {};
  H.forEach((h) => {
    const k = h.bloom || 'Apply';
    bMap[k] = bMap[k] || { c: 0, n: 0 };
    bMap[k]!.n += 1;
    if (h.correct) bMap[k]!.c += 1;
  });
  const byBloom = BL.filter((b) => bMap[b]).map((b) => ({
    bloom: b,
    n: bMap[b]!.n,
    c: bMap[b]!.c,
    acc: Math.round((bMap[b]!.c / bMap[b]!.n) * 100),
  }));
  let cum = 0;
  const trend = H.map((h, i) => {
    if (h.correct) cum += 1;
    return Math.round((cum / (i + 1)) * 100);
  });
  return {
    total,
    correct,
    pct,
    peakLabel,
    times,
    totalT,
    avgT,
    fastest,
    slowest,
    byDiff,
    byTopic,
    byBloom,
    trend,
    H,
  };
};

export const accColor = (p: number): string =>
  p >= 75 ? ST.success : p >= 50 ? ST.warning : ST.danger;
export const fmtT = (s: number): string =>
  s >= 60 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : `${Math.round(s)}s`;

// ── Adaptive ability model (transcribed 1:1 from the prototype's abilityModel) ──
// An adaptive test measures ability and how much it grew — not percent correct.
// Ability is difficulty-adjusted (theta), so it never belongs in a % ring.
export const TH_MIN = -3;
export const TH_MAX = 3;
export const clampT = (t: number): number => Math.max(TH_MIN, Math.min(TH_MAX, t));
const toAbility = (t: number): number =>
  Math.round(((clampT(t) - TH_MIN) / (TH_MAX - TH_MIN)) * 100 * 100) / 100;
export const fmtTheta = (t: number): string => (t >= 0 ? '+' : '') + Number(t).toFixed(2);
export const fmtMMSS = (sec: number): string => {
  const m = Math.floor((sec || 0) / 60);
  const x = Math.round((sec || 0) % 60);
  return `${m}:${String(x).padStart(2, '0')}`;
};
const qTheta = (d: Difficulty): number => (d === 'Easy' ? -1 : d === 'Hard' ? 1 : 0);
const masteryOf = (th: number, served: number): AbilityMastery =>
  !served
    ? { label: 'Unknown', tone: T.mutedSoft }
    : th >= 1
      ? { label: 'Advanced', tone: ST.success }
      : th >= 0.2
        ? { label: 'Proficient', tone: ST.success }
        : th >= -0.8
          ? { label: 'Developing', tone: ST.warning }
          : { label: 'Beginning', tone: ST.danger };

const hashS = (s: string): number => {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
};
// Small deterministic PRNG so the synthetic cohort is STABLE per test (same seed →
// same peers). ⚠️ UI-only placeholder: a real class leaderboard/percentile must come
// from the backend — swap `abilityModel`'s cohort block when the adaptive API lands.
const rngS = (seed: string): (() => number) => {
  let h = hashS(seed) || 1;
  return () => {
    h = (h * 1664525 + 1013904223) >>> 0;
    return h / 4294967296;
  };
};

const COHORT_FIRST = [
  'Aarav',
  'Diya',
  'Kabir',
  'Ananya',
  'Rohan',
  'Esha',
  'Arjun',
  'Lakshmi',
  'Meera',
  'Nikhil',
  'Priya',
  'Tanvi',
  'Vihaan',
  'Ishaan',
  'Sara',
  'Karan',
  'Neel',
  'Aditi',
  'Yash',
  'Pari',
  'Ojas',
  'Kiran',
  'Tara',
  'Rishi',
];
const COHORT_LAST = [
  'Sharma',
  'Nair',
  'Singh',
  'Reddy',
  'Patil',
  'Bhatia',
  'Khan',
  'Iyer',
  'Menon',
  'Verma',
  'Rao',
  'Joshi',
];
const CLASS_SEC: Record<string, number> = { Easy: 25, Medium: 50, Hard: 90 };

/** Rebuilds the ability trajectory from what the engine served: each item's
 *  difficulty IS the target it aimed at, and the estimate steps up/down per answer. */
export const abilityModel = (
  history: AdaResultEntry[],
  startDiff: Difficulty,
  seed: string,
): AbilityModel => {
  let th = qTheta(startDiff || 'Medium');
  const trend: number[] = [+th.toFixed(3)];
  const path: AbilityPathEntry[] = history.map((h, k) => {
    const thetaValue = qTheta(h.d);
    const step = 0.3 * (1.6 / Math.sqrt(k + 1.6));
    th = clampT(h.correct ? th + step : th - step);
    trend.push(+th.toFixed(3));
    return {
      order: k + 1,
      thetaValue,
      isCorrect: !!h.correct,
      state: h.correct ? 'correct' : 'wrong',
      timeSec: (h.timeMs || 0) / 1000,
      classSec: CLASS_SEC[h.d] ?? 50,
      h,
    };
  });
  const initialTheta = trend[0]!;
  const finalTheta = trend[trend.length - 1]!;
  const correctCount = history.filter((h) => h.correct).length;
  // A synthetic cohort to place the student in (UI-only — see rngS note above).
  const rng = rngS(`${seed || 'ada'}|cohort`);
  const peers: Omit<AbilityBoardEntry, 'rank'>[] = COHORT_FIRST.map((fn, i) => {
    let b = 0;
    for (let k = 0; k < 6; k += 1) b += rng();
    return {
      id: `p${i}`,
      name: `${fn} ${COHORT_LAST[Math.floor(rng() * COHORT_LAST.length)]}`,
      abilityScore: toAbility(clampT((b - 3) * 0.8)),
      served: Math.max(5, Math.round(history.length * (0.55 + rng() * 0.75))),
      you: false,
    };
  });
  const me: Omit<AbilityBoardEntry, 'rank'> = {
    id: 'you',
    name: 'You',
    abilityScore: toAbility(finalTheta),
    served: history.length,
    you: true,
  };
  const board: AbilityBoardEntry[] = [...peers, me]
    .sort((a, b) => b.abilityScore - a.abilityScore)
    .map((p, i) => ({ ...p, rank: i + 1 }));
  const rank = board.find((p) => p.you)!.rank;
  const percentile = Math.round(((board.length - rank) / Math.max(1, board.length - 1)) * 100);
  const classAvgAbility =
    Math.round((board.reduce((a, p) => a + p.abilityScore, 0) / board.length) * 100) / 100;
  // Per topic: theta movement plus the count behind it.
  const tm: Record<string, { th: number[]; c: number; n: number }> = {};
  path.forEach((p) => {
    const k = p.h?.topic || 'General';
    tm[k] = tm[k] || { th: [], c: 0, n: 0 };
    tm[k]!.th.push(p.thetaValue);
    tm[k]!.n += 1;
    if (p.isCorrect) tm[k]!.c += 1;
  });
  const topics: AbilityTopic[] = Object.entries(tm)
    .map(([topic, v]) => {
      const i0 = v.th[0]!;
      const i1 = v.th[v.th.length - 1]!;
      return {
        topic,
        served: v.n,
        correct: v.c,
        initialTheta: i0,
        finalTheta: i1,
        delta: +(i1 - i0).toFixed(2),
        mastery: masteryOf(i1, v.n),
        acc: Math.round((v.c / v.n) * 100),
      };
    })
    .sort((a, b) => b.served - a.served);
  return {
    trend,
    path,
    initialTheta,
    finalTheta,
    growth: +(finalTheta - initialTheta).toFixed(2),
    abilityScore: toAbility(finalTheta),
    mastery: masteryOf(finalTheta, history.length),
    correctCount,
    wrongCount: history.length - correctCount,
    servedCount: history.length,
    totalTimeSec: path.reduce((a, p) => a + p.timeSec, 0),
    rank,
    percentile,
    board,
    classAvgAbility,
    topics,
  };
};
