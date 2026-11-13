// Self-learning — pure read-side helpers over the backend's LearningPath. The backend makes
// every decision; these only pick what to show (MOBILE_HANDOFF_self_learning.md §5–§9, §14,
// §19), mirroring the student web app (flowNext, roleOf, unitRulesOf, the rail, the default
// step). No React, no I/O — unit-tested in __tests__/flow.test.ts.
import { ORANGE, ST, T } from '../theme';
import type {
  SLBlock,
  SLFlowAttempt,
  SLNextKind,
  SLPart,
  SLPartStatus,
  SLPath,
  SLResult,
  SLRole,
  SLRules,
} from './types';

// ───── Rules ─────

export const DEFAULT_RULES: SLRules = {
  pass_pct: 70,
  retest_floor: 50,
  unit_budget: 3,
  course_end_budget: 3,
  review_below: 60,
  policy: 'advance',
  facilitator: null,
};

export const rulesOf = (path: SLPath | null | undefined): SLRules =>
  path?.flow?.rules ?? DEFAULT_RULES;

export interface UnitRules {
  pass: number;
  floor: number;
  budget: number;
}
/** A module's own pass mark / floor / budget win over the blueprint's (web unitRulesOf). */
export const unitRulesOf = (path: SLPath, part: SLPart): UnitRules => {
  const r = rulesOf(path);
  return {
    pass: part.flow?.pass_pct ?? r.pass_pct,
    floor: part.flow?.retest_floor ?? r.retest_floor,
    budget: part.flow?.budget ?? r.unit_budget,
  };
};

export const facOf = (rules: SLRules): string => rules.facilitator?.trim() || 'your faculty';

export const policyLine = (rules: SLRules): string =>
  rules.policy === 'block'
    ? `you stay on that module until it’s cleared or ${facOf(rules)} reviews it`
    : 'you can move on to the next module; the one you left stays on your list as not cleared';

// ───── Text ─────

/** Server strings still say "Unit" (review_list[].why) — students always see "Module". */
export const deUnit = (s: string): string =>
  s
    .replace(/\bUnits\b/g, 'Modules')
    .replace(/\bUnit\b/g, 'Module')
    .replace(/\bunits\b/g, 'modules')
    .replace(/\bunit\b/g, 'module');

/** Many blueprints title a part just "Module I" / "Unit 2" — repeating the "Module 1" we already
 *  show. The prefix is dropped; '' means the title said nothing else (ISS_001, ISS_005). */
const GENERIC_TITLE =
  /^(?:[Mm]odule|MODULE|[Uu]nit|UNIT)\s*[-–—:.#]?\s*(?:[IVXLCDM]+|\d+)(?![A-Za-z])\s*[-–—:·.]*\s*/;
export const partTitle = (p: { title: string }): string =>
  p.title.replace(GENERIC_TITLE, '').trim();
/** "Module 1 · Python basics", or just "Module 1" when the part has no title of its own. */
export const moduleLabel = (p: { title: string; unit_no: number }): string => {
  const t = partTitle(p);
  return t ? `Module ${p.unit_no} · ${t}` : `Module ${p.unit_no}`;
};

export const slJoin = (a: string[]): string =>
  a.length <= 1
    ? (a[0] ?? '')
    : a.length === 2
      ? `${a[0]} and ${a[1]}`
      : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;

/** "these topics" when the list is empty (web copy). */
export const topicsHeadline = (names: string[]): string =>
  names.length === 0 ? 'these topics' : names.length > 2 ? `${names.length} topics` : slJoin(names);

export const isAre = (names: string[]): string => (names.length === 1 ? 'isn’t' : 'aren’t');

export const fmtDur = (sec: number | null | undefined): string => {
  const s = Math.max(0, Math.round(sec ?? 0));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  // Seconds under 10 min — "1m" for 1:59 read as wrong on short attempts (ISS_062).
  if (m < 10) return s % 60 ? `${m}m ${s % 60}s` : `${m}m`;
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
};

/** mm:ss or h:mm:ss for the attempt timer. */
export const fmtClock = (sec: number): string => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};

export const pctRound = (p: number | null | undefined): number => Math.round(p ?? 0);

/** An attempt's total time — the ONE number every result tile / card shows (ISS_025, ISS_062).
 *  The server's fields can disagree (the attempt clock vs the per-question sum), and different
 *  cards used to read different ones; the largest is the time the student actually spent. */
export const resultTotalSec = (r: SLResult): number =>
  Math.max(
    r.timing?.total_sec ?? 0,
    r.time_spent_sec ?? 0,
    (r.items ?? []).reduce((s, it) => s + Math.max(0, it.time_spent_sec ?? 0), 0),
  );

// ───── Colours against a module's marks ─────

export const pctCol = (p: number, pass: number, floor: number): string =>
  p >= pass ? ST.success : p >= floor ? ST.warning : ST.danger;
export const pctSoft = (p: number, pass: number, floor: number): string =>
  p >= pass ? ST.successSoft : p >= floor ? ST.warningSoft : ST.dangerSoft;

// ───── Blocks ─────

/** Missing role: content counts as `learn`, assessment as `assessment` (web roleOf). */
export const roleOf = (b: SLBlock): SLRole =>
  b.role ?? (b.block_kind === 'content' ? 'learn' : 'assessment');

const GRADED: SLRole[] = ['assessment', 'retest', 'reassessment', 'course_end'];
export const isGradedRole = (r: SLRole): boolean => GRADED.includes(r);
export const isGraded = (b: SLBlock): boolean =>
  b.block_kind === 'assessment' && isGradedRole(roleOf(b));

export const isOpen = (b: SLBlock): boolean => b.state !== 'locked';

/** Assessment types the app can run today. Others show a "not in the app yet" card. */
const PLAYERS = ['objective', 'coding', 'curiosity', 'subjective', 'case_study'];
export const isPlayable = (b: SLBlock): boolean =>
  b.block_kind === 'assessment' && PLAYERS.includes(b.block_type);

/** Video answers are taken on the web only — never opened in the app (same rule as the course
 *  page, Activity Wall and Home). The intro explains it and Start shows the web-app alert. */
export const isWebOnly = (b: SLBlock): boolean =>
  b.block_kind === 'assessment' && b.block_type === 'video';
export const WEB_ONLY_VIDEO_MSG =
  'Video Assessments can only be completed on the web app. Please use the web app to attempt and submit this assessment.';

export const ROLE_LABEL: Partial<Record<SLRole, string>> = {
  assessment: 'Module assessment',
  retest: 'Focused retest',
  reassessment: 'Reassessment',
  course_end: 'Course-end assessment',
  practice: 'Practice set',
  catchup: 'Catch-up',
  apply: 'Apply',
};

export const DECISION_LABEL: Record<string, string> = {
  cleared: 'Cleared',
  retest: 'Retest next',
  catchup: 'Catch-up next',
  stuck: 'Stuck',
  passed: 'Passed',
  review: 'Review first',
};

const CONTENT_KIND: Record<string, string> = {
  file: 'File',
  academic_material: 'Material',
  subject_content: 'Material',
  concept_deck: 'Study deck',
  ppt_deck: 'Slides',
  simulation: 'Simulation',
  video_link: 'Video',
  rich_text: 'Reading',
};
const ASSESS_KIND: Record<string, string> = {
  objective: 'Test',
  subjective: 'Written answer',
  coding: 'Coding',
  curiosity: 'Curiosity',
  video: 'Video answer',
  case_study: 'Case study',
};
export const kindLabel = (b: SLBlock): string =>
  b.block_kind === 'content'
    ? (CONTENT_KIND[b.block_type] ?? 'Learning item')
    : b.block_type === 'objective' && b.assessment?.delivery_mode === 'adaptive'
      ? 'Adaptive test'
      : (ASSESS_KIND[b.block_type] ?? 'Assessment');

/** Rail sub-line for a content row: "Deck · 4 cards · 19s" / "Material · optional". */
export const contentSub = (b: SLBlock): string => {
  const parts: string[] = [];
  if (b.block_type === 'concept_deck' && b.content?.card_count)
    parts.push(`Deck · ${b.content.card_count} cards`);
  else parts.push(kindLabel(b));
  if (b.is_optional) parts.push('optional');
  // Time already spent here — not an estimate of the time it takes (ISS_069).
  if (b.progress.time_spent_sec > 0) parts.push(`${fmtDur(b.progress.time_spent_sec)} spent`);
  return parts.join(' · ');
};

/** Questions tile / sub-line: "10 questions", "Up to 50 · adaptive", "1 case". */
export const questionsLabel = (b: SLBlock): string => {
  const a = b.assessment;
  if (b.block_type === 'case_study') return '1 case';
  if (a?.delivery_mode === 'adaptive')
    return a.question_count ? `Up to ${a.question_count} · adaptive` : 'Open-ended · adaptive';
  return a?.question_count ? `${a.question_count}` : '–';
};

// ───── Parts ─────

export const courseEndPartId = (path: SLPath): number | null =>
  path.flow?.course_end?.part_id ?? null;

/** Flow modules, in order — the course-end part is not a module. */
export const unitParts = (path: SLPath): SLPart[] => {
  const ce = courseEndPartId(path);
  return path.parts.filter((p) => p.id !== ce);
};

export const courseEndPart = (path: SLPath): SLPart | null => {
  const ce = courseEndPartId(path);
  return ce == null ? null : (path.parts.find((p) => p.id === ce) ?? null);
};

export const findBlock = (
  path: SLPath,
  blockId: number,
): { part: SLPart; block: SLBlock } | null => {
  for (const part of path.parts) {
    const block = part.blocks.find((b) => b.id === blockId);
    if (block) return { part, block };
  }
  return null;
};

export const statusOf = (p: SLPart): SLPartStatus =>
  p.flow?.status ?? (p.state === 'locked' ? 'locked' : 'in_progress');

const STUCKISH: SLPartStatus[] = ['stuck', 'blocked', 'review_requested'];
export const isStuckish = (s: SLPartStatus): boolean => STUCKISH.includes(s);

export const blocksByRole = (p: SLPart, role: SLRole): SLBlock[] =>
  p.blocks.filter((b) => roleOf(b) === role);
export const learnBlocks = (p: SLPart): SLBlock[] => blocksByRole(p, 'learn');
export const gradedBlocks = (p: SLPart): SLBlock[] => p.blocks.filter(isGraded);

export const learnDone = (p: SLPart): [number, number] => {
  const l = learnBlocks(p);
  return [l.filter((b) => b.progress.completed).length, l.length];
};

/** Graded attempts submitted but not decided yet (result not released). The rail and intro
 *  add these to flow.attempts_used for "attempt k of budget". */
export const undecidedGraded = (p: SLPart): number => {
  const decided = new Set((p.flow?.attempts ?? []).map((a) => a.attempt_id));
  return gradedBlocks(p).reduce(
    (n, b) =>
      n +
      b.progress.attempts.filter((a) => a.status === 'submitted' && !decided.has(a.attempt_id))
        .length,
    0,
  );
};
export const triesUsed = (p: SLPart): number => (p.flow?.attempts_used ?? 0) + undecidedGraded(p);

/** Catch-up rounds in rail order (the web's "Catch-up · round k"). Round k sits after the k-th
 *  decided try that led to it. A round ends at a graded block or at its practice — each round's
 *  mandatory practice comes right after its decks (§15), and the next round's decks can follow
 *  with no graded block in between. */
export const catchupRounds = (p: SLPart): SLBlock[][] => {
  const rounds: SLBlock[][] = [];
  let cur: SLBlock[] | null = null;
  p.blocks.forEach((b) => {
    if (roleOf(b) === 'catchup') {
      if (!cur) {
        cur = [];
        rounds.push(cur);
      }
      cur.push(b);
      if (b.block_kind === 'assessment') cur = null;
    } else if (isGraded(b)) cur = null;
  });
  return rounds;
};

/** Which round a catch-up block is in, and its place there ("Step k of n"). */
export const catchupStepOf = (
  p: SLPart,
  blockId: number,
): { round: number; k: number; n: number; steps: SLBlock[] } | null => {
  const rounds = catchupRounds(p);
  for (let r = 0; r < rounds.length; r += 1) {
    const steps = rounds[r] ?? [];
    const i = steps.findIndex((b) => b.id === blockId);
    if (i >= 0) return { round: r, k: i + 1, n: steps.length, steps };
  }
  return null;
};

/** The round a decided try led to: the n-th "catchup" decision opens round n. */
export const catchupRoundForAttempt = (p: SLPart, attemptId: number): SLBlock[] => {
  const rounds = catchupRounds(p);
  let round = -1;
  for (const a of p.flow?.attempts ?? []) {
    if (a.decision === 'catchup') round += 1;
    if (a.attempt_id === attemptId) break;
  }
  return round >= 0 ? (rounds[round] ?? []) : [];
};

/** "Due" graded block (§7): it has an open attempt, or it's the current step, or it's the
 *  untried module assessment while the module is open. */
export const isDue = (p: SLPart, b: SLBlock): boolean => {
  if (b.progress.open_attempt_id) return true;
  if (p.flow?.current_block_id === b.id) return true;
  return (
    roleOf(b) === 'assessment' &&
    (p.flow?.attempts_used ?? 0) === 0 &&
    b.progress.attempts_used === 0 &&
    isOpen(b)
  );
};

/** The block the module pane opens on (§7.3). null → cleared summary / stuck view. */
export const defaultBlock = (p: SLPart): SLBlock | null => {
  const s = statusOf(p);
  if (s === 'cleared') return null;
  const cur = p.flow?.current_block_id;
  if (isStuckish(s)) return null;
  if (s === 'carried')
    return cur ? (p.blocks.find((b) => b.id === cur && roleOf(b) !== 'stuck') ?? null) : null;
  if (cur) {
    const b = p.blocks.find((x) => x.id === cur);
    if (b) return b;
  }
  return (
    p.blocks.find((b) => isOpen(b) && !b.progress.completed) ??
    p.blocks[p.blocks.length - 1] ??
    null
  );
};

/** Next step after a content step (§8): catch-up stays in catch-up; a revisit goes to the next
 *  open item in rail order; otherwise the next open, unfinished block. */
export const nextAfterContent = (p: SLPart, fromId: number, wasDone: boolean): SLBlock | null => {
  const idx = p.blocks.findIndex((b) => b.id === fromId);
  const from = p.blocks[idx];
  if (!from) return defaultBlock(p);
  const after = p.blocks.slice(idx + 1);
  if (roleOf(from) === 'catchup') {
    return (
      after.find((b) => roleOf(b) === 'catchup' && isOpen(b) && !b.progress.completed) ??
      defaultBlock(p)
    );
  }
  if (wasDone) {
    const nx = after.find((b) => isOpen(b) && roleOf(b) !== 'stuck' && roleOf(b) !== 'catchup');
    if (nx) return nx;
  }
  return (
    after.find(
      (b) =>
        isOpen(b) &&
        !b.progress.completed &&
        !['stuck', 'catchup'].includes(roleOf(b)) &&
        !(isGraded(b) && !isDue(p, b)),
    ) ?? defaultBlock(p)
  );
};

// ───── Module status chip (§19) ─────

export type SLMetaKind =
  | 'locked'
  | 'cleared'
  | 'carried'
  | 'blocked'
  | 'stuck'
  | 'catchup'
  | 'retest'
  | 'evaluating'
  | 'active';
export interface SLUnitMeta {
  k: SLMetaKind;
  label: string;
  fg: string;
  bg: string;
  bd: string;
}

const DANGER = { fg: ST.danger, bg: ST.dangerSoft, bd: ST.danger };
const WARNC = { fg: ST.warning, bg: ST.warningSoft, bd: ST.warning };

export const unitMeta = (p: SLPart, rules: SLRules): SLUnitMeta =>
  statusMeta(statusOf(p), rules.policy, {
    best: p.flow?.best_pct ?? null,
    used: p.flow?.attempts_used ?? 0,
    retryOpen: !!p.flow?.current_block_id,
  });

/** The chip for a module status — also used by the course-page summary (no full part there). */
export const statusMeta = (
  s: SLPartStatus,
  policy: SLRules['policy'],
  x: { best: number | null; used: number; retryOpen?: boolean },
): SLUnitMeta => {
  switch (s) {
    case 'locked':
      return { k: 'locked', label: 'Locked', fg: T.muted, bg: T.chip, bd: T.line };
    case 'cleared':
      return {
        k: 'cleared',
        label: x.best != null ? `Cleared · ${pctRound(x.best)}%` : 'Cleared',
        fg: ST.success,
        bg: ST.successSoft,
        bd: ST.success,
      };
    case 'carried':
      return {
        k: 'carried',
        label: x.retryOpen ? 'Moved on · retry open' : 'Moved on · not cleared',
        ...DANGER,
      };
    case 'blocked':
      return { k: 'blocked', label: 'Blocked · needs review', ...DANGER };
    case 'review_requested':
      return {
        k: 'blocked',
        label: policy === 'block' ? 'Blocked · review requested' : 'Review requested',
        ...DANGER,
      };
    case 'stuck':
      return { k: 'stuck', label: `Stuck · ${x.used} attempts`, ...DANGER };
    case 'retest_due':
      return { k: 'retest', label: 'Retest due', ...WARNC };
    case 'catchup':
      return { k: 'catchup', label: 'Catch-up', ...WARNC };
    case 'reassess_due':
      return { k: 'catchup', label: 'Reassessment due', ...WARNC };
    case 'evaluating':
      return { k: 'evaluating', label: 'Being evaluated', ...WARNC };
    case 'not_started':
      return {
        k: 'active',
        label: 'Not started',
        fg: ORANGE.ink,
        bg: ORANGE.soft,
        bd: ORANGE.solid,
      };
    default:
      return {
        k: 'active',
        label: 'In progress',
        fg: ORANGE.ink,
        bg: ORANGE.soft,
        bd: ORANGE.solid,
      };
  }
};

export const COURSE_END_LABEL: Record<string, string> = {
  locked: 'Locked',
  open: 'Open',
  retake: 'Retake open',
  review: 'Review first',
  stuck: 'Stuck',
  review_requested: 'Review requested',
  passed: 'Passed',
};

// ───── "Up next" (web flowNext, mirrors the backend's next.kind) ─────

export interface SLNext {
  kind: SLNextKind;
  part: SLPart | null;
  block: SLBlock | null;
}

const kindFromRole = (r: SLRole): SLNextKind =>
  r === 'practice'
    ? 'practice'
    : r === 'retest'
      ? 'retest'
      : r === 'catchup'
        ? 'catchup'
        : r === 'reassessment'
          ? 'reassess'
          : r === 'assessment'
            ? 'assess'
            : 'learn';

export const flowNext = (path: SLPath): SLNext => {
  const units = unitParts(path);
  const active = units.find((p) => !['locked', 'cleared', 'carried'].includes(statusOf(p)));
  if (active) {
    const s = statusOf(active);
    const cur = active.flow?.current_block_id;
    const block = cur ? (active.blocks.find((b) => b.id === cur) ?? null) : null;
    if (isStuckish(s)) return { kind: 'stuck', part: active, block: null };
    if (s === 'evaluating') {
      const eb = active.flow?.evaluation?.block_id;
      return {
        kind: 'evaluating',
        part: active,
        block: eb ? (active.blocks.find((b) => b.id === eb) ?? block) : block,
      };
    }
    if (s === 'retest_due') return { kind: 'retest', part: active, block };
    if (s === 'catchup') return { kind: 'catchup', part: active, block };
    if (s === 'reassess_due') return { kind: 'reassess', part: active, block };
    const b = block ?? defaultBlock(active);
    return { kind: b ? kindFromRole(roleOf(b)) : 'learn', part: active, block: b };
  }
  const carried = units.find((p) => statusOf(p) === 'carried');
  if (carried) {
    const cur = carried.flow?.current_block_id;
    return {
      kind: 'carried',
      part: carried,
      block: cur ? (carried.blocks.find((b) => b.id === cur) ?? null) : null,
    };
  }
  const ce = path.flow?.course_end;
  const cePart = courseEndPart(path);
  if (ce && cePart) {
    const k: SLNextKind =
      ce.status === 'passed'
        ? 'complete'
        : ce.status === 'review'
          ? 'finalreview'
          : ce.status === 'stuck' || ce.status === 'review_requested'
            ? 'finalstuck'
            : 'final';
    return { kind: k, part: cePart, block: null };
  }
  return { kind: 'complete', part: units[units.length - 1] ?? null, block: null };
};

export const NEXT_VERB: Record<SLNextKind, string> = {
  learn: 'continue the module content',
  practice: 'practise before the assessment',
  assess: 'take the module assessment',
  retest: 'take the focused retest',
  catchup: 'finish your catch-up',
  reassess: 'take the reassessment',
  evaluating: 'wait for your result',
  stuck: 'see what’s next',
  carried: 'retry a module you moved on from',
  final: 'the course-end assessment',
  finalreview: 'review the flagged topics, then retake the course-end assessment',
  finalstuck: 'see what’s next before the course-end assessment',
  complete: 'nothing left — the course is complete',
};

// ───── Stuck view progress line (§15) ─────

export const progressLine = (atts: SLFlowAttempt[], pass: number): string => {
  const pcts = atts.map((a) => pctRound(a.pct));
  const seq = `${pcts.join('% → ')}%`;
  const n = pcts.length;
  const first = pcts[0] ?? 0;
  const last = pcts[n - 1] ?? 0;
  const prev = pcts[n - 2] ?? last;
  const total = last - first;
  if (total <= 0) return `No real progress across ${n} attempts (${seq}).`;
  if (last - prev <= 0) return `No progress in your last two attempts (${seq}).`;
  if (total < 20) return `A little movement (${seq}), but not enough to clear.`;
  return `You’re improving (${seq}), but not yet at ${pass}%.`;
};

// ───── Result topic bars — first topic of each question (§14.3) ─────

export interface TopicScore {
  name: string;
  correct: number;
  total: number;
  /** The server's percentage (marks can be fractional); else correct ÷ total. */
  pct?: number;
}
export const topicScores = (
  items: {
    question: { topics?: { name?: string }[] } | null;
    is_correct: boolean | null;
    meta?: { topic_name?: string | null } | null;
  }[],
): TopicScore[] => {
  const map = new Map<string, TopicScore>();
  items.forEach((it) => {
    const name = it.meta?.topic_name || it.question?.topics?.[0]?.name || 'General';
    const t = map.get(name) ?? { name, correct: 0, total: 0 };
    t.total += 1;
    if (it.is_correct) t.correct += 1;
    map.set(name, t);
  });
  const rows = [...map.values()];
  // No topic data at all (coding, written …) → no "by topic" card.
  return rows.length === 1 && rows[0]?.name === 'General' ? [] : rows;
};

const normName = (s: string): string => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** "How you did by topic" rows: the marks the SERVER computed per topic (web iX) — never counted
 *  from items, whose is_correct is null for curiosity, video and written (0/1 for every topic).
 *  A topic reported twice (same name, different ids) shows once (ISS_009, ISS_024, ISS_028).
 *  Older results without `topics` fall back to the per-question count, objective only. */
export const topicRows = (r: SLResult): TopicScore[] => {
  if (!r.topics) return r.block_type === 'objective' ? topicScores(r.items ?? []) : [];
  const map = new Map<string, TopicScore>();
  r.topics.forEach((t) => {
    const name = (t.name || t.code || 'Topic').trim();
    const k = normName(name);
    const prev = map.get(k);
    const score = (prev?.correct ?? 0) + (t.score ?? 0);
    const max = (prev?.total ?? 0) + (t.max ?? 0);
    const pct = prev ? undefined : (t.pct ?? undefined);
    map.set(k, {
      name: prev?.name ?? name,
      correct: score,
      total: max,
      ...(pct != null ? { pct } : {}),
    });
  });
  // Strongest first, like the web (ISS_077).
  return [...map.values()].sort((a, b) => topicPct(b) - topicPct(a));
};
export const topicPct = (t: TopicScore): number =>
  t.pct ?? (t.total ? (t.correct / t.total) * 100 : 0);
/** 3, 2.5 — marks without a trailing .0. */
export const fmtMarks = (n: number | null | undefined): string =>
  n == null ? '–' : Number.isInteger(n) ? String(n) : n.toFixed(1);

// ───── Assessment intro: "Before you start" / "How it's graded" (web copy) ─────

export const beforeYouStart = (b: SLBlock): string[] => {
  switch (b.block_type) {
    case 'video':
      return [
        'Your camera and microphone are working.',
        'You’re in a quiet place with good light.',
        'You can face the camera while you answer.',
      ];
    case 'subjective':
      return [
        'Paper and a pen to write your answers.',
        'A phone to photograph your handwritten pages.',
        'Typed or screenshot answers aren’t accepted.',
      ];
    case 'coding':
      return [
        'Check the language selected in the editor before you start.',
        'Run the sample cases before you submit.',
      ];
    case 'case_study':
      return [
        'Read the whole case before you start the discussion.',
        'Discuss every task with the tutor.',
        ...(b.assessment?.time_limit_sec ? [] : ['There’s no time limit — take your time.']),
      ];
    case 'curiosity':
      return ['Read the passage carefully.', 'Ask questions that go beyond what the text says.'];
    default:
      return ['A quiet place where you won’t be interrupted.', 'A stable internet connection.'];
  }
};

export const howGraded = (b: SLBlock): string | null => {
  if (b.block_type === 'objective' && b.assessment?.delivery_mode === 'adaptive') return null;
  switch (b.block_type) {
    case 'objective':
      return 'You get marks for each correct answer. Your score is the marks you earn out of the total.';
    case 'subjective':
      return 'An AI evaluator checks your handwritten answer against the topic’s key points. You’ll see feedback on what you covered and what was missing — model answers aren’t shown.';
    case 'coding':
      return 'Your code is run on test cases, including hidden ones you won’t see. You score for the cases it passes.';
    case 'video':
      return 'An AI evaluator listens to your explanation and scores it for accuracy, clarity, structure and confidence.';
    case 'case_study':
      return 'Your discussion is evaluated on how well you cover the tasks, your analysis, your critical thinking and how you apply ideas to the case.';
    case 'curiosity':
      return 'Each question you ask is scored on how relevant it is, how deep it goes and the kind of thinking it shows.';
    default:
      return null;
  }
};

/** Strip tags for one-line labels (option text, review list). */
export const plain = (html: string | null | undefined): string =>
  (html ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, '’')
    .replace(/\s+/g, ' ')
    .trim();
