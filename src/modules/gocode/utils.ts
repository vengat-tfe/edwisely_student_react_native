// Small display helpers shared by GoCode screens.
import { logger } from '@core/utils';

import { ASSIGNMENT_TYPE_ID, STARTER_TEMPLATES, STATUS_ACCEPTED } from './constants';
import { ST, T } from './theme';
import type {
  DashboardTrack,
  Difficulty,
  GoCodeCategory,
  GoCodeCategoryType,
  GoCodeLanguage,
  GoCodeLevel,
  GoCodeQuestionDetails,
  RunResult,
  SubmissionTypeValue,
  SubmitGoCodeBody,
} from './types';

/**
 * Build the run/submit body, encoding the se_language_id trap (both `language_id`
 * AND `compiler_id` = se_language_id, never the platform language_id). Shared by
 * the Editor and the Run-output Submit so the encoding lives in exactly one place.
 */
export const buildSubmitBody = (args: {
  submissionType: SubmissionTypeValue;
  inputData: string;
  source: string;
  details: GoCodeQuestionDetails;
  language: GoCodeLanguage | undefined;
  categoryLevelId: number;
  questionId: number;
  timeSpent: number;
}): SubmitGoCodeBody => ({
  time_spent: args.timeSpent,
  // GC_016 — final safety net: strip iOS smart quotes/dashes from the source before it
  // reaches the compiler, so even code already stored in the draft (typed before the
  // input-level fix, or that slipped through) compiles the same as on Android.
  source: normalizeSmartPunctuation(args.source),
  submission_type: args.submissionType,
  compiler_id: args.language?.se_language_id ?? 0,
  input_data: args.inputData,
  sphere_engine_problem_id: args.details.sphere_engine_problem_id,
  question_id: args.questionId,
  assignment_type_id: ASSIGNMENT_TYPE_ID,
  language_id: args.language?.se_language_id ?? 0,
  category_level_id: args.categoryLevelId,
});

/**
 * Resolve the language the student is coding in, IDENTICALLY everywhere (GC_017). Order:
 * an explicit pick (`selectedSe`), else the last submitted language, else the first
 * enabled language. RunOutput previously fell back straight to `languages[0]`, so a
 * Python question (last submitted 116) was Submitted with the C compiler (11) — the wrong
 * compiler_id that caused the "compilation error" / results-show-C bug. One helper keeps
 * Run and Submit (and the results header) on the same language.
 */
export const resolveLanguage = (
  details: GoCodeQuestionDetails | undefined,
  selectedSe: number | undefined,
): GoCodeLanguage | undefined => {
  if (!details) return undefined;
  const preferred =
    selectedSe ?? details.last_submitted_language_id ?? details.languages[0]?.se_language_id;
  return details.languages.find((l) => l.se_language_id === preferred) ?? details.languages[0];
};

/**
 * Language name → `STARTER_TEMPLATES` key. Version noise is stripped so every shape the API
 * has been seen to use resolves: "Java 8", "Python 3.11", "C++ 14 (gcc 9)" → java / python /
 * c++. `+` and `#` survive (they're part of the name, not a version).
 */
const templateKey = (name: string): string =>
  name
    .trim()
    .toLowerCase()
    .replace(/\([^)]*\)/gu, '')
    .replace(/[\d.]+/gu, '')
    .trim();

/**
 * The starter code an editor opens on for a language (GC_036). The question's own
 * `boiler_plate` wins when it has one — it is faculty-authored and question-specific — but
 * a GoCode question without starter code sends the literal string "None", and sometimes just
 * WHITESPACE, which passes a truthiness check yet renders as an empty editor. Both count as
 * "no template", so the module stub takes over. Neither available (an exotic language) → an
 * empty editor, never the word "None". Used by the initial seed, the language switcher and
 * Reset, so all three agree on what "the template" is.
 */
export const starterCode = (language: GoCodeLanguage | undefined): string => {
  const authored = language?.boiler_plate ?? '';
  const meaningful = authored.trim();
  if (meaningful && meaningful.toLowerCase() !== 'none') return authored;
  const stub = STARTER_TEMPLATES[templateKey(language?.language ?? '')];
  if (!stub) {
    // Only reached from the seed / language switch / Reset (never per render). An empty
    // editor is legitimate for a language we ship no stub for, but it is also what a
    // name-matching miss looks like — so say which, with the raw name, instead of leaving
    // the next report to guesswork.
    logger.warn(
      `[gocode] no starter template for language "${language?.language ?? '(none)'}"` +
        ` (key "${templateKey(language?.language ?? '')}", boiler_plate ${JSON.stringify(
          authored.slice(0, 40),
        )})`,
    );
  }
  return stub ?? '';
};

/** Numeric difficulty_level → label (1 Easy, 2 Medium, 3 Hard). */
export const diffFromLevel = (n: number): Difficulty =>
  n >= 3 ? 'Hard' : n === 2 ? 'Medium' : 'Easy';

export const formatNumber = (n: number): string => n.toLocaleString('en-US');

// GC_032 — strip emoji / pictographic input across the module. The compiler
// backend stores emoji as "?" (so code silently fails) and search terms never
// match them, so we drop them at the input chokepoints (SearchBox + code editor).
// Ranges start at U+2000+, so all ASCII code symbols (-> <= | && …) are untouched.
const EMOJI_RE =
  // eslint-disable-next-line no-misleading-character-class
  /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B00}-\u{2BFF}\u{1F1E6}-\u{1F1FF}\u{FE00}-\u{FE0F}\u{200D}\u{20E3}\u{2049}\u{203C}\u{2122}\u{2139}]/gu;
export const stripEmoji = (s: string): string => s.replace(EMOJI_RE, '');

// GC_016 — iOS "Smart Punctuation" silently rewrites straight quotes/dashes as you type
// into typographic ones ("" '' — …); Java/C/etc. compilers reject those as an "illegal
// character" (e.g. “ / ”), so the SAME code that compiles on Android (whose IME
// doesn't substitute) fails on iOS. Normalise back to ASCII at the input chokepoint so the
// compiler only ever sees straight punctuation on BOTH platforms.
const SMART_PUNCT: Array<[RegExp, string]> = [
  [/[“”„‟″‶]/g, '"'],
  [/[‘’‚‛′‵]/g, "'"],
  [/[–—―]/g, '-'],
  [/…/g, '...'],
];
export const normalizeSmartPunctuation = (s: string): string =>
  SMART_PUNCT.reduce((acc, [re, rep]) => acc.replace(re, rep), s);

// BUG_009 — problem descriptions/constraints carry plain-text math like "10^9" and "a_i" (NOT
// wrapped in $…$, so the KaTeX path in MathText doesn't apply). Render the common cases as real
// super/subscript Unicode so "-10^9 ≤ a_i ≤ 10^9" reads as "-10⁹ ≤ aᵢ ≤ 10⁹" — device-consistent,
// no WebView. Conservative on purpose: only a digit run after `^` (optionally signed) and either
// a digit run or a single index letter (i/j/k/n/m) after `_`, and only at a word boundary, so
// ordinary prose ("some_word", "x^2y") is left untouched.
const SUPERSCRIPT: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻', // prettier-ignore
};
const SUBSCRIPT: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  i: 'ᵢ',
  j: 'ⱼ',
  k: 'ₖ',
  n: 'ₙ',
  m: 'ₘ', // prettier-ignore
};
const mapChars = (body: string, table: Record<string, string>): string =>
  [...body].map((c) => table[c] ?? c).join('');
export const toMathNotation = (s?: string | null): string =>
  (s ?? '')
    .replace(/\^(-?\d+)(?![A-Za-z\d])/gu, (_m, d: string) => mapChars(d, SUPERSCRIPT))
    .replace(/_(\d+|[ijknm])(?![A-Za-z\d])/gu, (_m, d: string) => mapChars(d, SUBSCRIPT));

/**
 * BUG_011 — server datetimes arrive as IST wall-clock with NO timezone
 * ("YYYY-MM-DD HH:mm:ss"). Parse them AS IST (+05:30) so relative/absolute times are correct
 * regardless of the DEVICE's timezone — a device (or emulator) set to a non-IST zone would
 * otherwise read them as ITS local time and be off by the tz gap (which is why the web/IST and a
 * non-IST emulator disagreed by ~1h). If a string ever arrives already zoned, that zone is kept.
 * All Edwisely tenants are in India, so IST is the server's zone.
 */
export const parseServerDate = (timestamp: string): Date => {
  const iso = timestamp.trim().replace(' ', 'T');
  const zoned = /([zZ]|[+-]\d\d:?\d\d)$/u.test(iso) ? iso : `${iso}+05:30`;
  return new Date(zoned);
};

/**
 * Uppercase relative-time label ("2 HR AGO") from an API datetime string
 * ("YYYY-MM-DD HH:mm:ss"). The submission-history endpoint returns an absolute
 * timestamp (no pre-formatted `time_ago`), so we derive it for display.
 */
export const timeAgo = (timestamp: string): string => {
  const then = parseServerDate(timestamp).getTime();
  if (Number.isNaN(then)) return '';
  const secs = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (secs < 60) return 'JUST NOW';
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins} MIN AGO`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} HR AGO`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days} DAY${days > 1 ? 'S' : ''} AGO`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks} WK AGO`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} MO AGO`;
  return `${Math.floor(days / 365)} YR AGO`;
};

/**
 * BUG_011 — compact relative time ("2h ago") derived on the CLIENT from the absolute
 * `last_submitted_at`, matching the web's format. Recent Activity used the server's
 * pre-formatted `time_ago`, which is generated per response and so could differ between two
 * devices that loaded a moment apart (the reported iOS-vs-Android mismatch). Computing it here
 * from the timestamp makes it deterministic — same absolute time + same "now" ⇒ same label on
 * every device — and keeps it live. Parsed as IST via `parseServerDate` so the device's own
 * timezone can't skew it (BUG_011).
 */
export const timeAgoShort = (timestamp: string): string => {
  const then = parseServerDate(timestamp).getTime();
  if (Number.isNaN(then)) return '';
  const secs = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (secs < 60) return 'just now';
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Absolute submission timestamp ("YYYY-MM-DD HH:mm:ss") → "20 Jul, 06:19 PM".
 * Returns the raw string if it can't be parsed.
 */
export const formatSubmissionDate = (timestamp: string): string => {
  const d = parseServerDate(timestamp);
  if (Number.isNaN(d.getTime())) return timestamp;
  const day = d.getDate();
  const month = MONTHS[d.getMonth()];
  let hours = d.getHours();
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  const mins = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${month}, ${String(hours).padStart(2, '0')}:${mins} ${ampm}`;
};

/** Sphere-Engine verdict → display meta. Only `accepted` (15) is confirmed. */
export const verdictMeta = (
  statusName: string,
  accepted: boolean,
): { label: string; fg: string; bg: string } => {
  const name = (statusName || '').trim();
  const label = name
    ? name.charAt(0).toUpperCase() + name.slice(1)
    : accepted
      ? 'Accepted'
      : 'Error';
  if (accepted) return { label, fg: '#1A9462', bg: '#E0F2EA' };
  if (/wrong/i.test(name)) return { label, fg: '#D83A2A', bg: '#FBE7E2' };
  if (/time|tle/i.test(name)) return { label, fg: '#C2810C', bg: '#FBF0DC' };
  if (/compil|error|runtime/i.test(name)) return { label, fg: '#D83A2A', bg: '#FBE7E2' };
  return { label, fg: '#6A6A65', bg: '#F2EFE8' };
};

/**
 * Normalise judge output for comparison: CRLF → LF, per-line trailing whitespace and
 * trailing blank lines dropped, then trimmed. Whitespace-only differences are never a
 * wrong answer, so they must not read as one.
 */
export const normalizeOutput = (s?: string | null): string =>
  (s ?? '')
    .replace(/\r\n/gu, '\n')
    .split('\n')
    .map((l) => l.replace(/[ \t]+$/gu, ''))
    .join('\n')
    .replace(/\n+$/gu, '')
    .trim();

/**
 * Runtime/memory units differ by execution engine: judge0 reports MILLISECONDS and MEGABYTES
 * for the run as a whole (GOCODE_JUDGE0_HANDOFF.md §5.2), where Sphere Engine reported
 * seconds and KB. `ticket_id` exists only on a judge0 result, so it is the discriminator.
 * Null means nothing executed (a compile error runs no code) — shown as "—", never as 0.
 */
export const formatRuntime = (r: { time_taken: number | null; ticket_id?: string }): string =>
  r.time_taken == null ? '—' : r.ticket_id ? `${r.time_taken} ms` : `${r.time_taken}s`;

export const formatMemory = (r: { memory: number | null; ticket_id?: string }): string =>
  r.memory == null ? '—' : r.ticket_id ? `${r.memory} MB` : `${r.memory} KB`;

/**
 * Same problem for a HISTORY row, which has no `ticket_id` field to discriminate on: a
 * judge0-era submission is identified by having no `sphere_engine_submission_id` (judge0
 * stores a UUID ticket in its own column instead). Inferred, not guaranteed — worth
 * confirming against a real judge0-era row before relying on the units.
 */
export const historyMetrics = (item: {
  sphere_engine_submission_id: number;
  execution_time: number;
  execution_memory: number;
}): string[] => {
  const judge0 = !item.sphere_engine_submission_id;
  return [
    item.execution_time ? (judge0 ? `${item.execution_time} ms` : `${item.execution_time}s`) : '',
    item.execution_memory
      ? judge0
        ? `${item.execution_memory} MB`
        : `${item.execution_memory} KB`
      : '',
  ].filter(Boolean);
};

export interface RunVerdictMeta {
  /** Compiled + executed with no compile/runtime error (Sphere-Engine status 15). */
  ran: boolean;
  errored: boolean;
  /** We know the expected output, so pass/fail is a real comparison. */
  canCompare: boolean;
  matches: boolean;
  label: string;
  fg: string;
}

/**
 * A RUN (submission_type 1) only executes the code against the input it was given — it is
 * NOT graded on the hidden test cases (that happens on Submit). Sphere-Engine status 15 for
 * a run means "executed without a compile/runtime error", NOT "correct output", so a run can
 * never be reported as "Accepted" (bug #8). When the expected output is known we compare it;
 * otherwise (a custom-input run) the run is presented neutrally. Shared by the Editor's
 * Result tab and the Run-output screen so both label a run identically.
 */
export const runVerdict = (
  result: RunResult | null | undefined,
  expectedRaw: string | null | undefined,
): RunVerdictMeta => {
  const ran = result?.status_code === STATUS_ACCEPTED;
  const errored = !!result && !ran;
  const expected = normalizeOutput(expectedRaw);
  const canCompare = ran && expected.length > 0;
  const matches = canCompare && normalizeOutput(result?.output) === expected;
  const label = matches
    ? 'Matches sample output'
    : errored
      ? verdictMeta(result?.status_name ?? '', false).label
      : canCompare
        ? 'Differs from sample output'
        : 'Executed';
  const fg = matches ? ST.success : errored ? ST.danger : canCompare ? ST.warning : T.ink;
  return { ran, errored, canCompare, matches, label, fg };
};

/** Find the language category type group. */
export const languageGroup = (
  categories: GoCodeCategoryType[] | undefined,
): GoCodeCategoryType | undefined => categories?.find((c) => c.category_type_name === 'language');

/** Best level to resume in a category (most progress, else first). */
export const bestLevel = (levels: GoCodeLevel[]): GoCodeLevel | undefined => {
  if (!levels.length) return undefined;
  const withProgress = [...levels].sort((a, b) => b.solved_questions - a.solved_questions);
  return (withProgress[0]?.solved_questions ?? 0) > 0 ? withProgress[0] : levels[0];
};

/** Regroup the dashboard's flat per-level tracks back into categories (each
 *  `DashboardTrack` is a `GoCodeLevel` + its category), preserving first-seen
 *  order, so the Home list renderer can reuse the `GoCodeCategory` shape. */
export const groupTracks = (tracks: DashboardTrack[]): GoCodeCategory[] => {
  const byId = new Map<number, GoCodeCategory>();
  for (const t of tracks) {
    let cat = byId.get(t.category_id);
    if (!cat) {
      cat = { category_id: t.category_id, category_name: t.category_name, levels: [] };
      byId.set(t.category_id, cat);
    }
    cat.levels.push({
      category_level_id: t.category_level_id,
      level_id: t.level_id,
      level_name: t.level_name,
      total_questions: t.total_questions,
      solved_questions: t.solved_questions,
      topics: t.topics,
    });
  }
  return [...byId.values()];
};

/** Sum solved/total across a category's levels. */
export const sumLevels = (levels: GoCodeLevel[]): { solved: number; total: number } =>
  levels.reduce(
    (acc, l) => ({ solved: acc.solved + l.solved_questions, total: acc.total + l.total_questions }),
    { solved: 0, total: 0 },
  );
