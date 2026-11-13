// Self-learning read-side helpers. Fixtures are trimmed from a real vapt getPath response
// (course 89659: Module 1 carried, Module 2 stuck after assessment → catch-up → reassessment ×2).
import {
  catchupRoundForAttempt,
  catchupRounds,
  catchupStepOf,
  defaultBlock,
  deUnit,
  flowNext,
  fmtDur,
  isPlayable,
  isWebOnly,
  moduleLabel,
  nextAfterContent,
  partTitle,
  progressLine,
  resultTotalSec,
  roleOf,
  topicRows,
  topicScores,
  triesUsed,
  unitRulesOf,
} from '../flow';
import type { SLBlock, SLPart, SLPartFlow, SLPath, SLResult } from '../types';

const prog = (
  completed: boolean,
  extra: Partial<SLBlock['progress']> = {},
): SLBlock['progress'] => ({
  completed,
  attempts_used: 0,
  attempts_allowed: null,
  open_attempt_id: null,
  last_submitted_attempt_id: null,
  attempts: [],
  score_pct: null,
  passed: null,
  pending_evaluation: false,
  evaluation_failed: false,
  awaiting_release: false,
  time_spent_sec: 0,
  ...extra,
});

const block = (
  id: number,
  role: SLBlock['role'],
  kind: 'content' | 'assessment',
  completed: boolean,
  extra: Partial<SLBlock> = {},
): SLBlock => ({
  id,
  block_type: kind === 'content' ? 'concept_deck' : 'coding',
  block_kind: kind,
  role,
  title: `Block ${id}`,
  instructions: null,
  is_optional: false,
  state: 'open',
  locked_reason: [],
  window: { start_at: null, end_at: null, not_started: false, closed: false },
  progress: prog(completed),
  ...extra,
});

const flow = (f: Partial<SLPartFlow>): SLPartFlow => ({
  status: 'in_progress',
  evaluation: null,
  pass_pct: 70,
  retest_floor: 50,
  best_pct: null,
  attempts_used: 0,
  budget: 3,
  attempts_left: 3,
  attempts: [],
  weak_topics: [],
  shaky_topics: [],
  current_block_id: null,
  can_move_on: false,
  can_request_review: false,
  can_try_once_more: false,
  bonus_used: false,
  suggestions_done: [],
  review_status: null,
  carried: false,
  ...f,
});

const part = (id: number, no: number, blocks: SLBlock[], f: Partial<SLPartFlow>): SLPart => ({
  id,
  unit_no: no,
  title: `Module ${no}`,
  description: null,
  unit_id: null,
  state: f.status === 'locked' ? 'locked' : 'open',
  locked_reason: [],
  progress: { done: 0, total: 0, time_spent_sec: 0, content_time_sec: 0, assessment_time_sec: 0 },
  flow: flow(f),
  blocks,
});

const stuckModule = part(
  8,
  2,
  [
    block(165, 'learn', 'content', true),
    block(173, 'assessment', 'assessment', true),
    block(175, 'catchup', 'content', true),
    block(176, 'catchup', 'content', true),
    block(178, 'reassessment', 'assessment', true),
    block(180, 'catchup', 'content', true),
    block(183, 'reassessment', 'assessment', true),
    block(184, 'stuck', 'content', false, { block_type: 'rich_text' }),
  ],
  {
    status: 'stuck',
    attempts_used: 3,
    attempts_left: 0,
    current_block_id: 184,
    can_move_on: true,
    attempts: [
      {
        attempt_id: 12,
        block_id: 173,
        role: 'assessment',
        pct: 0,
        decision: 'catchup',
        submitted_at: '',
      },
      {
        attempt_id: 28,
        block_id: 178,
        role: 'reassessment',
        pct: 33.33,
        decision: 'catchup',
        submitted_at: '',
      },
      {
        attempt_id: 64,
        block_id: 183,
        role: 'reassessment',
        pct: 0,
        decision: 'stuck',
        submitted_at: '',
      },
    ],
  },
);

const pathOf = (parts: SLPart[]): SLPath => ({
  blueprint: { id: 2, title: 'Path', description: null, start_at: null, end_at: null },
  parts,
  next_block_id: null,
  next_part_id: null,
  summary: {
    parts_total: parts.length,
    parts_completed: 0,
    blocks_total: 0,
    blocks_completed: 0,
    time_spent_sec: 0,
    content_time_sec: 0,
    assessment_time_sec: 0,
  },
  flow: {
    rules: {
      pass_pct: 70,
      retest_floor: 50,
      unit_budget: 3,
      course_end_budget: 3,
      review_below: 60,
      policy: 'advance',
      facilitator: null,
    },
    units_total: parts.length,
    units_cleared: 0,
    units_carried: 0,
    review_list: [],
    course_end: null,
  },
});

describe('self-learning flow helpers', () => {
  it('defaults a missing role from the block kind', () => {
    expect(roleOf(block(1, null, 'content', false))).toBe('learn');
    expect(roleOf(block(2, undefined, 'assessment', false))).toBe('assessment');
  });

  it('groups catch-up blocks into rounds between graded tries', () => {
    const rounds = catchupRounds(stuckModule);
    expect(rounds.map((r) => r.map((b) => b.id))).toEqual([[175, 176], [180]]);
  });

  it('opens a stuck module on the stuck view, not its stuck content block', () => {
    expect(defaultBlock(stuckModule)).toBeNull();
    expect(flowNext(pathOf([stuckModule])).kind).toBe('stuck');
  });

  it('counts submitted-but-undecided graded tries', () => {
    const p = part(
      1,
      1,
      [
        block(10, 'assessment', 'assessment', true, {
          progress: prog(true, {
            attempts: [
              {
                attempt_id: 99,
                attempt_no: 1,
                status: 'submitted',
                released: false,
                score_pct: null,
                passed: null,
                time_spent_sec: 10,
              },
            ],
          }),
        }),
      ],
      { status: 'evaluating', evaluation: { block_id: 10, failed: false } },
    );
    expect(triesUsed(p)).toBe(1);
    expect(flowNext(pathOf([p])).kind).toBe('evaluating');
  });

  it('keeps "next" inside the catch-up', () => {
    const p = part(
      3,
      1,
      [
        block(1, 'learn', 'content', false),
        block(2, 'assessment', 'assessment', true),
        block(3, 'catchup', 'content', true),
        block(4, 'catchup', 'content', false),
        block(5, 'reassessment', 'assessment', false),
      ],
      { status: 'catchup', current_block_id: 4 },
    );
    expect(nextAfterContent(p, 3, false)?.id).toBe(4);
  });

  it('uses the module’s own pass mark', () => {
    const p = part(4, 1, [], { pass_pct: 60, retest_floor: 50, budget: 2 });
    expect(unitRulesOf(pathOf([p]), p)).toEqual({ pass: 60, floor: 50, budget: 2 });
  });

  it('rewrites server "Unit" copy to "Module"', () => {
    expect(deUnit('55% when you cleared Unit 1')).toBe('55% when you cleared Module 1');
    expect(deUnit('Moved on from Unit 2 without clearing')).toBe(
      'Moved on from Module 2 without clearing',
    );
  });

  it('describes progress across tries like the web', () => {
    expect(progressLine(stuckModule.flow?.attempts ?? [], 70)).toBe(
      'No real progress across 3 attempts (0% → 33% → 0%).',
    );
  });

  it('scores topics by the first topic of each question', () => {
    const rows = topicScores([
      { question: { topics: [{ name: 'Loops' }] }, is_correct: true },
      { question: { topics: [{ name: 'Loops' }] }, is_correct: false },
      { question: { topics: [] }, is_correct: true, meta: { topic_name: 'Lists' } },
    ]);
    expect(rows).toEqual([
      { name: 'Loops', correct: 1, total: 2 },
      { name: 'Lists', correct: 1, total: 1 },
    ]);
  });

  it('hides the topic card when no question carries a topic', () => {
    expect(
      topicScores([
        { question: { topics: [] }, is_correct: true },
        { question: {}, is_correct: false },
      ]),
    ).toEqual([]);
  });

  it('opens every assessment type in a player', () => {
    for (const t of ['objective', 'coding', 'curiosity', 'subjective', 'case_study'] as const)
      expect(isPlayable(block(1, 'assessment', 'assessment', false, { block_type: t }))).toBe(true);
    expect(isPlayable(block(2, 'learn', 'content', false))).toBe(false);
  });

  it('keeps video answers web-only', () => {
    const v = block(1, 'assessment', 'assessment', false, { block_type: 'video' });
    expect(isPlayable(v)).toBe(false);
    expect(isWebOnly(v)).toBe(true);
    expect(isWebOnly(block(2, 'assessment', 'assessment', false))).toBe(false);
  });
});

describe('QA sheet fixes', () => {
  it('drops a title that only repeats the module number', () => {
    expect(moduleLabel({ title: 'Module IV', unit_no: 4 })).toBe('Module 4');
    expect(moduleLabel({ title: 'Unit 2', unit_no: 2 })).toBe('Module 2');
    expect(moduleLabel({ title: 'Module 1: Python basics', unit_no: 1 })).toBe(
      'Module 1 · Python basics',
    );
    expect(moduleLabel({ title: 'Control flow', unit_no: 3 })).toBe('Module 3 · Control flow');
    expect(partTitle({ title: 'Unit economics' })).toBe('Unit economics');
    expect(partTitle({ title: 'Module Mix' })).toBe('Module Mix');
  });

  it('splits catch-up rounds at the practice, with no graded block between them', () => {
    const blocks = [
      block(1, 'catchup', 'content', true),
      block(2, 'catchup', 'content', true),
      block(3, 'catchup', 'assessment', true, { block_type: 'objective' }),
      block(4, 'catchup', 'content', false),
      block(5, 'catchup', 'assessment', false, { block_type: 'objective' }),
    ];
    const p = {
      blocks,
      flow: {
        attempts: [
          { attempt_id: 10, decision: 'catchup' },
          { attempt_id: 11, decision: 'catchup' },
        ],
      },
    } as unknown as SLPart;
    expect(catchupRounds(p).map((r) => r.map((b) => b.id))).toEqual([
      [1, 2, 3],
      [4, 5],
    ]);
    expect(catchupStepOf(p, 4)).toMatchObject({ round: 1, k: 1, n: 2 });
    expect(catchupRoundForAttempt(p, 11).map((b) => b.id)).toEqual([4, 5]);
    expect(catchupRoundForAttempt(p, 10).map((b) => b.id)).toEqual([1, 2, 3]);
  });

  it('takes topic scores from the server, once per topic', () => {
    const r = {
      block_type: 'video',
      topics: [
        { id: 1, name: 'Charts', score: 1, max: 15, pct: 6.7 },
        { id: 2, name: ' charts ', score: 2, max: 5 },
      ],
      items: [{ question: null, is_correct: null, meta: { topic_name: 'Charts' } }],
    } as unknown as SLResult;
    expect(topicRows(r)).toEqual([{ name: 'Charts', correct: 3, total: 20 }]);
    // No server topics: a non-objective result has no bars, never a fake 0/1.
    expect(topicRows({ ...r, topics: undefined })).toEqual([]);
  });

  it('lists topics strongest first, like the web', () => {
    const r = {
      block_type: 'objective',
      topics: [
        { id: 1, name: 'Weak', score: 1, max: 4 },
        { id: 2, name: 'Strong', score: 4, max: 4 },
      ],
    } as unknown as SLResult;
    expect(topicRows(r).map((t) => t.name)).toEqual(['Strong', 'Weak']);
  });
});

describe('fmtDur', () => {
  it('keeps seconds under 10 minutes (ISS_062)', () => {
    expect(fmtDur(45)).toBe('45s');
    expect(fmtDur(119)).toBe('1m 59s');
    expect(fmtDur(240)).toBe('4m');
    expect(fmtDur(754)).toBe('12m');
    expect(fmtDur(3725)).toBe('1h 2m');
  });
});

describe('resultTotalSec', () => {
  it('takes the largest of the server time fields (ISS_025, ISS_062)', () => {
    const r = {
      time_spent_sec: 60,
      timing: { total_sec: 900 },
      items: [{ time_spent_sec: 30 }, { time_spent_sec: 40 }],
    } as unknown as SLResult;
    expect(resultTotalSec(r)).toBe(900);
  });
  it('falls back to the per-question sum when the totals are short', () => {
    const r = {
      time_spent_sec: 60,
      items: [{ time_spent_sec: 200 }, { time_spent_sec: 100 }],
    } as unknown as SLResult;
    expect(resultTotalSec(r)).toBe(300);
  });
});
