// Self-learning rules engine — pure functions, no React, no I/O. Ported 1:1 from the
// prototype's SL_RULES / slDefaultStep / slNext / slUnitMeta / submit… so the mobile flow
// and the web module make the same decisions. Every transition takes a state and returns a
// NEW state (the input is never mutated) plus whatever the UI needs to react (decision,
// attempt index, a toast).
//
//   ≥ pass         unit cleared, next unit opens
//   floor..pass    another assessment: a short retest on the topics missed
//   < floor        a catch-up built from the weak topics, then a reassessment
//   attempts used  stuck: suggestions, then the college policy decides —
//                  'advance' (move on, unit stays "not cleared") or 'block'
import { ORANGE, ST, T } from '../theme';
import type {
  SLAttempt,
  SLAttemptKind,
  SLCourse,
  SLDecision,
  SLFinalState,
  SLFlaggedTopic,
  SLLearnItem,
  SLNext,
  SLNextKind,
  SLPolicy,
  SLQuestion,
  SLRemediation,
  SLRules,
  SLScore,
  SLState,
  SLStep,
  SLSuggestionKey,
  SLUnit,
  SLUnitMeta,
  SLUnitState,
} from './types';

export const SL_RULES: SLRules = { pass: 70, retestFloor: 50, maxAttempts: 3, finalMaxAttempts: 3 };

export const SL_KIND_LABEL: Record<SLAttemptKind, string> = {
  assess: 'Unit assessment',
  retest: 'Focused retest',
  reassess: 'Reassessment',
  final: 'Course-end assessment',
};
export const SL_DECISION_LABEL: Record<SLDecision, string> = {
  cleared: 'Cleared',
  retest: 'Retest next',
  remediation: 'Catch-up next',
  stuck: 'Stuck',
  passed: 'Passed',
  review: 'Review, then retake',
};

/** Topics under this % when a unit clears go on the review list. */
const SHAKY_PCT = 60;

const clone = <S>(s: S): S => JSON.parse(JSON.stringify(s)) as S;
const nowIso = (): string => new Date().toISOString();

// ───── Small helpers ─────

/** "A", "A and B", "A, B and C" */
export const slJoin = (a: string[]): string =>
  a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;

/** Topics named in a headline: the names for one or two, a count beyond that (real
 *  syllabus names are long — the full list is in the table below the headline). */
export const topicsHeadline = (topics: string[]): string =>
  topics.length > 2 ? `${topics.length} topics` : slJoin(topics);

export const topicPct = (v: SLScore | undefined): number | null =>
  v && v[1] ? Math.round((v[0] / v[1]) * 100) : null;

/** Step string → its parts. `learn:d0` → ['learn', 'd0']; `assess` → ['assess', null]. */
export const parseStep = (step: SLStep): [string, string | null] => {
  const i = step.indexOf(':');
  return i < 0 ? [step, null] : [step.slice(0, i), step.slice(i + 1)];
};
export const stepIndex = (step: SLStep): number => Number(parseStep(step)[1]);

export const learnItems = (cuu: SLUnit): SLLearnItem[] => [
  ...cuu.topics.map(
    (t, k): SLLearnItem => ({
      id: `d${k}`,
      kind: 'deck',
      title: t.name,
      sub:
        t.cards != null ? `Study deck · ${t.cards} card${t.cards === 1 ? '' : 's'}` : 'Study deck',
      topic: t.name,
    }),
  ),
  ...cuu.materials.map(
    (m): SLLearnItem => ({
      id: `m${m.id}`,
      kind: 'material',
      title: m.title,
      sub: `${m.kind}${m.mins ? ` · ${m.mins} min` : ''}`,
      material: m,
    }),
  ),
];

/** Learn item id of the study deck for `topic`, or null. */
export const deckItemId = (cuu: SLUnit, topic: string): string | null => {
  const k = cuu.topics.findIndex((t) => t.name === topic);
  return k >= 0 ? `d${k}` : null;
};

export const unitLearned = (cuu: SLUnit, u: SLUnitState): [number, number] => {
  const items = learnItems(cuu);
  return [items.filter((it) => u.learned[it.id]).length, items.length];
};

// ───── Question picking ─────

/** Round-robin over topics, rotated by `offset`, so every attempt draws fresh questions. */
export const pick = (
  cuu: SLUnit,
  topics: string[],
  count: number,
  offset: number,
): SLQuestion[] => {
  const groups = topics.map((t) => cuu.bank.filter((q) => q.topic === t)).filter((g) => g.length);
  const rot = groups.map((g) => {
    const o = offset % g.length;
    return g.slice(o).concat(g.slice(0, o));
  });
  const out: SLQuestion[] = [];
  let r = 0;
  while (out.length < count && rot.some((g) => g.length > r)) {
    rot.forEach((g) => {
      const q = g[r];
      if (out.length < count && q) out.push(q);
    });
    r++;
  }
  return out;
};

export type SLQuizKind = 'practice' | 'assess' | 'retest' | 'reassess';

export const questionsFor = (cuu: SLUnit, u: SLUnitState, kind: SLQuizKind): SLQuestion[] => {
  const all = cuu.topics.map((t) => t.name);
  if (kind === 'practice') return pick(cuu, all, 4, 3);
  if (kind === 'retest') return pick(cuu, u.weak.length ? u.weak : all, 4, u.attempts.length + 1);
  return pick(cuu, all, 6, u.attempts.length * 2);
};

export const remedQuestions = (cuu: SLUnit, topic: string): SLQuestion[] =>
  pick(cuu, [topic], 3, 1);

/** Course-end: 2 questions from every unit, a fresh set each attempt. */
export const finalQuestions = (course: SLCourse, S: SLState): SLQuestion[] => {
  const off = S.final.attempts.length;
  return course.units.flatMap((cuu) =>
    pick(
      cuu,
      cuu.topics.map((t) => t.name),
      2,
      off * 2 + 1,
    ),
  );
};

// ───── Budgets ─────

export const budget = (u: SLUnitState): number => SL_RULES.maxAttempts + u.extra;
export const attemptsLeft = (u: SLUnitState): number => budget(u) - u.attempts.length;
export const best = (u: SLUnitState): number => u.attempts.reduce((m, a) => Math.max(m, a.pct), 0);
export const finalBudget = (S: SLState): number => SL_RULES.finalMaxAttempts + S.final.extra;
export const finalLeft = (S: SLState): number => finalBudget(S) - S.final.attempts.length;
export const finalPending = (S: SLState): SLFlaggedTopic[] =>
  S.final.flagged.filter((f) => !S.final.reviewed[`${f.unit}|${f.topic}`]);
export const allCleared = (S: SLState): boolean => S.units.every((u) => u.status === 'cleared');

// ───── Initial state ─────

export const blankUnit = (i: number): SLUnitState => ({
  status: i === 0 ? 'active' : 'locked',
  learned: {},
  practiced: false,
  attempts: [],
  next: 'assess',
  weak: [],
  remediation: null,
  extra: 0,
  bonusUsed: false,
  suggestions: {},
  request: null,
});

export const blankFinal = (): SLFinalState => ({
  attempts: [],
  flagged: [],
  reviewed: {},
  extra: 0,
  bonusUsed: false,
  suggestions: {},
  request: null,
  passed: false,
});

export const initialState = (course: SLCourse, policy: SLPolicy = 'advance'): SLState => ({
  policy,
  units: course.units.map((_, i) => blankUnit(i)),
  review: [],
  final: blankFinal(),
});

/** Re-fit a saved state onto the current syllabus. Unit states are matched by unitId, new
 *  units start blank, and the first unit after a cleared/carried run is (re)opened so a
 *  syllabus edit never leaves the student with nothing open. */
export const reconcile = (course: SLCourse, saved: SLState, savedUnitIds: number[]): SLState => {
  const ids = course.units.map((u) => u.unitId);
  if (ids.length === savedUnitIds.length && ids.every((id, i) => id === savedUnitIds[i]))
    return saved;
  const byId = new Map(savedUnitIds.map((id, i) => [id, saved.units[i]]));
  const units = course.units.map((cu, i) => clone(byId.get(cu.unitId) ?? blankUnit(i)));
  units.forEach((u, i) => {
    if (u.status !== 'locked') return;
    const prev = units[i - 1];
    if (i === 0 || (prev && (prev.status === 'cleared' || prev.status === 'carried')))
      u.status = 'active';
  });
  // Review/flag entries point at a unit INDEX — move them to the unit's new index, and drop
  // the ones whose unit left the syllabus.
  const remap = <R extends { unit: number }>(r: R): R | null => {
    const id = savedUnitIds[r.unit];
    const ni = id == null ? -1 : ids.indexOf(id);
    return ni >= 0 ? { ...r, unit: ni } : null;
  };
  return {
    ...clone(saved),
    units,
    review: saved.review.map(remap).filter((r): r is NonNullable<typeof r> => r != null),
    final: {
      ...clone(saved.final),
      flagged: saved.final.flagged.map(remap).filter((r): r is SLFlaggedTopic => r != null),
      reviewed: {},
    },
  };
};

// ───── Where the student is ─────

export const defaultStep = (cuu: SLUnit, u: SLUnitState): SLStep => {
  if (u.status === 'locked') return 'locked';
  if (u.next === 'stuck') return 'stuck';
  if (u.next === 'remediation') {
    const k = u.remediation ? u.remediation.steps.findIndex((s) => !s.done) : -1;
    return k >= 0 ? `remed:${k}` : 'reassess';
  }
  if (u.next === 'retest') return 'retest';
  if (u.next === 'reassess') return 'reassess';
  if (u.status === 'cleared' || u.status === 'carried') return 'cleared';
  const it = learnItems(cuu).find((x) => !u.learned[x.id]);
  if (it) return `learn:${it.id}`;
  if (!u.practiced) return 'practice';
  return 'assess';
};

/** Steps that open a full-screen player over the unit page (vs a step page of their own). */
export const isPlayerStep = (step: SLStep | null): boolean =>
  !!step && (step.startsWith('learn:') || step.startsWith('remed:') || step === 'practice');

/** What the hero card on the path should push the student towards. */
export const nextUp = (course: SLCourse, S: SLState): SLNext => {
  const ui = S.units.findIndex((u) => u.status === 'active');
  if (ui < 0) {
    const carried = S.units.findIndex((u) => u.status === 'carried');
    if (carried >= 0)
      return {
        ui: carried,
        kind: 'carried',
        step: defaultStep(course.units[carried] as SLUnit, S.units[carried] as SLUnitState),
      };
    const F = S.final;
    const last = F.attempts[F.attempts.length - 1];
    const li = S.units.length - 1;
    if (F.passed) return { ui: li, kind: 'complete', step: null };
    if (last && last.decision === 'stuck' && finalLeft(S) <= 0)
      return { ui: li, kind: 'finalstuck', step: null };
    if (last && finalPending(S).length) return { ui: li, kind: 'finalreview', step: null };
    return { ui: li, kind: 'final', step: null };
  }
  const step = defaultStep(course.units[ui] as SLUnit, S.units[ui] as SLUnitState);
  const kind: SLNextKind = step.startsWith('learn:')
    ? 'learn'
    : step.startsWith('remed:')
      ? 'catchup'
      : (step as SLNextKind);
  return { ui, kind, step };
};

export const unitMeta = (u: SLUnitState, policy: SLPolicy): SLUnitMeta => {
  if (u.status === 'locked')
    return { k: 'locked', label: 'Locked', fg: T.muted, bg: T.chip, bd: T.line };
  if (u.status === 'cleared')
    return {
      k: 'cleared',
      label: `Cleared · ${best(u)}%`,
      fg: ST.success,
      bg: ST.successSoft,
      bd: ST.success,
    };
  if (u.status === 'carried')
    return {
      k: 'carried',
      label: u.next === 'reassess' ? 'Moved on · retry open' : 'Moved on · not cleared',
      fg: ST.danger,
      bg: ST.dangerSoft,
      bd: ST.danger,
    };
  if (u.next === 'stuck')
    return policy === 'block'
      ? {
          k: 'blocked',
          label: u.request === 'pending' ? 'Blocked · review requested' : 'Blocked · needs review',
          fg: ST.danger,
          bg: ST.dangerSoft,
          bd: ST.danger,
        }
      : {
          k: 'stuck',
          label: `Stuck · ${u.attempts.length} attempts`,
          fg: ST.danger,
          bg: ST.dangerSoft,
          bd: ST.danger,
        };
  if (u.next === 'remediation')
    return { k: 'catchup', label: 'Catch-up', fg: ST.warning, bg: ST.warningSoft, bd: ST.warning };
  if (u.next === 'reassess')
    return {
      k: 'catchup',
      label: 'Reassessment due',
      fg: ST.warning,
      bg: ST.warningSoft,
      bd: ST.warning,
    };
  if (u.next === 'retest')
    return { k: 'retest', label: 'Retest due', fg: ST.warning, bg: ST.warningSoft, bd: ST.warning };
  return { k: 'active', label: 'In progress', fg: ORANGE.ink, bg: ORANGE.soft, bd: ORANGE.solid };
};

const NEXT_WHAT: Record<SLNextKind, string> = {
  learn: 'continue the unit content',
  practice: 'practise before the assessment',
  assess: 'take the unit assessment',
  retest: 'take the focused retest',
  catchup: 'finish your catch-up',
  reassess: 'take the reassessment',
  stuck: 'see what to try next',
  carried: 'retry a unit you moved on from',
  cleared: 'start the next unit',
  final: 'the course-end assessment',
  finalreview: 'review the flagged topics, then retake the course-end assessment',
  finalstuck: 'see what to try before the course-end assessment',
  complete: 'nothing left — the course is complete',
};

export interface SLSummary {
  onFinal: boolean;
  cleared: number;
  total: number;
  unit: SLUnit;
  unitNo: number;
  kind: SLNextKind;
  what: string;
  meta: SLUnitMeta;
  statuses: SLUnitMeta[];
}

/** Course-page summary for the entry cards (course list, Overview, Study). */
export const summary = (course: SLCourse, S: SLState): SLSummary => {
  const nx = nextUp(course, S);
  return {
    onFinal: ['final', 'finalreview', 'finalstuck', 'complete'].includes(nx.kind),
    cleared: S.units.filter((u) => u.status === 'cleared').length,
    total: S.units.length,
    unit: course.units[nx.ui] as SLUnit,
    unitNo: nx.ui + 1,
    kind: nx.kind,
    what: NEXT_WHAT[nx.kind],
    meta: unitMeta(S.units[nx.ui] as SLUnitState, S.policy),
    statuses: S.units.map((u) => unitMeta(u, S.policy)),
  };
};

// ───── Scoring ─────

export const scoreOf = (
  qs: SLQuestion[],
  ans: Record<number, number>,
): Pick<SLAttempt, 'byTopic' | 'correct' | 'total' | 'pct'> => {
  const byTopic: Record<string, SLScore> = {};
  let correct = 0;
  qs.forEach((q, k) => {
    const v = (byTopic[q.topic] ??= [0, 0]);
    v[1]++;
    if (ans[k] === q.answer) {
      v[0]++;
      correct++;
    }
  });
  return {
    byTopic,
    correct,
    total: qs.length,
    pct: qs.length ? Math.round((correct / qs.length) * 100) : 0,
  };
};

export const buildRemediation = (topics: string[]): SLRemediation => ({
  topics: topics.slice(),
  steps: topics.flatMap((t) => [
    { kind: 'read' as const, topic: t, title: `${t} — recap deck`, mins: 6, done: false },
    {
      kind: 'watch' as const,
      topic: t,
      title: `${t} — explained another way`,
      mins: 10,
      done: false,
    },
    {
      kind: 'practice' as const,
      topic: t,
      title: `${t} — targeted practice`,
      mins: 8,
      done: false,
    },
  ]),
});

// ───── Transitions ─────

const unitAt = (S: SLState, ui: number): SLUnitState => {
  const u = S.units[ui];
  if (!u) throw new Error(`self-learning: no unit at index ${ui}`);
  return u;
};
const unlockNext = (S: SLState, ui: number): void => {
  const nx = S.units[ui + 1];
  if (nx && nx.status === 'locked') nx.status = 'active';
};
const addReview = (S: SLState, ui: number, topics: string[], why: string): void => {
  topics.forEach((t) => {
    if (!S.review.some((r) => r.unit === ui && r.topic === t))
      S.review.push({ unit: ui, topic: t, why });
  });
};

/** A learn item finished. A study deck also ticks off a matching course-end flag and
 *  review-list entry; `reviewed` is set when it did (the UI toasts it). */
export const markLearned = (
  course: SLCourse,
  S0: SLState,
  ui: number,
  itemId: string,
): { state: SLState; reviewed: string | null } => {
  const S = clone(S0);
  const u = unitAt(S, ui);
  const it = learnItems(course.units[ui] as SLUnit).find((x) => x.id === itemId);
  u.learned[itemId] = true;
  let reviewed: string | null = null;
  if (it && it.kind === 'deck' && it.topic) {
    const key = `${ui}|${it.topic}`;
    if (S.final.flagged.some((f) => `${f.unit}|${f.topic}` === key) && !S.final.reviewed[key]) {
      S.final.reviewed[key] = true;
      reviewed = it.topic;
    }
    if (u.status !== 'carried' && S.review.some((r) => r.unit === ui && r.topic === it.topic)) {
      S.review = S.review.filter((r) => !(r.unit === ui && r.topic === it.topic));
      reviewed = it.topic;
    }
  }
  return { state: S, reviewed };
};

export const markPracticed = (S0: SLState, ui: number): SLState => {
  const S = clone(S0);
  unitAt(S, ui).practiced = true;
  return S;
};

/** A graded unit attempt (assessment / retest / reassessment) submitted. */
export const submitUnit = (
  S0: SLState,
  ui: number,
  kind: Exclude<SLAttemptKind, 'final'>,
  qs: SLQuestion[],
  ans: Record<number, number>,
  when: string = nowIso(),
): { state: SLState; decision: SLDecision; attemptIndex: number } => {
  const S = clone(S0);
  const u = unitAt(S, ui);
  const sc = scoreOf(qs, ans);
  const weak = Object.keys(sc.byTopic).filter(
    (t) => (topicPct(sc.byTopic[t]) ?? 0) < SL_RULES.pass,
  );
  const weakT = weak.length ? weak : Object.keys(sc.byTopic);
  const att: SLAttempt = {
    kind,
    ...sc,
    decision: 'stuck',
    when,
    qids: qs.map((q) => q.id),
    answers: { ...ans },
  };
  u.attempts.push(att);
  let decision: SLDecision;
  if (sc.pct >= SL_RULES.pass) decision = 'cleared';
  else if (attemptsLeft(u) <= 0) decision = 'stuck';
  else if (kind !== 'retest' && sc.pct >= SL_RULES.retestFloor) decision = 'retest';
  else decision = 'remediation';
  att.decision = decision;

  if (decision === 'cleared') {
    const wasCarried = u.status === 'carried';
    u.status = 'cleared';
    u.next = null;
    u.request = null;
    S.review = S.review.filter((r) => r.unit !== ui);
    const shaky = Object.keys(sc.byTopic).filter((t) => (topicPct(sc.byTopic[t]) ?? 0) < SHAKY_PCT);
    if (shaky.length)
      addReview(
        S,
        ui,
        shaky,
        `${Math.min(...shaky.map((t) => topicPct(sc.byTopic[t]) ?? 0))}% when you cleared Unit ${ui + 1}`,
      );
    // A carried unit already opened the next one when the student moved on.
    if (!wasCarried) unlockNext(S, ui);
  } else if (decision === 'retest') {
    u.next = 'retest';
    u.weak = weakT;
  } else if (decision === 'remediation') {
    u.next = 'remediation';
    u.weak = weakT;
    u.remediation = buildRemediation(weakT);
  } else {
    u.next = 'stuck';
    u.weak = weakT;
  }
  return { state: S, decision, attemptIndex: u.attempts.length - 1 };
};

/** A course-end attempt submitted. Missed (unit, topic) pairs are flagged for review. */
export const submitFinal = (
  S0: SLState,
  qs: SLQuestion[],
  ans: Record<number, number>,
  when: string = nowIso(),
): { state: SLState; decision: SLDecision; attemptIndex: number } => {
  const S = clone(S0);
  const F = S.final;
  const sc = scoreOf(qs, ans);
  const byUnit: Record<number, SLScore> = {};
  const flagged: SLFlaggedTopic[] = [];
  qs.forEach((q, k) => {
    const v = (byUnit[q.unit] ??= [0, 0]);
    v[1]++;
    if (ans[k] === q.answer) v[0]++;
    else if (!flagged.some((f) => f.unit === q.unit && f.topic === q.topic))
      flagged.push({ unit: q.unit, topic: q.topic });
  });
  const att: SLAttempt = {
    kind: 'final',
    ...sc,
    byUnit,
    decision: 'review',
    when,
    qids: qs.map((q) => q.id),
    answers: { ...ans },
  };
  F.attempts.push(att);
  let decision: SLDecision;
  if (sc.pct >= SL_RULES.pass) {
    decision = 'passed';
    F.passed = true;
    F.flagged = [];
    F.reviewed = {};
    F.request = null;
  } else {
    decision = finalLeft(S) <= 0 ? 'stuck' : 'review';
    F.flagged = flagged;
    F.reviewed = {};
  }
  att.decision = decision;
  return { state: S, decision, attemptIndex: F.attempts.length - 1 };
};

/** A catch-up step finished. `reassessOpened` = this was the last open step. */
export const remedDone = (
  S0: SLState,
  ui: number,
  k: number,
): { state: SLState; reassessOpened: boolean } => {
  const S = clone(S0);
  const u = unitAt(S, ui);
  const step = u.remediation?.steps[k];
  if (!u.remediation || !step) return { state: S, reassessOpened: false };
  step.done = true;
  const opened = u.next === 'remediation' && u.remediation.steps.every((s) => s.done);
  if (opened) u.next = 'reassess';
  return { state: S, reassessOpened: opened };
};

/** A "what to try instead" suggestion finished. ui = null → the course-end. */
export const doSuggestion = (S0: SLState, ui: number | null, key: SLSuggestionKey): SLState => {
  const S = clone(S0);
  (ui == null ? S.final : unitAt(S, ui)).suggestions[key] = true;
  return S;
};

/** Spend the suggestion-earned bonus attempt (stuck unit → reassessment). */
export const tryOnceMore = (S0: SLState, ui: number): SLState => {
  const S = clone(S0);
  const u = unitAt(S, ui);
  u.extra += 1;
  u.bonusUsed = true;
  u.next = 'reassess';
  return S;
};

/** 'advance' policy (or a facilitator decision): leave the unit not cleared and open the next. */
export const moveOn = (S0: SLState, ui: number, fromFaculty = false): SLState => {
  const S = clone(S0);
  const u = unitAt(S, ui);
  u.status = 'carried';
  u.next = 'stuck';
  if (fromFaculty) u.request = 'moved';
  unlockNext(S, ui);
  addReview(S, ui, u.weak, `Moved on from Unit ${ui + 1} without clearing`);
  return S;
};

/** Ask the facilitator to review. ui = null → the course-end. */
export const requestReview = (S0: SLState, ui: number | null): SLState => {
  const S = clone(S0);
  (ui == null ? S.final : unitAt(S, ui)).request = 'pending';
  return S;
};

/** Facilitator grants a stuck/blocked unit one more attempt. */
export const facultyGrant = (S0: SLState, ui: number): SLState => {
  const S = clone(S0);
  const u = unitAt(S, ui);
  u.extra += 1;
  u.request = 'granted';
  u.next = 'reassess';
  return S;
};

/** One more course-end attempt — earned from a suggestion, or granted by the facilitator. */
export const finalOnceMore = (S0: SLState, fromFaculty: boolean): SLState => {
  const S = clone(S0);
  S.final.extra += 1;
  if (fromFaculty) S.final.request = 'granted';
  else S.final.bonusUsed = true;
  return S;
};

/** Retry a unit the student moved on from — each retry gives one attempt. */
export const retryCarried = (S0: SLState, ui: number): SLState => {
  const S = clone(S0);
  const u = unitAt(S, ui);
  u.extra += 1;
  u.next = 'reassess';
  return S;
};

export const setPolicy = (S0: SLState, policy: SLPolicy): SLState => ({ ...clone(S0), policy });

// ───── Display helpers ─────

/** Score → semantic color against the pass / retest marks (prototype slPctCol/slPctSoft). */
export const pctCol = (p: number): string =>
  p >= SL_RULES.pass ? ST.success : p >= SL_RULES.retestFloor ? ST.warning : ST.danger;
export const pctSoft = (p: number): string =>
  p >= SL_RULES.pass ? ST.successSoft : p >= SL_RULES.retestFloor ? ST.warningSoft : ST.dangerSoft;

export interface SLListSummary {
  /** "Unit 2 of 5" · "course-end" · "complete" */
  where: string;
  chip: string;
  fg: string;
  bg: string;
}

/** Course-LIST row: needs only the saved progress (no syllabus fetch per course card).
 *  No saved progress yet → Unit 1 of `unitsCount`, in progress (the fresh-start state). */
export const listSummary = (S: SLState | undefined, unitsCount: number): SLListSummary => {
  const fresh = unitMeta(blankUnit(0), 'advance');
  if (!S || S.units.length === 0)
    return { where: `Unit 1 of ${unitsCount}`, chip: fresh.label, fg: fresh.fg, bg: fresh.bg };
  if (S.final.passed)
    return { where: 'complete', chip: 'Done', fg: ST.success, bg: ST.successSoft };
  let ui = S.units.findIndex((u) => u.status === 'active');
  if (ui < 0) ui = S.units.findIndex((u) => u.status === 'carried');
  if (ui < 0) {
    const m = unitMeta(S.units[S.units.length - 1] as SLUnitState, S.policy);
    return { where: 'course-end', chip: m.label, fg: m.fg, bg: m.bg };
  }
  const m = unitMeta(S.units[ui] as SLUnitState, S.policy);
  return { where: `Unit ${ui + 1} of ${S.units.length}`, chip: m.label, fg: m.fg, bg: m.bg };
};
