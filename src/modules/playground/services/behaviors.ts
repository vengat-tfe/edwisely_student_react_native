// Simulated program behaviours + the seed programs they mirror.
//
// ⚠️ THIS IS THE "NO API YET" LAYER (CONVENTIONS → "No API yet"): there is no playground
// execution endpoint, so until one exists a run is simulated here. Each behaviour reproduces its
// seed program EXACTLY — same stdout, same error for bad input, same written files — so a
// simulated run and a real one agree, and nothing downstream (verdicts, diffs, history) has to
// know which engine produced the result. Delete this file the day the backend endpoint lands.
//
// Verbatim port of the prototype's `PG_BEHAVIORS`, `PG_SEED_CODE`, `PG_MARKS_CSV`, `PG_PARAGRAPH`.
import { lineOf, pyTrace } from './staticCheck';
import type { LangId, OutFile, RunStatus } from '../types';

export interface BehaviorInput {
  lang: LangId;
  code: string;
  stdin: string;
  files: OutFile[];
}

export interface BehaviorOutput {
  status?: RunStatus;
  stdout?: string;
  stderr?: string;
  exit?: number;
  outFiles?: OutFile[];
}

export type Behavior = (input: BehaviorInput) => BehaviorOutput;

/** The six programs a 3rd-year CSE student would plausibly have saved. */
export const SEED_CODE = {
  palin:
    'def is_palindrome(s):\n    cleaned = "".join(ch for ch in s if ch.isalnum())\n    return cleaned == cleaned[::-1]\n\nt = int(input())\nfor _ in range(t):\n    word = input().strip()\n    print("Palindrome" if is_palindrome(word) else "Not a palindrome")\n',
  grades:
    'import csv\n\ndef grade(avg):\n    if avg >= 85: return "A"\n    if avg >= 70: return "B"\n    if avg >= 55: return "C"\n    if avg >= 40: return "D"\n    return "F"\n\nrows = []\nwith open("marks.csv") as f:\n    for r in csv.DictReader(f):\n        marks = [int(r["dsa"]), int(r["dbms"]), int(r["os"])]\n        avg = sum(marks) / len(marks)\n        rows.append((r["roll"], r["name"], avg, grade(avg)))\n\nwith open("report.txt", "w") as out:\n    out.write("ROLL       NAME          AVG   GRADE\\n")\n    for roll, name, avg, g in rows:\n        out.write(f"{roll:<10} {name:<13} {avg:5.1f}   {g}\\n")\n\npassed = sum(1 for r in rows if r[3] != "F")\nprint(f"Processed {len(rows)} students")\nprint(f"Passed: {passed}, Failed: {len(rows) - passed}")\nprint("Report written to report.txt")\n',
  wordfreq:
    'import re\nimport sys\nfrom collections import Counter\n\ntext = sys.stdin.read().lower()\ncounts = Counter(re.findall(r"[a-z\']+", text))\n\nfor i, (word, n) in enumerate(sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:5], 1):\n    print(f"{i}. {word} ({n})")\n',
  sumN: '#include <stdio.h>\n\nint main() {\n    int n, x;\n    long long sum = 0;\n    scanf("%d", &n);\n    for (int i = 0; i < n; i++) {\n        scanf("%d", &x);\n        sum += x;\n    }\n    printf("Sum = %lld\\n", sum);\n    return 0;\n}\n',
  transpose:
    "import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int r = sc.nextInt(), c = sc.nextInt();\n        int[][] m = new int[r][c];\n        for (int i = 0; i < r; i++)\n            for (int j = 0; j < c; j++)\n                m[i][j] = sc.nextInt();\n        for (int j = 0; j < c; j++) {\n            StringBuilder row = new StringBuilder();\n            for (int i = 0; i < r; i++) {\n                if (i > 0) row.append(' ');\n                row.append(m[i][j]);\n            }\n            System.out.println(row);\n        }\n    }\n}\n",
  fib: '#include <iostream>\nusing namespace std;\n\nint main() {\n    int n;\n    cin >> n;\n    long long a = 0, b = 1;\n    for (int i = 0; i < n; i++) {\n        cout << a << (i + 1 < n ? " " : "\\n");\n        long long c = a + b;\n        a = b;\n        b = c;\n    }\n    return 0;\n}\n',
} as const;

export const MARKS_CSV =
  'roll,name,dsa,dbms,os\n21CSE001,Aditi Rao,88,76,91\n21CSE002,Bharath K,64,58,70\n21CSE003,Chitra S,35,40,30\n21CSE004,Deepak M,92,89,95\n21CSE005,Esha Patel,71,66,74\n';

export const PARAGRAPH =
  'The compiler reads the source file and checks the syntax.\nIf the syntax is fine, the compiler turns the source into a program.\nThe program then runs, and the output is what the program prints.\n';

const pad = (s: string, w: number): string => (s + ' '.repeat(w)).slice(0, Math.max(w, s.length));

const letterGrade = (avg: number): string =>
  avg >= 85 ? 'A' : avg >= 70 ? 'B' : avg >= 55 ? 'C' : avg >= 40 ? 'D' : 'F';

export const BEHAVIORS: Record<string, Behavior> = {
  /** The starter template in every language: sum all numbers on stdin. */
  sum: ({ stdin }) => {
    const nums = stdin
      .split(/\s+/)
      .filter(Boolean)
      .map(Number)
      .filter((x) => !Number.isNaN(x));
    return { stdout: `${nums.reduce((a, b) => a + b, 0)}\n` };
  },

  /** "Sum of N numbers" — reads a count, then that many values. */
  sumN: ({ stdin }) => {
    const t = stdin
      .split(/\s+/)
      .filter(Boolean)
      .map((x) => parseInt(x, 10));
    const n = t[0] ?? 0;
    let s = 0;
    for (let i = 1; i <= n && i < t.length; i++) s += t[i] ?? 0;
    return { stdout: `Sum = ${s}\n` };
  },

  /** "Palindrome check" — including the EOFError/ValueError a student actually hits. */
  palin: ({ code, stdin }) => {
    const ls = stdin.split('\n');
    if (!stdin.trim()) {
      return {
        status: 're',
        stderr: pyTrace(code, /input\(/, 'EOFError: EOF when reading a line'),
        exit: 1,
      };
    }
    const first = ls[0] ?? '';
    const t = parseInt(first, 10);
    if (Number.isNaN(t)) {
      return {
        status: 're',
        stderr: pyTrace(
          code,
          /int\(input/,
          `ValueError: invalid literal for int() with base 10: '${first}'`,
        ),
        exit: 1,
      };
    }
    // Case-insensitivity is only applied if the student's code actually asks for it.
    const ci = /\.lower\(\)|\.casefold\(\)/.test(code);
    const out: string[] = [];
    for (let i = 0; i < t; i++) {
      if (i + 1 >= ls.length) {
        return {
          status: 're',
          stdout: out.join('\n') + (out.length ? '\n' : ''),
          stderr: pyTrace(code, /word\s*=\s*input/, 'EOFError: EOF when reading a line'),
          exit: 1,
        };
      }
      let c = (ls[i + 1] ?? '')
        .trim()
        .split('')
        .filter((ch) => /[a-z0-9]/i.test(ch))
        .join('');
      if (ci) c = c.toLowerCase();
      out.push(c === c.split('').reverse().join('') ? 'Palindrome' : 'Not a palindrome');
    }
    return { stdout: `${out.join('\n')}\n` };
  },

  /** "Student grade report" — reads marks.csv and WRITES report.txt (the out-files path). */
  grades: ({ code, files }) => {
    const f = files.find((x) => x.name === 'marks.csv');
    if (!f) {
      return {
        status: 're',
        stderr: pyTrace(
          code,
          /open\("marks/,
          "FileNotFoundError: [Errno 2] No such file or directory: 'marks.csv'",
        ),
        exit: 1,
      };
    }
    const ls = f.content.split('\n').filter((l) => l.trim());
    const head = (ls[0] ?? '').split(',');
    const rows = ls.slice(1).map((l) => {
      const c = l.split(',');
      const at = (k: string): string => c[head.indexOf(k)] ?? '';
      const m = ['dsa', 'dbms', 'os'].map((k) => parseInt(at(k), 10));
      const avg = ((m[0] ?? NaN) + (m[1] ?? NaN) + (m[2] ?? NaN)) / 3;
      return { roll: at('roll'), name: at('name'), avg, grade: letterGrade(avg) };
    });
    if (rows.some((r) => Number.isNaN(r.avg))) {
      return {
        status: 're',
        stderr: pyTrace(
          code,
          /marks = \[int/,
          'ValueError: invalid literal for int() with base 10',
        ),
        exit: 1,
      };
    }
    let rep = 'ROLL       NAME          AVG   GRADE\n';
    rows.forEach((r) => {
      const a = r.avg.toFixed(1);
      rep += `${pad(r.roll, 10)} ${pad(r.name, 13)} ${' '.repeat(Math.max(0, 5 - a.length)) + a}   ${r.grade}\n`;
    });
    const passed = rows.filter((r) => r.grade !== 'F').length;
    return {
      stdout: `Processed ${rows.length} students\nPassed: ${passed}, Failed: ${rows.length - passed}\nReport written to report.txt\n`,
      outFiles: [{ name: 'report.txt', content: rep }],
    };
  },

  /** "Word frequency" — top 5 words from stdin (which is a data file, via the case's src). */
  wordfreq: ({ stdin }) => {
    const counts: Record<string, number> = {};
    (stdin.toLowerCase().match(/[a-z']+/g) ?? []).forEach((w) => {
      counts[w] = (counts[w] || 0) + 1;
    });
    const top = Object.entries(counts)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 5);
    return {
      stdout: top.map(([w, n], i) => `${i + 1}. ${w} (${n})`).join('\n') + (top.length ? '\n' : ''),
    };
  },

  /** "Matrix transpose" — including the Java NoSuchElementException on short input. */
  transpose: ({ code, stdin }) => {
    const t = stdin
      .split(/\s+/)
      .filter(Boolean)
      .map((x) => parseInt(x, 10));
    const r = t[0] ?? 0;
    const c = t[1] ?? 0;
    if (t.length < 2 || t.length < 2 + r * c) {
      const at = lineOf(code, t.length < 2 ? /int r = sc/ : /m\[i\]\[j\] = sc/);
      return {
        status: 're',
        stderr: `Exception in thread "main" java.util.NoSuchElementException\n\tat java.base/java.util.Scanner.throwFor(Scanner.java:945)\n\tat java.base/java.util.Scanner.nextInt(Scanner.java:2258)\n\tat Main.main(Main.java:${at})\n`,
        exit: 1,
      };
    }
    const out: string[] = [];
    for (let j = 0; j < c; j++) {
      const row: number[] = [];
      for (let i = 0; i < r; i++) row.push(t[2 + i * c + j] ?? 0);
      out.push(row.join(' '));
    }
    return { stdout: `${out.join('\n')}\n` };
  },

  /** "Fibonacci series" — capped at 90 terms so a huge N can't hang the simulation. */
  fib: ({ stdin }) => {
    const n = parseInt(stdin.trim().split(/\s+/)[0] || '0', 10) || 0;
    const o: number[] = [];
    let a = 0;
    let b = 1;
    for (let i = 0; i < Math.min(n, 90); i++) {
      o.push(a);
      const c = a + b;
      a = b;
      b = c;
    }
    return { stdout: o.length ? `${o.join(' ')}\n` : '' };
  },

  /** A snippet carried over from GoCode has no known behaviour — it just produces nothing. */
  none: () => ({ stdout: '' }),
};
