// Challenges endpoints. These live on the DEFAULT host (studenthackathon.edwisely
// .com/challenges on staging, studentapp.edwisely.com on prod) — same backend as
// auth — so we use the shared `api` directly. The axios client injects the Bearer
// token and throws on in-body error status, so each call just unwraps `data`.
// DTO→view-model mapping happens here so screens stay thin.
//
// Source: CHALLENGES_MOBILE_HANDOFF.md (2026-10-13). ⚠️ The companion Postman
// collection ships NO saved response bodies this time, so the mappers below are
// written defensively (see the note at the top of types.ts).
//
// TWO response conventions (handoff §1):
//   • everything except judge0/* → HTTP 200 always, real status as an INT in the
//     body. `bodyErrorStatus` in the client turns that into a thrown ApiError.
//   • judge0/*                   → REAL HTTP codes, body `status` is a STRING. The
//     202 passes through as success (a string never trips the in-body check); a
//     404/409/422/429/5xx throws from the HTTP layer. Use `judge0Message` to get
//     the server's own copy out of it.
import { ApiError, api } from '@core/api';
import { logger } from '@core/utils';

import { decodeEntities, htmlToOneLine, htmlToPlain } from '../html';

import type {
  ChallengeEnvelope,
  ChallengeType,
  CodingCardVM,
  CodingDetailDTO,
  CodingDetailVM,
  CodingExampleDTO,
  CodingLangVM,
  CodingSubmissionDTO,
  CodingSubmissionVM,
  CodingTestResultVM,
  HeatCellVM,
  HomeDataDTO,
  HomeVM,
  Judge0ResultDTO,
  Judge0ResultVM,
  Judge0SubmissionType,
  Judge0SubmitBody,
  Judge0TicketDTO,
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
  QodSubmitDTO,
  QodSubmitVM,
} from '../types';
import type { CodeMirrorLanguage } from '@core/components';

// Same fixed-boundary multipart trick auth uses — the backend reads raw form
// fields; plain values here never contain the boundary.
const BOUNDARY = '----EdwiselyFormBoundary7MA4YWxkTrZu0gW';
const FORM_HEADERS = { 'Content-Type': `multipart/form-data; boundary=${BOUNDARY}` };
const form = (fields: Record<string, string>): string =>
  `${Object.entries(fields)
    .map(([k, v]) => `--${BOUNDARY}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`)
    .join('')}--${BOUNDARY}--\r\n`;

/** The past-questions filter that belongs to each tab (handoff §2). The old
 *  All/Aptitude/Coding chips are gone — the TAB does the filtering now. */
export const FILTER_FOR: Record<ChallengeType, 'aptitude' | 'coding'> = {
  qod: 'aptitude',
  coding: 'coding',
};

// ── small mapping helpers ───────────────────────────────────────────────────
/**
 * A backend 0/1 flag, read tolerantly.
 *
 * The docs say these are ints, but we had no saved response bodies to check against,
 * and a `=== 1` test silently reads `"1"` or `true` as FALSE. For `coding_enabled`
 * that failure mode is invisible and total: no tab, so no coding card anywhere on the
 * page, indistinguishable from a college that genuinely isn't enabled. Explicitly
 * false-y strings still map to false, so this can't turn an off flag on.
 */
const flag = (v: unknown): boolean =>
  v === 1 || v === true || v === '1' || v === 'true' || v === 'True' || v === 'yes';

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
 * The API is 1-BASED everywhere: `selected_answer`/`answer`/`correct_answer` are the
 * option NUMBER (1 = first option … N = last), and submit sends the same 1-based
 * number. null / 0 / out-of-range (e.g. -1 = "not answered") → null.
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

/** Whole days from now until `iso`, or null when it isn't a usable date. Ceil, so
 *  "ends later today" reads as 1 day left rather than 0. */
const daysUntil = (iso: string | null | undefined): number | null => {
  if (!iso) return null;
  const end = Date.parse(iso.replace(' ', 'T'));
  if (!Number.isFinite(end)) return null;
  return Math.max(0, Math.ceil((end - Date.now()) / 86_400_000));
};

// ── DTO → view-model mappers ────────────────────────────────────────────────
// NOTE: mappers MUST be null-safe. They run inside the query's promise chain, so
// any thrown TypeError escapes as a RAW error (not an ApiError) and surfaces as a
// confusing "unknown" error. `qod`/`coding_challenge`/`stats` can all legitimately
// be null (no question today, nothing assigned, the other tab), so guard all.
const mapHome = (d: HomeDataDTO, requested: ChallengeType): HomeVM => {
  const lb = d?.leaderboard;
  const qod = d?.qod;
  const stats = d?.stats;
  const coding = d?.coding_challenge;
  // Render from what the server SERVED, not what we asked for: `coding` falls back to
  // `qod` SILENTLY for a college without the coding flow (handoff §5.1). Falling back
  // to `requested` (not a hard 'qod') keeps the coding tab working against a backend
  // that hasn't shipped the `challenge_type` echo yet.
  const servedType: ChallengeType = d?.challenge_type ?? requested;

  // Dev-only one-liner. The coding tab is gated entirely on `coding_enabled`, and when
  // it doesn't appear there is otherwise NO way to tell "college not enabled" from
  // "field missing / wrong type / wrong environment" from the client. Read it off Metro
  // or `adb logcat`, grep "[challenges:home]".
  logger.info(
    `[challenges:home] requested=${requested} served=${servedType} ` +
      `coding_enabled=${JSON.stringify(d?.coding_enabled)} (${typeof d?.coding_enabled}) ` +
      `coding_challenge=${coding ? `id ${coding.id}` : 'null'} ` +
      `qod=${qod ? `id ${qod.id}` : 'null'} stats.streak=${JSON.stringify(stats?.streak)}`,
  );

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
          xp: lb?.your_xp ?? 0,
          streak: lb?.your_streak ?? 0,
          self: true,
          placeholder: lb?.your_xp == null && lb?.your_streak == null,
        };

  const days = d?.heatmap?.days ?? [];
  const heat: HeatCellVM[] = days.map((x) => ({
    // Binary now — the Less/More intensity scale is gone (handoff §5.6).
    on: (x?.total_activity ?? 0) > 0 || flag(x?.is_active),
    future: flag(x?.is_future),
  }));

  // Per-tab streak: `stats.streak` is the field to use. The apt_/challenge_ pair is
  // the pre-release fallback (only one side is filled per tab).
  const streak =
    stats?.streak ?? (servedType === 'coding' ? stats?.challenge_streak : stats?.apt_streak) ?? 0;
  const bestStreak =
    stats?.best_streak ??
    (servedType === 'coding' ? stats?.challenge_best_streak : stats?.apt_best_streak) ??
    0;

  return {
    servedType,
    codingEnabled: flag(d?.coding_enabled),
    // null ⇒ the hub hides the QOD card (no question today, or we're on the coding tab).
    qod: qod
      ? {
          id: qod.id ?? 0,
          topic: qod.topic ?? '',
          xp: qod.xp ?? 0,
          // Handoff §5.1: use the per-tab `stats.streak`; the qod object's own
          // `streak` is the fallback for a backend that hasn't shipped it yet.
          streak: stats?.streak ?? qod.streak ?? 0,
          isAnswered: flag(qod.is_answered),
        }
      : null,
    // null ⇒ the hub hides the coding card (nothing assigned, or private to another college).
    coding: coding
      ? ({
          id: coding.id ?? 0,
          title: htmlToOneLine(coding.title || coding.topic || '') || 'This week’s problem',
          // `||` (not `??`) so an empty-string topic falls back to the title.
          topic: htmlToOneLine(coding.topic || coding.category_name || coding.title || ''),
          xp: coding.xp ?? coding.points ?? 20,
          streak: coding.current_streak ?? streak,
          isAttempted: flag(coding.is_attempted),
          daysLeft: daysUntil(coding.end_time),
        } satisfies CodingCardVM)
      : null,
    stats: {
      streak,
      attempted: stats?.total_solved ?? 0,
      accuracy: Math.round(stats?.accuracy ?? 0),
      xpFromDaily: stats?.xp_from_daily ?? 0,
      rank: stats?.class_rank ?? 0,
      bestStreak,
    },
    heat,
    // Row labels = the first week's day_labels. The window is now four WHOLE Mon→Sun
    // weeks, so these are stable — but still read them from the payload rather than
    // hard-coding M–S, in case the window definition moves again.
    heatDayLabels: days.slice(0, 7).map((x) => (x?.day_label ?? '').trim()),
    heatActiveDays: d?.heatmap?.active_days ?? 0,
    // Denominator for the "active days" counter: non-future days only.
    heatDaysSoFar:
      d?.heatmap?.days_so_far ??
      (heat.some((c) => c.future) ? heat.filter((c) => !c.future).length : heat.length),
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

/** The submit response carries the reveal (answer + solution) AND the outcome, so the
 *  solve screen no longer needs a second round trip to grade the attempt. */
const mapQodSubmit = (d: QodSubmitDTO): QodSubmitVM => {
  const options = d?.options ?? [];
  const selectedIndex = toIndex(d?.selected_answer ?? null, options);
  const correctIndex = toIndex(d?.answer ?? null, options);
  return {
    // Three INDEPENDENT signals from the same response, because this one boolean is
    // what decides whether the student sees "Correct!" or "Not quite": the explicit
    // flag, the XP actually awarded (20 only on a correct answer), and the revealed
    // answer matching their pick. A missing `correctly_answered` would otherwise
    // silently grade every answer wrong.
    correctlyAnswered:
      d?.correctly_answered === 1 ||
      (d?.xp_earned ?? 0) > 0 ||
      (correctIndex != null && correctIndex === selectedIndex),
    selectedIndex,
    correctIndex,
    solution: d?.solution ? d.solution : null,
    xpEarned: d?.xp_earned ?? 0,
    dayStreak: d?.day_streak ?? 0,
    // Already an ordinal string from the backend ("3rd"), or "-" when unranked.
    rankLabel: (d?.leaderboard_rank ?? '-').trim() || '-',
  };
};

const mapPast = (p: PastQuestionDTO): PastQuestionVM => {
  const opts = Array.isArray(p?.options) ? p.options : [];
  const sol = p?.solution ?? '';
  const coding = p?.type === 'coding';
  return {
    id: `${coding ? 'c' : 'q'}${String(p?.id ?? '')}-${p?.date ?? ''}`,
    date: p?.date ?? '',
    kind: coding ? 'coding' : 'aptitude',
    topic: htmlToOneLine(p?.topic ?? ''),
    // A coding entry's name is faculty HTML; an aptitude one is LaTeX that the math
    // renderer handles, so only flatten the coding side.
    question: {
      value: coding ? htmlToPlain(p?.name ?? '') : (p?.name ?? ''),
      image: p?.question_image || undefined,
    },
    options: opts.length > 0 ? opts.map(toMath) : null,
    yourAns: toIndex(p?.selected_answer ?? null, opts),
    correct: toIndex(p?.correct_answer ?? null, opts),
    isCorrect: p?.is_correct === 1,
    solutionUrl: isUrl(sol) ? sol.trim() : null,
    solutionText: !isUrl(sol) && sol ? sol : null,
    // Coding entries carry the graded submission instead of options/solution.
    score: coding && typeof p?.score === 'number' ? Math.round(p.score) : null,
    submissionStatus: coding ? p?.submission_status || null : null,
    submittedCode: coding ? p?.submitted_code || null : null,
    language: coding ? p?.language || null : null,
  };
};

// ── coding detail ───────────────────────────────────────────────────────────
/**
 * The four languages judge0 runs, keyed by the detail payload's `language_id`.
 *
 * `name` is the CANONICAL label, used INSTEAD of the payload's `language_name`: the web
 * client labels its chips from the id the same way, so a payload that calls 44 "C" (or
 * "C++14 [GCC]") can't make the two platforms disagree about what a challenge offers.
 *
 * `slug` is what the submit body's `language` field takes — the numeric `compiler_id`
 * was dropped from that contract (see the note on Judge0SubmitBody).
 */
const JUDGE0_LANGS: Record<number, { name: string; slug: string; cm: CodeMirrorLanguage }> = {
  10: { name: 'Java', slug: 'java', cm: 'java' },
  11: { name: 'C', slug: 'c', cm: 'c' },
  44: { name: 'C++', slug: 'cpp', cm: 'cpp' },
  116: { name: 'Python', slug: 'python', cm: 'python' },
};

/** A stored submission names its language rather than carrying its id on some payloads. */
const ID_BY_SUBMISSION_LANG: Record<string, number> = {
  java: 10,
  c: 11,
  'c++': 44,
  cpp: 44,
  python: 116,
  'python 3': 116,
};

/** `examples` may arrive as objects (either key spelling) or as one prose string. */
const mapExamples = (
  ex: CodingExampleDTO[] | string | null | undefined,
): { in: string; out: string; note: string }[] => {
  if (!ex) return [];
  if (typeof ex === 'string') return ex.trim() ? [{ in: ex.trim(), out: '', note: '' }] : [];
  if (!Array.isArray(ex)) return [];
  return ex.map((e) => ({
    in: String(e?.input ?? e?.in ?? '').trim(),
    out: String(e?.output ?? e?.out ?? '').trim(),
    note: String(e?.explanation ?? e?.note ?? '').trim(),
  }));
};

/** `constraints` may arrive as a list or as one newline-separated string. */
const mapConstraints = (c: string[] | string | null | undefined): string[] => {
  if (!c) return [];
  if (Array.isArray(c)) return c.map((x) => String(x ?? '').trim()).filter(Boolean);
  return String(c)
    .split(/\r?\n|·/)
    .map((x) => x.trim())
    .filter(Boolean);
};

/** 15 Accepted · 11 Wrong Answer · 12 TLE · 13 MLE · 14 Runtime/System · 3 Compile. */
const VERDICTS: Record<number, string> = {
  3: 'Compilation Error',
  11: 'Wrong Answer',
  12: 'Time Limit Exceeded',
  13: 'Memory Limit Exceeded',
  14: 'Runtime Error',
  15: 'Accepted',
};
const verdictOf = (code: number | undefined, name: string | undefined): string =>
  (name ?? '').trim() || VERDICTS[code ?? -1] || 'Unknown';

const mapSubmission = (s: CodingSubmissionDTO | null | undefined): CodingSubmissionVM | null => {
  if (!s) return null;
  const cases = s.test_cases ?? [];
  const tests: CodingTestResultVM[] = cases.map((t, i) => ({
    no: t?.test_case_no ?? t?.no ?? i + 1,
    status: verdictOf(t?.status_code, t?.status ?? t?.status_name),
    passed: t?.passed === true || t?.status_code === 15,
    error: t?.error_message || null,
  }));
  const passed = tests.filter((t) => t.passed).length;
  const named = (s.language ?? s.language_name ?? '').trim().toLowerCase();
  return {
    // Prefer the explicit id; fall back to naming it (payloads carry either), so
    // re-opening preselects the language the student actually submitted in.
    compilerId: s.compiler_id ?? s.language_id ?? ID_BY_SUBMISSION_LANG[named] ?? null,
    verdict: verdictOf(s.status_code, s.status_name ?? s.status),
    statusCode: s.status_code ?? 0,
    score: Math.round(s.score ?? 0),
    points: s.points ?? s.points_earned ?? 0,
    passed,
    total: tests.length,
    allPassed: s.all_tests_passed === true || (tests.length > 0 && passed === tests.length),
    code: s.source ?? s.submitted_code ?? s.code ?? '',
    language: s.language ?? s.language_name ?? '',
    ms: s.time_taken ?? null,
    memory: s.memory ?? null,
    at: s.submitted_at ?? s.created_at ?? '',
    tests,
  };
};

const mapCodingDetail = (d: CodingDetailDTO): CodingDetailVM => {
  // Unknown ids are dropped: judge0 can't run them, and offering one yields a
  // submission that is accepted and then never grades.
  const langs = (d?.allowed_languages ?? []).flatMap((l): CodingLangVM[] => {
    const known = JUDGE0_LANGS[l?.language_id ?? -1];
    if (!known) return [];
    return [
      {
        id: l.language_id,
        name: known.name,
        slug: known.slug,
        boilerplate: l?.boiler_plate ?? '',
        cm: known.cm,
      },
    ];
  });
  const breadcrumb = Array.isArray(d?.topics_breadcrumb)
    ? d.topics_breadcrumb.filter(Boolean).join(' · ')
    : (d?.topics_breadcrumb ?? '');
  return {
    id: d?.cchs_id ?? 0,
    questionId: d?.question_id ?? 0,
    // Titles/breadcrumbs render in one-line Text — flatten any markup to plain text.
    title: htmlToOneLine(d?.title ?? ''),
    topic: htmlToOneLine(breadcrumb || d?.category_name || ''),
    // Statement + hint keep their markup; the screen renders them with RichHtml. Only
    // entities are decoded here, so entity-ENCODED markup (`&lt;p&gt;…`) becomes real
    // markup instead of visible tag soup.
    description: decodeEntities(d?.description ?? ''),
    difficulty: d?.difficulty_level_text || difficultyOf(d?.difficulty ?? 1),
    hint: d?.hint ? decodeEntities(d.hint) : null,
    daysLeft: typeof d?.days_left === 'number' ? d.days_left : null,
    xp: d?.xp ?? 20,
    isAttempted: flag(d?.is_attempted),
    participants: d?.participants ?? 0,
    testCasesCount: d?.test_cases_count ?? (d?.test_cases_data ?? []).length,
    // Examples/constraints/test cases are code-ish values shown in monospace rows:
    // flatten rather than render, so `&lt;` reads as `<` and a stray tag can't leak.
    examples: mapExamples(d?.examples).map((e) => ({
      in: htmlToPlain(e.in),
      out: htmlToPlain(e.out),
      note: htmlToPlain(e.note),
    })),
    constraints: mapConstraints(d?.constraints).map(htmlToPlain),
    languages: langs,
    tests: (d?.test_cases_data ?? []).map((t, i) => ({
      no: t?.no ?? i + 1,
      in: htmlToPlain(String(t?.input ?? '')),
      exp: htmlToPlain(String(t?.expected ?? t?.output ?? '')),
    })),
    submission: mapSubmission(d?.submission),
    // Keyed by language_id, and only for languages this challenge still offers — a
    // draft for a language that's no longer selectable is unreachable.
    drafts: (d?.saved_code ?? []).reduce<Record<number, string>>((acc, sc) => {
      const id = sc?.compiler_id ?? sc?.language_id;
      if (id != null && typeof sc?.code === 'string' && langs.some((l) => l.id === id)) {
        acc[id] = sc.code;
      }
      return acc;
    }, {}),
  };
};

/** Exported because the SAME result shape arrives two ways: over REST
 *  (getSubmissionStatus 200) and as a Centrifugo publication's `payload.data`. Both
 *  must go through this one mapper. */
export const mapJudge0Result = (r: Judge0ResultDTO): Judge0ResultVM => {
  const tests: CodingTestResultVM[] = (r?.test_results ?? []).map((t, i) => ({
    no: t?.test_case_no ?? i + 1,
    status: verdictOf(t?.status_code, t?.status),
    passed: t?.passed === true || t?.status_code === 15,
    error: t?.error_message || null,
  }));
  const passed = tests.filter((t) => t.passed).length;
  return {
    ticketId: r?.ticket_id ?? '',
    submissionType: r?.submission_type === 3 ? 3 : 2,
    statusCode: r?.status_code ?? 0,
    verdict: verdictOf(r?.status_code, r?.status_name),
    score: Math.round(r?.score ?? 0),
    points: r?.points ?? 0,
    output: r?.output ?? null,
    cmpinfo: r?.cmpinfo ?? null,
    error: r?.error ?? null,
    ms: r?.time_taken ?? null,
    memory: r?.memory ?? null,
    tests,
    passed,
    total: tests.length,
    allPassed: r?.all_tests_passed === true || (tests.length > 0 && passed === tests.length),
    streak: r?.current_streak ?? 0,
  };
};

/**
 * The student-facing copy the backend sent with a failure.
 *
 * This matters more here than elsewhere because the useful sentence is always in the
 * server's `message` — "Question has already been answered!!", "This challenge has
 * already been submitted.", "The grading queue is full…" — while the `errors.*` key
 * the client derives from the status code is generic. judge0's 409 in particular maps
 * to kind `unknown`, which would otherwise read "something went wrong".
 *
 * Both error shapes are covered: an in-body error (status in the body ⇒ `details`) and
 * a real HTTP 4xx/5xx (⇒ `body.message`).
 */
export const serverMessage = (e: unknown, fallback: string): string => {
  if (e instanceof ApiError) {
    // A real HTTP 4xx/5xx keeps the whole envelope on `body`…
    const body = e.body as { message?: unknown } | undefined;
    if (typeof body?.message === 'string' && body.message.trim()) return body.message.trim();
    // …an in-body error puts the server's sentence on `details`.
    if (typeof e.details === 'string' && e.details.trim()) return e.details.trim();
    // NEVER e.message here — on an ApiError that's the i18n KEY ('errors.server').
    return fallback;
  }
  // A plain Error from our own flow already carries student-facing copy (e.g. the
  // judge0 grading timeout's "Still grading — check back in a moment.").
  if (e instanceof Error && e.message.trim()) return e.message.trim();
  return fallback;
};

export const challengesApi = {
  /** GET /challenges/getChallengesHomeData — the whole page for ONE tab. */
  getHomeData: (challengeType: ChallengeType = 'qod'): Promise<HomeVM> =>
    api
      .get<ChallengeEnvelope<HomeDataDTO>>('/challenges/getChallengesHomeData', {
        params: { challenge_type: challengeType },
      })
      .then((res) => safeMap('home', () => mapHome(res.data, challengeType))),

  /** GET /challenges/getQODDetailData — the daily MCQ solve page. */
  getQODDetail: (): Promise<QodDetailVM> =>
    api
      .get<ChallengeEnvelope<QodDetailDTO>>('/challenges/getQODDetailData')
      .then((res) => safeMap('qod', () => mapQodDetail(res.data))),

  /** POST /challenges/submitQOD — answer is the 1-based option number ("2").
   *  Returns the graded outcome, so the caller doesn't need to re-fetch to reveal. */
  submitQOD: (input: { id: number; answer: string; timespent?: number }): Promise<QodSubmitVM> =>
    api
      .post<ChallengeEnvelope<QodSubmitDTO>>(
        '/challenges/submitQOD',
        form({
          id: String(input.id),
          answer: input.answer,
          ...(input.timespent != null ? { timespent: String(input.timespent) } : {}),
        }),
        { headers: FORM_HEADERS },
      )
      .then((res) => safeMap('qodSubmit', () => mapQodSubmit(res.data))),

  /** GET /challenges/getPastQuestions — paginated history (has_more, per_page 20).
   *  Days before today only; `filter_type` follows the active TAB. */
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

  /** GET /challenges/getChallengesLeaderboard — full board for one tab, paginated.
   *  All time, the student's section, dense rank; 0 XP ⇒ rank 0 (unranked). */
  getLeaderboard: (params: {
    page: number;
    per_page?: number;
    challengeType?: ChallengeType;
  }): Promise<LeaderPageVM> =>
    api
      .get<ChallengeEnvelope<LeaderboardDTO>>('/challenges/getChallengesLeaderboard', {
        params: {
          page: params.page,
          per_page: params.per_page ?? 20,
          challenge_type: params.challengeType ?? 'qod',
        },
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

  /** GET /challenges/getCodingChallengeDetailData — the coding solve page. Omit the
   *  id to get the student's current active challenge. `data` is null when there is
   *  no active challenge or the question is private to another college. */
  getCodingDetail: (codingChallengeId?: number): Promise<CodingDetailVM | null> =>
    api
      .get<
        ChallengeEnvelope<CodingDetailDTO | null>
      >('/challenges/getCodingChallengeDetailData', codingChallengeId ? { params: { coding_challenge_id: codingChallengeId } } : undefined)
      .then((res) => safeMap('codingDetail', () => (res.data ? mapCodingDetail(res.data) : null))),

  /** POST /challenges/judge0/submitCode — starts an execution and returns IMMEDIATELY
   *  with a ticket (HTTP 202). The result arrives on that ticket's realtime channel.
   *  Callers should use `runCodeAndAwaitResult` rather than calling this directly. */
  judge0SubmitCode: async (body: Judge0SubmitBody): Promise<{ ticketId: string }> => {
    // DIAGNOSTIC: the exact payload, so it can be diffed against the web client's.
    logger.info(
      `[judge0:req] coding_challenge_id=${body.coding_challenge_id} ` +
        `language=${body.language} submission_type=${body.submission_type} ` +
        `time_spent=${JSON.stringify(body.time_spent)} ` +
        `source.len=${body.source?.length ?? 0}`,
    );
    const envelope = await api.post<{ status?: string; message?: string; data?: Judge0TicketDTO }>(
      '/challenges/judge0/submitCode',
      body,
    );
    logger.info(`[judge0:req] → ${JSON.stringify(envelope)?.slice(0, 300)}`);
    const ticketId = envelope?.data?.ticket_id;
    if (!ticketId) {
      throw new Error(envelope?.message || 'Could not start the run. Please try again.');
    }
    return { ticketId };
  },

  /** GET /challenges/judge0/getSubmissionStatus/<ticket> — 202 while grading, 200 when
   *  done. NOT a poll: it covers the race where the result is published before our
   *  subscribe lands, since Centrifugo replays no history to a fresh subscription. */
  judge0GetSubmissionStatus: async (
    ticketId: string,
  ): Promise<{ executing: boolean; data: Judge0ResultVM | null }> => {
    const envelope = await api.get<{
      status?: string;
      executing?: boolean;
      message?: string;
      data?: Judge0ResultDTO | null;
    }>(`/challenges/judge0/getSubmissionStatus/${ticketId}`);
    // DIAGNOSTIC: the raw status body, truncated. This is the one thing we cannot infer
    // from the outside — whether a 202 is genuinely "still queued" or already carries a
    // verdict in a shape we aren't reading.
    logger.info(`[judge0:status] ${JSON.stringify(envelope)?.slice(0, 400)}`);
    const raw = envelope?.data ?? null;
    // TERMINAL IS DECIDED BY THE RESULT, NOT THE FLAG. A 202's `data` is just
    // `{ ticket_id }`, so a present `status_code` is what actually marks a verdict.
    // Trusting `executing` alone would hang forever on either of two plausible
    // backend quirks: a 202 that already embeds the finished result, or a 200 that
    // omits `executing`. If the verdict is there, we're done either way.
    const hasVerdict = !!raw && raw.status_code != null;
    if (!hasVerdict) return { executing: true, data: null };
    if (envelope?.executing === true) {
      logger.warn(
        `[judge0][challenges] status said executing:true but the body carried a verdict ` +
          `(status_code ${raw?.status_code}) — treating it as final`,
      );
    }
    return { executing: false, data: safeMap('judge0', () => mapJudge0Result(raw)) };
  },
};

export type { Judge0SubmissionType };
