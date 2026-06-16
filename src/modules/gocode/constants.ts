// Shared GoCode constants.

/** Sent in the submit body and as a history query param (observed `1`). */
export const ASSIGNMENT_TYPE_ID = 1;

/** Submission modes for submitGoCodeQuestion. NEVER send 3 (server rejects). */
export const SUBMISSION_TYPE = { Run: 1, Submit: 2 } as const;

/** Sphere Engine verdict: 15 = accepted. */
export const STATUS_ACCEPTED = 15;

/** The prototype shows 3 tiered hints; the API returns one — pad to this count. */
export const HINT_TIER_COUNT = 3;

/** Editor quick-insert toolbar keys (prototype). */
export const EDITOR_KEYS = ['\t', '{}', '[]', '()', ':', '"', '←', '→', '↑', '↓'] as const;

/**
 * Cosmetic emoji/version per language name (prototype only — the API has no such
 * field). Falls back to a generic glyph for unknown languages.
 */
export const LANG_META: Record<string, { emoji: string; version: string }> = {
  Python: { emoji: '🐍', version: '3.11' },
  JavaScript: { emoji: '⚡', version: 'Node 20' },
  TypeScript: { emoji: '📘', version: '5.4' },
  Java: { emoji: '☕', version: '21' },
  'C++': { emoji: '🧊', version: 'C++20' },
  C: { emoji: '⚙️', version: 'C17' },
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
