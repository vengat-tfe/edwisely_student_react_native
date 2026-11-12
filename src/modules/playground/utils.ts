// Pure helpers for the playground module. Every algorithm here is a verbatim port of the
// prototype's equivalent (`pgCompare`, `pgLineDiff`, `pgVerdict`, `pgDefNoCall`, `pgWhen`, …)
// so the UI's verdicts, diffs and timestamps read exactly as the design specifies.
import { DEFAULT_STDIN, DEFAULT_TIME_LIMIT, PG_LANG, PG_TEMPLATES } from './constants';
import type {
  CellType,
  CompareResult,
  DataFile,
  DiffLine,
  DiffRow,
  LangId,
  NotebookCell,
  RunResult,
  Snippet,
  TestCase,
  Verdict,
} from './types';

// ─────────────────────────────── ids ───────────────────────────────

let uid = 0;
/**
 * A short, prefixed id that is unique ACROSS RELOADS, not just within one session.
 *
 * The prototype's counter started at 100 every time the page loaded, which is fine for a page
 * with no storage. Here the store is persisted: a reload would restart the counter and mint ids
 * that collide with rows already on disk — React then warns about two children with the same
 * key, and worse, `removeHistory` or a results lookup could hit the wrong row. The launch
 * timestamp makes each session's ids disjoint; the counter keeps them ordered within it.
 */
const SESSION = Date.now().toString(36);
export const pgId = (prefix: string): string => `${prefix}${SESSION}${(++uid).toString(36)}`;

// ─────────────────────────── model factories ───────────────────────────

/** Prototype `pgCase`. */
export const newCase = (
  label: string,
  stdin = '',
  expected = '',
  checkOn = false,
  src = 'text',
): TestCase => ({ id: pgId('c'), label, stdin, expected, checkOn, src });

/** Prototype `pgNewSnippet` — a blank script snippet that already runs. */
export const newSnippet = (lang: LangId): Snippet => {
  const L = PG_LANG[lang] ?? PG_LANG.python;
  return {
    id: pgId('s'),
    name: 'Untitled',
    lang: L.id,
    kind: 'script',
    behavior: 'sum',
    code: PG_TEMPLATES[L.id],
    tags: [],
    files: [],
    cases: [newCase('Case 1', DEFAULT_STDIN, '', false)],
    cells: [],
    timeLimit: DEFAULT_TIME_LIMIT,
    args: '',
    saved: false,
    updated: Date.now(),
    savedCode: null,
    savedCases: null,
    savedFiles: null,
  };
};

/** Prototype `pgCell`. */
export const newCell = (type: CellType, src: string): NotebookCell => ({
  id: pgId('k'),
  type,
  src,
  out: null,
  count: null,
});

// ─────────────────────────── snippet queries ───────────────────────────

/**
 * Prototype `pgIsDirty`. An unsaved snippet is always dirty; a saved one is dirty when its code,
 * its cases or its files differ from the snapshot taken at Save.
 */
export const isDirty = (s: Snippet): boolean =>
  !s.saved ||
  s.code !== s.savedCode ||
  JSON.stringify(s.cases) !== s.savedCases ||
  JSON.stringify(s.files) !== s.savedFiles;

/** Prototype `pgStdinFor` — a case reads either its typed stdin or a data file's content. */
export const stdinFor = (s: Snippet, cs: TestCase | undefined): string => {
  if (!cs) return '';
  if (cs.src && cs.src !== 'text') {
    return s.files.find((f) => f.id === cs.src)?.content ?? '';
  }
  return cs.stdin || '';
};

/** A unique file name within a snippet: `input.txt` → `input2.txt` (prototype `uniq`). */
export const uniqueFileName = (files: DataFile[], name: string): string => {
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  let out = name;
  let k = 2;
  while (files.some((f) => f.name === out)) out = `${stem}${k++}${ext}`;
  return out;
};

// ────────────────────────── output comparison ──────────────────────────

/** Prototype `pgNormOut` — CRLF folded, and (when ignoring whitespace) trailing blanks dropped. */
export const normOut = (s: string | null | undefined, ignoreWs: boolean): string => {
  let t = String(s ?? '').replace(/\r\n/g, '\n');
  if (ignoreWs) {
    t = t
      .split('\n')
      .map((l) => l.replace(/\s+$/, ''))
      .join('\n')
      .replace(/\n+$/, '');
  }
  return t;
};

/** Prototype `pgCompare` — line-by-line expected vs actual, plus the first differing index. */
export const compare = (actual: string, expected: string, ignoreWs: boolean): CompareResult => {
  const a = normOut(actual, ignoreWs).split('\n');
  const e = normOut(expected, ignoreWs).split('\n');
  const n = Math.max(a.length, e.length);
  const rows: DiffRow[] = [];
  let first = -1;
  for (let i = 0; i < n; i++) {
    const same = a[i] === e[i];
    if (!same && first < 0) first = i;
    rows.push({ i, exp: e[i], got: a[i], same });
  }
  return { match: first < 0, first, rows };
};

/**
 * Prototype `pgLineDiff` — LCS diff for "compare with current" in Run detail.
 * Bails to "all same" past 160k cells, exactly as the prototype does, so a long file can't
 * freeze the screen on the quadratic table.
 */
export const lineDiff = (oldS: string, newS: string): DiffLine[] => {
  const a = oldS.split('\n');
  const b = newS.split('\n');
  const n = a.length;
  const m = b.length;
  if (n * m > 160_000) return a.map((l) => ({ t: 'same', l }));
  // `at` keeps the quadratic table readable under noUncheckedIndexedAccess; every index below
  // is in range by construction, so a miss would be a bug, not a case to handle.
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  const at = (i: number, j: number): number => dp[i]?.[j] ?? 0;
  const put = (i: number, j: number, v: number): void => {
    const row = dp[i];
    if (row) row[j] = v;
  };
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      put(i, j, a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1)));
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ t: 'same', l: a[i] ?? '' });
      i++;
      j++;
    } else if (at(i + 1, j) >= at(i, j + 1)) {
      out.push({ t: 'del', l: a[i] ?? '' });
      i++;
    } else {
      out.push({ t: 'add', l: b[j] ?? '' });
      j++;
    }
  }
  while (i < n) out.push({ t: 'del', l: a[i++] ?? '' });
  while (j < m) out.push({ t: 'add', l: b[j++] ?? '' });
  return out;
};

/** Prototype `pgVerdict` — the chip shown for one case's run. */
export const verdictOf = (
  res: RunResult | null,
  cs: TestCase | undefined,
  ignoreWs: boolean,
): Verdict | null => {
  if (!res) return null;
  if (res.status === 'ce') return { key: 'ce', label: 'Compile error' };
  if (res.status === 'tle') return { key: 'tle', label: 'Time limit' };
  if (res.status === 're') return { key: 're', label: 'Runtime error' };
  if (cs?.checkOn) {
    return compare(res.stdout, cs.expected || '', ignoreWs).match
      ? { key: 'match', label: 'Matched' }
      : { key: 'mismatch', label: 'Mismatch' };
  }
  return { key: 'ran', label: 'Ran' };
};

/**
 * Prototype `pgDefNoCall` — "your code defines a function but never calls it". Python only; the
 * prototype also probed JavaScript, which is no longer an offered language.
 */
export const definesButNeverCalls = (lang: LangId, code: string): boolean => {
  if (lang === 'python') {
    if (!/^(def|class)\s+\w+/m.test(code)) return false;
    return !code
      .split('\n')
      .some(
        (l) => /^[^\s#]/.test(l) && !/^(def|class|import|from|@)\b/.test(l) && /\w+\s*\(/.test(l),
      );
  }
  return false;
};

/** Prototype `pgErrorLines` — the "Jump to line N" targets parsed out of a traceback. */
export const errorLines = (text: string | null | undefined): number[] => {
  const out: number[] = [];
  const add = (raw: string): void => {
    const n = parseInt(raw, 10);
    if (n > 0 && !out.includes(n)) out.push(n);
  };
  String(text ?? '')
    .replace(/line (\d+)/gi, (_m, n: string) => {
      add(n);
      return '';
    })
    .replace(
      /\.(?:py|c|cpp|java|js|ts|go|rs|kt|cs|swift|rb|php|scala|dart|r|sh|sql):(\d+)/g,
      (_m, n: string) => {
        add(n);
        return '';
      },
    );
  return out.slice(0, 4);
};

// ──────────────────────────── formatting ────────────────────────────

/** Prototype `pgFmtBytes`. */
export const fmtBytes = (n: number): string =>
  n < 1024
    ? `${n} B`
    : n < 1_048_576
      ? `${(n / 1024).toFixed(1)} KB`
      : `${(n / 1_048_576).toFixed(1)} MB`;

const startOfDay = (d: Date): number =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const daysAgo = (ts: number): number =>
  Math.round((startOfDay(new Date()) - startOfDay(new Date(ts))) / 86_400_000);

const clock = (d: Date): string =>
  d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

/** Prototype `pgWhen` — "Today · 4:12 pm" / "Yesterday · …" / "7 Nov · …". */
export const when = (ts: number): string => {
  const d = new Date(ts);
  const diff = daysAgo(ts);
  if (diff === 0) return `Today · ${clock(d)}`;
  if (diff === 1) return `Yesterday · ${clock(d)}`;
  return `${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} · ${clock(d)}`;
};

/** Prototype `pgDayGroup` — the History section a run falls under. */
export const dayGroup = (ts: number): 'Today' | 'Yesterday' | 'Earlier' => {
  const diff = daysAgo(ts);
  return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : 'Earlier';
};

/** Prototype `pgAgo` — "just now" / "12 min ago" / "3 hr ago" / "2 d ago". */
export const ago = (ts: number): string => {
  const m = Math.max(0, Math.round((Date.now() - ts) / 60_000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} hr ago`;
  return `${Math.round(m / 1440)} d ago`;
};

/** Run-detail clock label. */
export const timeOf = (ts: number): string => clock(new Date(ts));

// ───────────────────────────── notebook ─────────────────────────────

/** Prototype `pgNbCode` — cells flattened to a `# %%`-delimited script (what Save/History keep). */
export const nbCode = (cells: NotebookCell[]): string =>
  cells
    .map((c) =>
      c.type === 'md'
        ? `# %% [markdown]\n${c.src
            .split('\n')
            .map((l) => `# ${l}`)
            .join('\n')}`
        : `# %%\n${c.src}`,
    )
    .join('\n\n');

/** Prototype `pgCsvInfo` — the Data sheet's "N rows × M columns" summary. */
export const csvInfo = (
  content: string,
): { rows: number; cols: number; columns: string[]; preview: string[][] } => {
  const lines = content.split('\n').filter((l) => l.trim() !== '');
  const columns = (lines[0] ?? '').split(',').map((c) => c.trim());
  const preview = lines.slice(1, 6).map((l) => l.split(',').map((c) => c.trim()));
  return { rows: Math.max(0, lines.length - 1), cols: columns.length, columns, preview };
};
