// Shared GoCode constants.

/** Sent in the submit body and as a history query param (observed `1`). */
export const ASSIGNMENT_TYPE_ID = 1;

/** Submission modes for submitGoCodeQuestion. NEVER send 3 (server rejects). */
export const SUBMISSION_TYPE = { Run: 1, Submit: 2 } as const;

/** Sphere Engine verdict: 15 = accepted. */
export const STATUS_ACCEPTED = 15;

/** The prototype shows 3 tiered hints; the API returns one — pad to this count. */
export const HINT_TIER_COUNT = 3;

// GC_042 — `EDITOR_KEYS` (the old flat quick-insert row) is gone: the symbol strip is now the
// shared `SymbolBar` in @core/components, which owns its own key sets.

/**
 * Cosmetic emoji/version per language name (prototype only — the API has no such
 * field). Falls back to a generic glyph for unknown languages.
 */
export const LANG_META: Record<string, { emoji: string; version: string }> = {
  Python: { emoji: '🐍', version: '3.11' },
  JavaScript: { emoji: '⚡', version: 'Node 20' },
  TypeScript: { emoji: '📘', version: '5.4' },
  Java: { emoji: '☕', version: '21' },
  'C++': { emoji: '🔷', version: '20' },
  C: { emoji: '⚙️', version: '17' },
  Go: { emoji: '🦫', version: '1.22' },
  Rust: { emoji: '🦀', version: '1.77' },
  Kotlin: { emoji: '🟪', version: '1.9' },
  Swift: { emoji: '🦅', version: '5.10' },
  Ruby: { emoji: '💎', version: '3.3' },
  'C#': { emoji: '🟦', version: '12' },
  PHP: { emoji: '🐘', version: '8.3' },
  SQL: { emoji: '🗄️', version: 'PG 16' },
};

export const langMeta = (name: string): { emoji: string; version: string } =>
  LANG_META[name] ?? { emoji: '💻', version: '' };

/**
 * API language name → highlight.js language id, for the editor's syntax colouring
 * (GC_036). Keys are lower-cased on lookup because the name reaches us from several
 * fields (`languages[].language`, a reference solution's `language`, a submission's
 * `compiler_name`) with inconsistent casing. Unknown languages fall back to `plaintext`,
 * which renders uncoloured rather than mis-tokenised.
 */
const LANG_HIGHLIGHT: Record<string, string> = {
  python: 'python',
  javascript: 'javascript',
  typescript: 'typescript',
  java: 'java',
  'c++': 'cpp',
  cpp: 'cpp',
  c: 'c',
  go: 'go',
  golang: 'go',
  rust: 'rust',
  kotlin: 'kotlin',
  swift: 'swift',
  ruby: 'ruby',
  'c#': 'csharp',
  csharp: 'csharp',
  php: 'php',
  sql: 'sql',
};

export const highlightLanguage = (name: string | undefined): string =>
  (name && LANG_HIGHLIGHT[name.trim().toLowerCase()]) || 'plaintext';

/**
 * Per-language starter stub, used ONLY when the question itself ships no `boiler_plate`
 * (GoCode sends the literal string "None" for most questions, which is why the editor
 * opened empty). These are the SAME templates the coding-assessment module ships
 * (`STARTER_TEMPLATES` in its api service), so a student meets the same scaffold in both
 * editors. Keys are lower-cased language names; a language with no entry here and no
 * `boiler_plate` still opens empty rather than on a guessed stub that may not compile.
 */
export const STARTER_TEMPLATES: Record<string, string> = {
  // prettier-ignore
  javascript:
    'process.stdin.resume();\n' +
    "process.stdin.setEncoding('utf8');\n" +
    'let input = [];\n' +
    "process.stdin.on('data', d => input.push(d));\n" +
    "process.stdin.on('end', () => {\n" +
    "  const lines = input.join('').trim().split('\\n');\n" +
    '  // Your solution here\n' +
    '});',

  // prettier-ignore
  python:
    'import sys\n' +
    'input = sys.stdin.readline\n' +
    '\n' +
    '# Your solution here',

  // prettier-ignore
  java:
    'import java.util.*;\n' +
    'import java.io.*;\n' +
    '\n' +
    'public class Main {\n' +
    '    public static void main(String[] args) throws Exception {\n' +
    '        Scanner sc = new Scanner(System.in);\n' +
    '        // Your solution here\n' +
    '    }\n' +
    '}',

  // prettier-ignore
  'c++':
    '#include <bits/stdc++.h>\n' +
    'using namespace std;\n' +
    '\n' +
    'int main() {\n' +
    '    ios_base::sync_with_stdio(false);\n' +
    '    cin.tie(NULL);\n' +
    '\n' +
    '    // Your solution here\n' +
    '\n' +
    '    return 0;\n' +
    '}',

  // prettier-ignore
  c:
    '#include <stdio.h>\n' +
    '#include <stdlib.h>\n' +
    '\n' +
    'int main() {\n' +
    '    // Your solution here\n' +
    '\n' +
    '    return 0;\n' +
    '}',
};
