// __DEV__ prototype controls — seed a course's progress into a named state so QA can reach
// every screen without playing the whole path. The prototype hard-coded these on its sample
// Operating Systems course; here they're generated from whatever syllabus the course has
// (the "in progress" unit is Unit 3, or the last unit on a shorter course).
import { buildRemediation, initialState, learnItems, topicPct, SL_RULES } from './engine';
import type {
  SLAttempt,
  SLAttemptKind,
  SLCourse,
  SLDecision,
  SLPolicy,
  SLScenarioKey,
  SLScore,
  SLState,
  SLUnit,
} from './types';

export const SL_SCENARIOS: { k: SLScenarioKey; label: string; sub: string }[] = [
  { k: 'fresh', label: 'Fresh start', sub: 'Unit 1 open, everything else locked' },
  { k: 'mid', label: 'Halfway', sub: 'Units 1–2 cleared, Unit 3 in progress' },
  { k: 'remed', label: 'Catch-up', sub: 'Unit 3 assessment at 33%' },
  { k: 'stuck', label: 'Stuck', sub: 'Unit 3 · 3 attempts, no progress' },
  { k: 'done', label: 'All units cleared', sub: 'Course-end assessment open' },
  { k: 'complete', label: 'Course complete', sub: 'Course-end assessment passed' },
];

const ago = (days: number): string => new Date(Date.now() - days * 86_400_000).toISOString();

/** byTopic for a unit, cycling `pattern` over its topics. */
const by = (cuu: SLUnit, pattern: SLScore[], topics?: string[]): Record<string, SLScore> =>
  Object.fromEntries(
    (topics ?? cuu.topics.map((t) => t.name)).map((t, k) => [
      t,
      [...(pattern[k % pattern.length] as SLScore)] as SLScore,
    ]),
  );

const att = (
  kind: SLAttemptKind,
  byTopic: Record<string, SLScore>,
  decision: SLDecision,
  when: string,
): SLAttempt => {
  let c = 0;
  let n = 0;
  Object.values(byTopic).forEach(([a, b]) => {
    c += a;
    n += b;
  });
  return {
    kind,
    byTopic,
    correct: c,
    total: n,
    pct: n ? Math.round((c / n) * 100) : 0,
    decision,
    when,
    qids: [],
    answers: {},
  };
};

const weakOf = (a: SLAttempt): string[] => {
  const w = Object.keys(a.byTopic).filter((t) => (topicPct(a.byTopic[t]) ?? 0) < SL_RULES.pass);
  return w.length ? w : Object.keys(a.byTopic);
};

export const scenarioState = (course: SLCourse, key: SLScenarioKey, policy: SLPolicy): SLState => {
  const st: SLState = { ...initialState(course, policy), scenario: key };
  const N = course.units.length;
  if (key === 'fresh' || N === 0) return st;
  const cu = (i: number): SLUnit => course.units[i] as SLUnit;

  const clear = (i: number, atts: SLAttempt[]): void => {
    const u = st.units[i];
    if (!u) return;
    u.status = 'cleared';
    u.learned = Object.fromEntries(learnItems(cu(i)).map((it) => [it.id, true]));
    u.practiced = true;
    u.attempts = atts;
    u.next = null;
  };
  const clearedFirstTime = (i: number, days: number): void =>
    clear(i, [
      att(
        'assess',
        by(cu(i), [
          [3, 3],
          [2, 3],
        ]),
        'cleared',
        ago(days),
      ),
    ]);
  const clearedOnRetest = (i: number, days: number): void =>
    clear(i, [
      att(
        'assess',
        by(cu(i), [
          [2, 3],
          [2, 3],
        ]),
        'retest',
        ago(days),
      ),
      att(
        'retest',
        by(cu(i), [
          [2, 2],
          [1, 2],
        ]),
        'cleared',
        ago(days),
      ),
    ]);

  if (key === 'done' || key === 'complete') {
    course.units.forEach((_, i) =>
      i === 1 ? clearedOnRetest(i, 14) : clearedFirstTime(i, 21 - i * 4),
    );
    if (key === 'complete') {
      const byTopic: Record<string, SLScore> = {};
      const byUnit: Record<number, SLScore> = {};
      course.units.forEach((u, i) =>
        u.topics.slice(0, 2).forEach((t, k) => {
          // One miss in Unit 2 so the breakdown isn't all green.
          const ok = i === 1 && k === 1 ? 0 : 1;
          byTopic[t.name] = [ok, 1];
          const v = (byUnit[i] ??= [0, 0]);
          v[0] += ok;
          v[1] += 1;
        }),
      );
      const a = att('final', byTopic, 'passed', ago(0));
      a.byUnit = byUnit;
      st.final.attempts = [a];
      st.final.passed = true;
    }
    return st;
  }

  // mid / remed / stuck: the units before `t` are cleared, `t` is the one in progress.
  const t = Math.min(2, N - 1);
  for (let i = 0; i < t; i++) (i === 1 ? clearedOnRetest : clearedFirstTime)(i, 14 - i * 7);
  if (t >= 1 && cu(0).topics[1])
    st.review.push({ unit: 0, topic: cu(0).topics[1]!.name, why: '67% when you cleared Unit 1' });
  if (t >= 2 && cu(1).topics[1])
    st.review.push({ unit: 1, topic: cu(1).topics[1]!.name, why: '50% on your last check' });

  const u = st.units[t]!;
  const cuu = cu(t);
  const items = learnItems(cuu);
  u.status = 'active';
  if (key === 'mid') {
    u.learned = Object.fromEntries(
      items.slice(0, Math.ceil(items.length / 2)).map((it) => [it.id, true]),
    );
    return st;
  }
  u.learned = Object.fromEntries(items.map((it) => [it.id, true]));
  u.practiced = true;
  // Weak topics first in the pattern so even a one-topic unit lands under the floor.
  const a1 = att(
    'assess',
    by(cuu, [
      [0, 2],
      [2, 2],
      [0, 2],
    ]),
    'remediation',
    ago(1),
  );
  u.weak = weakOf(a1);
  if (key === 'remed') {
    a1.when = ago(0);
    u.attempts = [a1];
    u.next = 'remediation';
    u.remediation = buildRemediation(u.weak);
    return st;
  }
  // stuck: 33% → catch-up → 50% reassessment → retest 50% → stuck
  const a2 = att(
    'reassess',
    by(cuu, [
      [0, 2],
      [2, 2],
      [1, 2],
    ]),
    'retest',
    ago(0),
  );
  const a3 = att('retest', by(cuu, [[1, 2]], u.weak), 'stuck', ago(0));
  u.attempts = [a1, a2, a3];
  u.next = 'stuck';
  u.remediation = buildRemediation(u.weak);
  u.remediation.steps.forEach((s) => {
    s.done = true;
  });
  return st;
};
