// Language catalogue, starter templates and the reads-stdin probes.
// Transcribed 1:1 from the prototype (`PG_LANGS`, `PG_TEMPLATES`, `PG_READS_INPUT`).
//
// ⚠️ FOUR LANGUAGES, NOT THE DESIGN'S EIGHTEEN. `POST /codingAssessment/playground/run` runs
// python, c, cpp and java; the other fourteen in the prototype have no engine behind them, so
// they are not offered rather than being offered and failing. Re-adding one is three edits:
// an entry here, its template below, and its `readsInput` probe — plus a CodeMirror parser in
// `@core/components/CodeMirror6` if it isn't one of the five that page already loads.
//
// NOTE on the emoji: the prototype uses an emoji glyph as each language's mark (🐍 ☕).
// CONVENTIONS bans emoji as *stand-ins* for an icon the design draws as SVG; here the emoji IS
// the design, so transcribing it is the 1:1 rule. Everything else in this module is SVG.
import type { LangId, Language } from './types';

export const PG_LANGS: readonly Language[] = [
  {
    id: 'python',
    name: 'Python',
    ver: '3.11',
    e: '🐍',
    file: 'main.py',
    popular: true,
    indent: 4,
    ms: 22,
    mem: 9.4,
  },
  {
    id: 'c',
    name: 'C',
    ver: 'GCC 13 · C17',
    e: '⚙️',
    file: 'main.c',
    popular: true,
    indent: 4,
    ms: 2,
    mem: 1.4,
  },
  {
    id: 'cpp',
    name: 'C++',
    ver: 'GCC 13 · C++20',
    e: '🔷',
    file: 'main.cpp',
    popular: true,
    indent: 4,
    ms: 3,
    mem: 3.2,
  },
  {
    id: 'java',
    name: 'Java',
    ver: 'OpenJDK 21',
    e: '☕',
    file: 'Main.java',
    popular: true,
    indent: 4,
    ms: 96,
    mem: 36.8,
  },
];

export const PG_LANG: Record<LangId, Language> = PG_LANGS.reduce<Record<string, Language>>(
  (acc, l) => {
    acc[l.id] = l;
    return acc;
  },
  {},
) as Record<LangId, Language>;

/**
 * Starter template per language: every one reads all numbers from stdin and prints the sum, so a
 * brand-new playground runs — and shows how input works — without any editing.
 */
export const PG_TEMPLATES: Record<LangId, string> = {
  python:
    'import sys\n\n# Reads every number from input and prints their sum\nnums = [int(x) for x in sys.stdin.read().split()]\nprint(sum(nums))\n',
  c: '#include <stdio.h>\n\n/* Reads every number from input and prints their sum */\nint main() {\n    long long sum = 0;\n    int x;\n    while (scanf("%d", &x) == 1) {\n        sum += x;\n    }\n    printf("%lld\\n", sum);\n    return 0;\n}\n',
  cpp: '#include <iostream>\nusing namespace std;\n\n// Reads every number from input and prints their sum\nint main() {\n    long long sum = 0, x;\n    while (cin >> x) {\n        sum += x;\n    }\n    cout << sum << endl;\n    return 0;\n}\n',
  java: 'import java.util.Scanner;\n\n// Reads every number from input and prints their sum\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        long sum = 0;\n        while (sc.hasNextInt()) {\n            sum += sc.nextInt();\n        }\n        System.out.println(sum);\n    }\n}\n',
};

/**
 * Does this program read standard input? Drives the "your program reads input, but Case N is
 * empty" warning on the editor. Transcribed from the prototype's `PG_READS_INPUT`.
 */
const READS_INPUT: Record<LangId, RegExp> = {
  python: /\binput\s*\(|sys\.stdin/,
  c: /scanf\s*\(|getchar\s*\(|fgets\s*\([^)]*stdin/,
  cpp: /cin\s*>>|getline\s*\(\s*cin|scanf\s*\(/,
  java: /new\s+Scanner\s*\(\s*System\.in|BufferedReader/,
};

/**
 * A language by id, falling back to Python. Persisted snippets outlive the catalogue — a store
 * written when more languages were offered must not crash the home screen on an unknown id.
 */
export const langOf = (id: string): Language => PG_LANG[id as LangId] ?? PG_LANG.python;

export const readsInput = (lang: LangId, code: string): boolean => {
  const re = READS_INPUT[lang];
  return !!re && re.test(code);
};

/** The Save sheet's tag chips. */
export const SAVE_TAGS = ['Lab', 'Practice', 'DSA', 'File I/O', 'Assignment', 'Exam prep'] as const;

/** Default stdin of a brand-new snippet's Case 1 (prototype `pgNewSnippet`). */
export const DEFAULT_STDIN = '4 8 15 16 23 42\n';

/** Upload limit the prototype enforces on a data file (1 MB). */
export const MAX_FILE_BYTES = 1_048_576;

/** Document types the "Upload from phone" picker accepts. */
export const UPLOAD_MIME = [
  'text/plain',
  'text/csv',
  'application/json',
  'text/tab-separated-values',
  'text/markdown',
] as const;

/** Default wall-clock limit per run, in seconds (prototype `pgNewSnippet` → `timeLimit: 2`). */
export const DEFAULT_TIME_LIMIT = 2;

/** History is capped at 300 entries, oldest dropped (prototype `pgmAddHist`). */
export const HISTORY_CAP = 300;
