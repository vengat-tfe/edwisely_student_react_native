import { sampleBank } from '../course';
import {
  allCleared,
  defaultStep,
  doSuggestion,
  facultyGrant,
  finalLeft,
  finalPending,
  finalQuestions,
  initialState,
  markLearned,
  markPracticed,
  moveOn,
  nextUp,
  pick,
  questionsFor,
  reconcile,
  remedDone,
  requestReview,
  retryCarried,
  scoreOf,
  submitFinal,
  submitUnit,
  summary,
  topicsHeadline,
  tryOnceMore,
  unitMeta,
} from '../engine';
import { scenarioState } from '../scenarios';
import type { SLCourse, SLQuestion, SLState, SLUnit } from '../types';

const unit = (i: number, topics: string[], materials = 0): SLUnit => ({
  unitId: 100 + i,
  no: i + 1,
  name: `Unit ${i + 1}`,
  topics: topics.map((name) => ({ name, cards: 3 })),
  materials: Array.from({ length: materials }, (_, k) => ({
    id: `${i}${k}`,
    title: `Material ${k}`,
    kind: 'PDF',
  })),
  bank: sampleBank(i, topics),
});

const course: SLCourse = {
  csmId: 1,
  name: 'Operating Systems',
  faculty: 'Dr. Rao',
  units: [unit(0, ['A', 'B'], 1), unit(1, ['C', 'D']), unit(2, ['E', 'F', 'G'])],
};
const U = (i: number): SLUnit => course.units[i] as SLUnit;

/** Answers with the first `n` correct and the rest wrong. */
const answers = (qs: SLQuestion[], n: number): Record<number, number> =>
  Object.fromEntries(qs.map((q, k) => [k, k < n ? q.answer : (q.answer + 1) % q.options.length]));

/** All answers right except the questions on `missTopics`. */
const missing = (qs: SLQuestion[], missTopics: string[]): Record<number, number> =>
  Object.fromEntries(
    qs.map((q, k) => [k, missTopics.includes(q.topic) ? (q.answer + 1) % 4 : q.answer]),
  );

/** Learn everything + practise unit `ui`. */
const ready = (s: SLState, ui: number): SLState => {
  let st = s;
  ['d0', 'd1', 'd2', `m${ui}0`].forEach((id) => {
    st = markLearned(course, st, ui, id).state;
  });
  return markPracticed(st, ui);
};

const assess = (
  s: SLState,
  ui: number,
  nCorrect: number,
  kind: 'assess' | 'retest' | 'reassess' = 'assess',
) => {
  const qs = questionsFor(U(ui), s.units[ui]!, kind);
  return submitUnit(s, ui, kind, qs, answers(qs, nCorrect), '2026-10-26T00:00:00.000Z');
};

describe('initial state + where-am-I', () => {
  it('opens Unit 1 only and starts on its first deck', () => {
    const s = initialState(course);
    expect(s.units.map((u) => u.status)).toEqual(['active', 'locked', 'locked']);
    expect(nextUp(course, s)).toEqual({ ui: 0, kind: 'learn', step: 'learn:d0' });
    expect(defaultStep(U(1), s.units[1]!)).toBe('locked');
  });

  it('walks learn → practice → assess', () => {
    let s = initialState(course);
    s = markLearned(course, s, 0, 'd0').state;
    expect(defaultStep(U(0), s.units[0]!)).toBe('learn:d1');
    s = markLearned(course, s, 0, 'd1').state;
    expect(defaultStep(U(0), s.units[0]!)).toBe('learn:m00');
    s = markLearned(course, s, 0, 'm00').state;
    expect(defaultStep(U(0), s.units[0]!)).toBe('practice');
    s = markPracticed(s, 0);
    expect(nextUp(course, s).kind).toBe('assess');
  });

  it('never mutates the input state', () => {
    const s = initialState(course);
    const frozen = JSON.stringify(s);
    markLearned(course, s, 0, 'd0');
    assess(ready(s, 0), 0, 6);
    expect(JSON.stringify(s)).toBe(frozen);
  });
});

describe('topicsHeadline', () => {
  it('names one or two topics, counts three or more', () => {
    expect(topicsHeadline(['A'])).toBe('A');
    expect(topicsHeadline(['A', 'B'])).toBe('A and B');
    expect(topicsHeadline(['A', 'B', 'C', 'D'])).toBe('4 topics');
  });
});

describe('question picking', () => {
  it('round-robins over topics and rotates per attempt', () => {
    const first = pick(U(0), ['A', 'B'], 4, 0);
    expect(first.map((q) => q.topic)).toEqual(['A', 'B', 'A', 'B']);
    const second = pick(U(0), ['A', 'B'], 4, 2);
    expect(second.map((q) => q.id)).not.toEqual(first.map((q) => q.id));
  });

  it('sizes each kind like the prototype', () => {
    const s = initialState(course);
    expect(questionsFor(U(0), s.units[0]!, 'practice')).toHaveLength(4);
    expect(questionsFor(U(0), s.units[0]!, 'assess')).toHaveLength(6);
    expect(finalQuestions(course, s)).toHaveLength(6); // 2 per unit
  });

  it('scores unanswered questions as wrong, per topic', () => {
    const qs = pick(U(0), ['A', 'B'], 4, 0);
    const sc = scoreOf(qs, { 0: qs[0]!.answer });
    expect(sc).toMatchObject({ correct: 1, total: 4, pct: 25, byTopic: { A: [1, 2], B: [0, 2] } });
  });
});

describe('unit assessment decisions', () => {
  it('≥ 70% clears the unit and opens the next', () => {
    const r = assess(ready(initialState(course), 0), 0, 5); // 83%
    expect(r.decision).toBe('cleared');
    expect(r.state.units[0]!.status).toBe('cleared');
    expect(r.state.units[1]!.status).toBe('active');
    expect(nextUp(course, r.state)).toMatchObject({ ui: 1, kind: 'learn' });
  });

  it('puts a topic under 60% on the review list when the unit clears', () => {
    const s = ready(initialState(course), 0);
    const qs = questionsFor(U(0), s.units[0]!, 'assess'); // A,B,A,B,A,B
    // Miss one B → 5/6 = 83%, B at 67%: cleared, nothing for the review list.
    const r1 = submitUnit(s, 0, 'assess', qs, { ...missing(qs, []), 1: (qs[1]!.answer + 1) % 4 });
    expect(r1.decision).toBe('cleared');
    expect(r1.state.review).toEqual([]);
    // 4 A right + B 1 of 2 → 5/6 = 83%, but B at 50% (< 60) goes on the review list.
    const mixed = [...pick(U(0), ['A'], 4, 0), ...pick(U(0), ['B'], 2, 0)];
    const r2 = submitUnit(s, 0, 'assess', mixed, {
      ...missing(mixed, []),
      5: (mixed[5]!.answer + 1) % 4,
    });
    expect(r2.decision).toBe('cleared');
    expect(r2.state.review).toEqual([{ unit: 0, topic: 'B', why: '50% when you cleared Unit 1' }]);
  });

  it('50–69% → a focused retest on the missed topics', () => {
    const s = ready(initialState(course), 0);
    const qs = questionsFor(U(0), s.units[0]!, 'assess');
    const r = submitUnit(s, 0, 'assess', qs, { ...missing(qs, ['B']), 1: qs[1]!.answer }); // A 3/3, B 1/3 → 67%
    expect(r.decision).toBe('retest');
    expect(r.state.units[0]!.weak).toEqual(['B']);
    expect(nextUp(course, r.state).kind).toBe('retest');
    expect(questionsFor(U(0), r.state.units[0]!, 'retest').every((q) => q.topic === 'B')).toBe(
      true,
    );
  });

  it('a failed retest goes to a catch-up, never another retest', () => {
    const r1 = assess(ready(initialState(course), 0), 0, 3); // 50%
    expect(r1.decision).toBe('retest');
    const r2 = assess(r1.state, 0, 2, 'retest'); // 50% on a retest
    expect(r2.decision).toBe('remediation');
  });

  it('< 50% → catch-up (read/watch/practice per weak topic) → reassessment', () => {
    const r = assess(ready(initialState(course), 0), 0, 1); // 17%
    expect(r.decision).toBe('remediation');
    const u = r.state.units[0]!;
    expect(u.remediation!.steps.map((x) => `${x.kind}:${x.topic}`)).toEqual([
      'read:A',
      'watch:A',
      'practice:A',
      'read:B',
      'watch:B',
      'practice:B',
    ]);
    expect(nextUp(course, r.state)).toMatchObject({ kind: 'catchup', step: 'remed:0' });
    let s = r.state;
    for (let k = 0; k < 5; k++) {
      const d = remedDone(s, 0, k);
      expect(d.reassessOpened).toBe(false);
      s = d.state;
    }
    const last = remedDone(s, 0, 5);
    expect(last.reassessOpened).toBe(true);
    expect(last.state.units[0]!.next).toBe('reassess');
    expect(defaultStep(U(0), last.state.units[0]!)).toBe('reassess');
  });

  it('runs out of attempts → stuck; a suggestion earns exactly one more', () => {
    let s = ready(initialState(course), 0);
    s = assess(s, 0, 1).state; // 1 remediation
    s = assess(s, 0, 3, 'reassess').state; // 2 retest
    const r = assess(s, 0, 1, 'retest'); // 3 — budget spent
    expect(r.decision).toBe('stuck');
    expect(nextUp(course, r.state).kind).toBe('stuck');
    expect(unitMeta(r.state.units[0]!, 'advance')).toMatchObject({
      k: 'stuck',
      label: 'Stuck · 3 attempts',
    });
    expect(unitMeta(r.state.units[0]!, 'block')).toMatchObject({
      k: 'blocked',
      label: 'Blocked · needs review',
    });
    s = doSuggestion(r.state, 0, 'ai');
    expect(s.units[0]!.suggestions.ai).toBe(true);
    s = tryOnceMore(s, 0);
    expect(s.units[0]!).toMatchObject({ extra: 1, bonusUsed: true, next: 'reassess' });
    expect(assess(s, 0, 1, 'reassess').decision).toBe('stuck'); // the one extra attempt is used up
  });

  it('advance policy: moving on carries the unit and opens the next', () => {
    let s = ready(initialState(course), 0);
    s = assess(s, 0, 1).state;
    s = assess(s, 0, 1, 'reassess').state;
    s = assess(s, 0, 1, 'reassess').state;
    s = moveOn(s, 0);
    expect(s.units[0]!.status).toBe('carried');
    expect(s.units[1]!.status).toBe('active');
    expect(s.review.map((r) => r.topic)).toEqual(['A', 'B']);
    expect(nextUp(course, s).ui).toBe(1);
    // A carried unit's deck doesn't clear its review entry — only clearing the unit does.
    expect(markLearned(course, s, 0, 'd0').reviewed).toBeNull();
  });

  it('clearing a carried unit later does not re-open anything', () => {
    let s = ready(initialState(course), 0);
    for (let k = 0; k < 3; k++) s = assess(s, 0, 1, k ? 'reassess' : 'assess').state;
    s = moveOn(s, 0);
    s = retryCarried(s, 0);
    expect(s.units[0]!).toMatchObject({ next: 'reassess', extra: 1 });
    const r = assess(s, 0, 6, 'reassess');
    expect(r.decision).toBe('cleared');
    expect(r.state.units.map((u) => u.status)).toEqual(['cleared', 'active', 'locked']);
    expect(r.state.review).toEqual([]);
  });

  it('block policy: a review request, then the facilitator grants an attempt', () => {
    let s = { ...ready(initialState(course, 'block'), 0) };
    for (let k = 0; k < 3; k++) s = assess(s, 0, 1, k ? 'reassess' : 'assess').state;
    s = requestReview(s, 0);
    expect(unitMeta(s.units[0]!, 'block').label).toBe('Blocked · review requested');
    s = facultyGrant(s, 0);
    expect(s.units[0]!).toMatchObject({ request: 'granted', next: 'reassess', extra: 1 });
  });
});

describe('course-end assessment', () => {
  const clearedAll = (): SLState => {
    let s = initialState(course);
    for (let ui = 0; ui < 3; ui++) s = assess(ready(s, ui), ui, 6).state;
    return s;
  };

  it('opens once every unit is cleared', () => {
    const s = clearedAll();
    expect(allCleared(s)).toBe(true);
    expect(nextUp(course, s)).toEqual({ ui: 2, kind: 'final', step: null });
    expect(summary(course, s)).toMatchObject({ onFinal: true, cleared: 3, total: 3 });
  });

  it('a fail flags the missed topics; their decks must be reviewed before the retake', () => {
    const s = clearedAll();
    const qs = finalQuestions(course, s);
    const r = submitFinal(s, qs, missing(qs, ['B', 'E']));
    expect(r.decision).toBe('review');
    expect(r.state.final.attempts[0]!.byUnit).toEqual({ 0: [1, 2], 1: [2, 2], 2: [1, 2] });
    expect(finalPending(r.state)).toEqual([
      { unit: 0, topic: 'B' },
      { unit: 2, topic: 'E' },
    ]);
    expect(nextUp(course, r.state).kind).toBe('finalreview');
    const a = markLearned(course, r.state, 0, 'd1');
    expect(a.reviewed).toBe('B');
    const b = markLearned(course, a.state, 2, 'd0');
    expect(finalPending(b.state)).toEqual([]);
    expect(nextUp(course, b.state).kind).toBe('final');
  });

  it('three fails → stuck; passing completes the course', () => {
    let s = clearedAll();
    for (let k = 0; k < 3; k++) {
      const qs = finalQuestions(course, s);
      s = submitFinal(s, qs, answers(qs, 0)).state;
    }
    expect(s.final.attempts[2]!.decision).toBe('stuck');
    expect(finalLeft(s)).toBe(0);
    expect(nextUp(course, s).kind).toBe('finalstuck');
    const qs = finalQuestions(course, s);
    const won = submitFinal({ ...s, final: { ...s.final, extra: 1 } }, qs, answers(qs, 6));
    expect(won.decision).toBe('passed');
    expect(nextUp(course, won.state).kind).toBe('complete');
  });
});

describe('reconcile (syllabus changed since the state was saved)', () => {
  it('keeps unit progress by unitId, remaps review entries and opens the next unit', () => {
    let s = initialState(course);
    s = assess(ready(s, 0), 0, 6).state;
    s.review = [{ unit: 1, topic: 'C', why: 'x' }];
    // Unit 2 (id 101) removed, a new unit (id 200) appended.
    const next: SLCourse = { ...course, units: [U(0), U(2), { ...unit(3, ['H']), unitId: 200 }] };
    const r = reconcile(next, s, [100, 101, 102]);
    expect(r.units.map((u) => u.status)).toEqual(['cleared', 'active', 'locked']);
    expect(r.review).toEqual([]);
  });

  it('returns the saved state untouched when nothing changed', () => {
    const s = initialState(course);
    expect(reconcile(course, s, [100, 101, 102])).toBe(s);
  });
});

describe('dev scenarios', () => {
  it.each([
    ['fresh', 'learn', 0],
    ['mid', 'learn', 2],
    ['remed', 'catchup', 2],
    ['stuck', 'stuck', 2],
    ['done', 'final', 2],
    ['complete', 'complete', 2],
  ] as const)('%s lands on %s', (key, kind, ui) => {
    const s = scenarioState(course, key, 'advance');
    expect(nextUp(course, s)).toMatchObject({ kind, ui });
  });
});
