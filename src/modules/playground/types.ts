// Domain types for the playground module + its navigation param list.
// Shapes are transcribed from the prototype's store (`pgNewSnippet`, `pgCase`, `pgSimulate`,
// `pgmAddHist`, `PG_ML_PROBLEMS`) so the UI code reads the same field names as the design.

/**
 * The languages the execution endpoint runs. The prototype offered eighteen; the other fourteen
 * have no engine, so they are not offered (see constants.ts).
 */
export type LangId = 'python' | 'c' | 'cpp' | 'java';

export interface Language {
  id: LangId;
  name: string;
  /** Runtime label shown in the Output sheet subtitle, e.g. "GCC 13 · C++20". */
  ver: string;
  /** The design's emoji mark for this language. */
  e: string;
  /** Main file name, also the editor's first tab label. */
  file: string;
  popular?: boolean;
  /** Spaces the Tab key inserts. */
  indent: number;
  /** Baseline run time (ms) / memory (MB) the simulated runner starts from. */
  ms: number;
  mem: number;
}

/** A data file attached to a snippet. The program can `open()` it by name. */
export interface DataFile {
  id: string;
  name: string;
  content: string;
}

/** One test case: its stdin (typed or from a file) and, optionally, expected output. */
export interface TestCase {
  id: string;
  label: string;
  stdin: string;
  expected: string;
  /** "Check against expected output" is ticked. */
  checkOn: boolean;
  /** `'text'` = use `stdin`; anything else is a {@link DataFile} id to read instead. */
  src: string;
}

export type CellType = 'md' | 'code';

/** A table output (a pandas DataFrame `repr`, structured). */
export interface NbTableOut {
  columns: string[];
  rows: (string | number)[][];
  /** "500 rows × 6 columns" footer. */
  shape?: [number, number];
}

/** A metric block output (`evaluate(...)` in the ML problems). */
export interface NbMetricOut {
  label: string;
  value: string;
  help?: string;
}

export interface CellOutput {
  /** Plain stdout / repr text. */
  text?: string;
  table?: NbTableOut;
  metrics?: NbMetricOut[];
  /** A matplotlib figure, as a base64 PNG (no data: prefix). */
  image?: string;
  /** Traceback text; renders in the danger palette. */
  error?: string;
}

export interface NotebookCell {
  id: string;
  type: CellType;
  src: string;
  out: CellOutput | null;
  /** The `[N]` execution counter, null until the cell has run. */
  count: number | null;
}

export type SnippetKind = 'script' | 'notebook';

export interface Snippet {
  id: string;
  name: string;
  lang: LangId;
  kind: SnippetKind;
  /** Which simulated behaviour the offline runner mimics for this snippet. */
  behavior: string;
  code: string;
  tags: string[];
  files: DataFile[];
  cases: TestCase[];
  /** Notebook cells; empty for a script snippet. */
  cells: NotebookCell[];
  /** Wall-clock limit per run, in seconds. */
  timeLimit: number;
  /** Command-line arguments, space-separated. */
  args: string;
  saved: boolean;
  updated: number;
  /** Snapshots taken at the last Save — the three are what the dirty dot compares against. */
  savedCode: string | null;
  savedCases: string | null;
  savedFiles: string | null;
}

export type RunStatus =
  | 'ok'
  /** Compilation Error (engine status 3). */
  | 'ce'
  /** Runtime Error, including a crash or an internal autograder error (14). */
  | 're'
  /** Time Limit Exceeded — roughly 5 s per case (12). */
  | 'tle'
  /** Memory Limit Exceeded — 256 MB (13). */
  | 'mle';

/** A file the program wrote while running. */
export interface OutFile {
  name: string;
  content: string;
}

export interface RunResult {
  status: RunStatus;
  stdout: string;
  stderr: string;
  /** Compiler diagnostics; non-empty only for `status: 'ce'`. */
  compile: string;
  exit: number;
  /** Wall-clock ms and peak MB. The live engine reports neither, so both are optional and the
   *  Output sheet simply leaves them out of its subtitle. The simulated runner still fills them. */
  ms?: number;
  mem?: number;
  outFiles: OutFile[];
  /** False when the result came from the simulated runner rather than a real engine. */
  live: boolean;
  /** True when a live run was attempted and failed, so we fell back. */
  fallback: boolean;
}

export type VerdictKey = 'match' | 'mismatch' | 'ce' | 're' | 'tle' | 'ran' | 'snap';

export interface Verdict {
  key: VerdictKey;
  label: string;
}

/** One row of the expected-vs-yours comparison. */
export interface DiffRow {
  i: number;
  exp: string | undefined;
  got: string | undefined;
  same: boolean;
}

export interface CompareResult {
  match: boolean;
  /** Index of the first differing line, or -1 when they match. */
  first: number;
  rows: DiffRow[];
}

export type DiffLineKind = 'same' | 'add' | 'del';

export interface DiffLine {
  t: DiffLineKind;
  l: string;
}

export type HistoryKind = 'run' | 'all' | 'nb' | 'snap';

export interface HistoryEntry {
  id: string;
  at: number;
  snippetId: string;
  name: string;
  lang: LangId;
  /** The code exactly as it was when this ran — what Restore puts back. */
  code: string;
  stdin: string;
  caseLabel: string;
  res: RunResult | null;
  verdict: Verdict;
  kind: HistoryKind;
  /** Expected output of the case, when it was being checked. */
  expected: string | null;
  /** Notebook runs record their cells instead of a single `code` body. */
  cells?: { type: CellType; src: string }[];
  /** Notebook session runs coalesce: how many cell runs this entry covers. */
  runs?: number;
}

/** The verdict of one Run-all, plus a per-case breakdown. */
export interface AllRunSummary {
  key: VerdictKey;
  label: string;
  verdicts: { id: string; label: string; v: Verdict }[];
}

/** One result cell, keyed `${snippetId}:${caseId}` in the slice. */
export interface CaseResult {
  res: RunResult;
  verdict: Verdict;
}

export type MlTask = 'regression' | 'classification';

export interface MlTier {
  name: 'Bronze' | 'Silver' | 'Gold';
  /** Metric value this tier needs. */
  threshold: number;
  points: number;
}

export interface MlStep {
  t: string;
  d: string;
  hint: string;
  /** Which fact the notebook must report for this step to tick off. */
  fact: keyof MlFacts;
  /** For `df_shape`, the row count that counts as done. */
  rows?: number;
}

/** What the notebook kernel reports back about the student's session. */
export interface MlFacts {
  df_shape?: [number, number];
  plotted?: boolean;
  split?: boolean;
  model_fitted?: boolean;
  evaluated?: boolean;
}

export interface MlSubmission {
  id: string;
  at: number;
  score: number;
  tier: MlTier['name'] | null;
}

export interface MlProblem {
  id: string;
  title: string;
  task: MlTask;
  mode: 'Guided' | 'Open';
  level: string;
  /** The CSV the student gets. */
  data: string;
  /** The held-back CSV scoring runs against. Never shown. */
  hidden: string;
  target: string;
  hiddenRows: number;
  metric: string;
  metricHelp: string;
  tiers: MlTier[];
  statement: string;
  columns: [string, string][];
  steps: MlStep[] | null;
  nudges: string[];
  /** Starter cells for the notebook. */
  starter: () => NotebookCell[];
}

/** Per-problem ML progress. */
export interface MlState {
  cells: NotebookCell[];
  subs: MlSubmission[];
  best: number | null;
  facts: MlFacts | null;
}

/** What `runCode` is handed. Engine-agnostic by design — see services/execution.ts. */
export interface RunRequest {
  lang: LangId;
  code: string;
  stdin: string;
  files: OutFile[];
  args: string[];
  timeLimit: number;
  behavior: string;
}

/** Per-module navigation params. */
export type PlaygroundStackParamList = {
  PlaygroundHome: undefined;
  Editor: undefined;
  RunDetail: { historyId: string };
  /** `problemId` is required for mode 'ml' — it says which ML problem's notebook this is. */
  Notebook: { mode: 'pg' | 'ml'; problemId?: string };
  MlList: undefined;
  MlProblem: { problemId: string };
};
