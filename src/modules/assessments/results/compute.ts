// Pure compute for the results screens (transcribed 1:1 from the prototype's
// objComputed / adaComputed).
import { ADA_RESULT, OBJ_RESULT } from '../data/results';
import { ST } from '../theme';
import type { AdaResultEntry } from '../types';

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
  maxPerQ: number;
  perQ: number[];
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
    maxPerQ,
    perQ,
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
