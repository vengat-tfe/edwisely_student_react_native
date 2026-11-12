// First-session seed: six saved programs and the run history that goes with them.
//
// ⚠️ SEED DATA — delete this file (and the call in store/persist.ts) when the backend starts
// returning the student's real snippets. It exists so the Playground home screen shows the
// design's Saved and History sections on a fresh install instead of two empty lists, and it is
// written ONCE, on first launch only; after that the student's own data is what persists.
//
// Verbatim port of the prototype's `pgSeedStore`. The history entries are produced by actually
// running each program through the simulated runner, so a seeded verdict is the same verdict
// the student would get by tapping Run on that snippet today.
import { MARKS_CSV, PARAGRAPH, SEED_CODE } from './behaviors';
import { DATASETS } from './datasets';
import { DIABETES_CELLS, IRIS_CELLS, type SeedCell } from './notebookSeeds';
import { simulate } from './simulatedRunner';
import { DEFAULT_TIME_LIMIT } from '../constants';
import type { HistoryEntry, LangId, NotebookCell, Snippet, TestCase, Verdict } from '../types';
import { nbCode, newCase, newCell, pgId, stdinFor, verdictOf } from '../utils';

const M = 60_000;
const H = 3_600_000;
const D = 86_400_000;

interface SeedSpec {
  name: string;
  lang: LangId;
  behavior: string;
  code: string;
  tags: string[];
  updated: number;
  cases: TestCase[];
  files?: { id: string; name: string; content: string }[];
}

/** Every seeded snippet is already saved, so its three Save snapshots match its content. */
const mk = (o: SeedSpec): Snippet => {
  const files = o.files ?? [];
  return {
    id: pgId('s'),
    name: o.name,
    lang: o.lang,
    kind: 'script',
    behavior: o.behavior,
    code: o.code,
    tags: o.tags,
    files,
    cases: o.cases,
    cells: [],
    timeLimit: DEFAULT_TIME_LIMIT,
    args: '',
    saved: true,
    updated: o.updated,
    savedCode: o.code,
    savedCases: JSON.stringify(o.cases),
    savedFiles: JSON.stringify(files),
  };
};

/**
 * A seeded NOTEBOOK. The prototype also replays cached outputs into these; this one seeds the
 * cells and the data file only, because a cell's output belongs to a kernel session (see
 * NotebookScreen) and a restored output nobody can reproduce would be misleading.
 */
const mkNotebook = (o: {
  name: string;
  tags: string[];
  updated: number;
  dataFile: string;
  cells: SeedCell[];
}): Snippet => {
  const cells: NotebookCell[] = o.cells.map((c) => newCell(c.type, c.src));
  const files = [{ id: pgId('f'), name: o.dataFile, content: DATASETS[o.dataFile] ?? '' }];
  const code = nbCode(cells);
  return {
    id: pgId('s'),
    name: o.name,
    lang: 'python',
    kind: 'notebook',
    behavior: 'none',
    code,
    tags: o.tags,
    files,
    cases: [],
    cells,
    timeLimit: DEFAULT_TIME_LIMIT,
    args: '',
    saved: true,
    updated: o.updated,
    savedCode: code,
    savedCases: '[]',
    savedFiles: JSON.stringify(files),
  };
};

export interface SeedResult {
  snippets: Snippet[];
  history: HistoryEntry[];
  activeId: string;
}

export const buildSeed = (): SeedResult => {
  const now = Date.now();

  const palin = mk({
    name: 'Palindrome check',
    lang: 'python',
    behavior: 'palin',
    code: SEED_CODE.palin,
    tags: ['Practice'],
    updated: now - 25 * M,
    cases: [
      newCase(
        'Case 1',
        '3\nlevel\nracecar\nhello\n',
        'Palindrome\nPalindrome\nNot a palindrome\n',
        true,
      ),
      newCase('Case 2', '2\nMadam\nNever odd or even\n', 'Palindrome\nPalindrome\n', true),
    ],
  });

  const grades = mk({
    name: 'Student grade report',
    lang: 'python',
    behavior: 'grades',
    code: SEED_CODE.grades,
    tags: ['Lab', 'File I/O'],
    updated: now - 3 * H,
    files: [{ id: pgId('f'), name: 'marks.csv', content: MARKS_CSV }],
    cases: [newCase('Case 1', '', '', false)],
  });

  const paragraphFile = { id: pgId('f'), name: 'paragraph.txt', content: PARAGRAPH };
  const words = mk({
    name: 'Word frequency',
    lang: 'python',
    behavior: 'wordfreq',
    code: SEED_CODE.wordfreq,
    tags: ['File I/O'],
    updated: now - D - 2 * H,
    files: [paragraphFile],
    // This one's input comes FROM the data file rather than typed stdin.
    cases: [
      newCase(
        'Case 1',
        '',
        '1. the (9)\n2. program (3)\n3. and (2)\n4. compiler (2)\n5. is (2)\n',
        true,
        paragraphFile.id,
      ),
    ],
  });
  words.savedCases = JSON.stringify(words.cases);

  const sumN = mk({
    name: 'Sum of N numbers',
    lang: 'c',
    behavior: 'sumN',
    code: SEED_CODE.sumN,
    tags: ['Lab'],
    updated: now - D - 5 * H,
    cases: [
      newCase('Case 1', '5\n1 2 3 4 5\n', 'Sum = 15\n', true),
      newCase('Case 2', '3\n10 -4 7\n', 'Sum = 13\n', true),
    ],
  });

  const trans = mk({
    name: 'Matrix transpose',
    lang: 'java',
    behavior: 'transpose',
    code: SEED_CODE.transpose,
    tags: ['Lab', 'Arrays'],
    updated: now - 3 * D,
    cases: [newCase('Case 1', '2 3\n1 2 3\n4 5 6\n', '1 4\n2 5\n3 6\n', true)],
  });

  const fib = mk({
    name: 'Fibonacci series',
    lang: 'cpp',
    behavior: 'fib',
    code: SEED_CODE.fib,
    tags: ['Practice'],
    updated: now - 6 * D,
    cases: [newCase('Case 1', '10\n', '0 1 1 2 3 5 8 13 21 34\n', true)],
  });

  const iris = mkNotebook({
    name: 'Iris · first classifier',
    tags: ['ML'],
    updated: now - 50 * M,
    dataFile: 'iris.csv',
    cells: IRIS_CELLS,
  });
  const diabetes = mkNotebook({
    name: 'Diabetes · linear regression',
    tags: ['ML', 'Practice'],
    updated: now - 2 * D,
    dataFile: 'diabetes.csv',
    cells: DIABETES_CELLS,
  });

  // Prototype order: the iris notebook sits second, diabetes last.
  const snippets = [palin, iris, grades, words, sumN, trans, fib, diabetes];

  /** Build one history row by really running the snippet, so its verdict is honest. */
  const entry = (
    s: Snippet,
    at: number,
    extra?: {
      code?: string;
      stdin?: string;
      cs?: TestCase;
      stdout?: string;
      all?: Verdict;
    },
  ): HistoryEntry => {
    const cs = extra?.cs ?? s.cases[0];
    const code = extra?.code ?? s.code;
    const stdin = extra?.stdin ?? stdinFor(s, cs);
    const base = simulate({
      lang: s.lang,
      code,
      stdin,
      files: s.files.map((f) => ({ name: f.name, content: f.content })),
      args: [],
      timeLimit: s.timeLimit,
      behavior: s.behavior,
    });
    const res = extra?.stdout != null ? { ...base, stdout: extra.stdout } : base;
    return {
      id: pgId('h'),
      at,
      snippetId: s.id,
      name: s.name,
      lang: s.lang,
      code,
      stdin,
      caseLabel: extra?.all ? `${s.cases.length} cases` : (cs?.label ?? 'Case 1'),
      res,
      verdict: extra?.all ?? verdictOf(res, cs, true) ?? { key: 'ran', label: 'Ran' },
      kind: extra?.all ? 'all' : 'run',
      expected: cs?.checkOn ? cs.expected : null,
    };
  };

  /** A notebook session's history row — keeps the cells so Restore can bring them back. */
  const nbEntry = (s2: Snippet, at: number, verdict: Verdict, runs: number): HistoryEntry => ({
    id: pgId('h'),
    at,
    snippetId: s2.id,
    name: s2.name,
    lang: 'python',
    code: s2.code,
    cells: s2.cells.map((c) => ({ type: c.type, src: c.src })),
    stdin: '',
    caseLabel: `${runs} cell runs`,
    res: null,
    verdict,
    kind: 'nb',
    expected: null,
    runs,
  });

  // A plausible debugging trail: the broken version first, the fix after.
  const palinBroken = SEED_CODE.palin.replace('cleaned[::-1]', 'cleaned[::-1]\n    print(cleaned)');

  // Non-null: every seeded snippet above declares the cases these refer to.
  const palinCase1 = palin.cases[0] as TestCase;
  const palinCase2 = palin.cases[1] as TestCase;

  const history: HistoryEntry[] = [
    entry(palin, now - 25 * M, { cs: palinCase2, stdin: palinCase2.stdin }),
    entry(palin, now - 31 * M, { all: { key: 'mismatch', label: '1 / 2 matched' } }),
    entry(palin, now - 44 * M, {
      code: palinBroken,
      stdin: palinCase1.stdin,
      stdout: 'level\nPalindrome\nracecar\nPalindrome\nhello\nNot a palindrome\n',
    }),
    entry(grades, now - 3 * H),
    // A missing colon — so the seeded history contains a real compile error to open.
    entry(grades, now - 3 * H - 12 * M, {
      code: SEED_CODE.grades.replace(
        'with open("marks.csv") as f:',
        'with open("marks.csv") as f\n',
      ),
    }),
    entry(words, now - D - 2 * H),
    entry(sumN, now - D - 5 * H, { all: { key: 'match', label: '2 / 2 matched' } }),
    entry(sumN, now - D - 5 * H - 20 * M, {
      code: SEED_CODE.sumN.replace('sum += x;', 'sum += x'),
    }),
    entry(trans, now - 3 * D),
    entry(trans, now - 3 * D - 9 * M, { stdin: '' }),
    entry(fib, now - 6 * D),
    // Notebook sessions: one row per session, not per cell run.
    nbEntry(iris, now - 50 * M, { key: 'ran', label: 'Session · ran clean' }, 7),
    nbEntry(diabetes, now - 2 * D, { key: 're', label: 'Error in cell 5' }, 5),
  ].sort((a, b) => b.at - a.at);

  return { snippets, history, activeId: palin.id };
};
