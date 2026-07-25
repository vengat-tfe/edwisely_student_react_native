// Personality helpers — score banding, archetype fallback, and a TINY markdown parser
// (no dependency) for the report's strengths/growth text + how-to-study action items.
import type { PersonalityType, Scores, TraitKey } from './types';
import { PERSONALITY_TYPES } from './data/personality';

/** Score band thresholds (handoff): High ≥ 67 · Moderate 34–66 · Low < 34. */
export const bandLabel = (v: number): 'High' | 'Moderate' | 'Low' =>
  v >= 67 ? 'High' : v >= 34 ? 'Moderate' : 'Low';

/** Archetype FALLBACK when the report has no profile_type: highest of O/A/C/N (E excluded).
 *  Uses RAW scores — highest N ⇒ Anchor, per the handoff's type table. */
export const deriveType = (scores: Scores): PersonalityType => {
  const entries: [TraitKey, string][] = [
    ['O', 'Explorer'],
    ['A', 'Collaborator'],
    ['C', 'Driver'],
    ['N', 'Anchor'],
  ];
  let bestKey = 'Explorer';
  let bestV = -1;
  entries.forEach(([k, t]) => {
    if (scores[k] > bestV) {
      bestV = scores[k];
      bestKey = t;
    }
  });
  return PERSONALITY_TYPES[bestKey] ?? PERSONALITY_TYPES.Explorer!;
};

// ── tiny markdown ──────────────────────────────────────────────────────────
// Supports ONLY the subset the report actually uses: `## heading`, `**bold**`, and
// `-` / `1.` list items. Output is a flat list of blocks the renderer maps to <Text>.
export type MdSpan = { text: string; bold: boolean };
export type MdBlock =
  | { kind: 'heading'; spans: MdSpan[] }
  | { kind: 'paragraph'; spans: MdSpan[] }
  | { kind: 'listItem'; spans: MdSpan[] };

/** Split a line into bold / plain spans on `**…**`. Also bolds any `highlights` substrings. */
export const parseInline = (line: string, highlights: string[] = []): MdSpan[] => {
  // First mark the highlight substrings by wrapping them in ** so the same splitter handles them.
  let s = line;
  highlights
    .filter((h) => h.trim().length > 0)
    // longest first so a shorter highlight doesn't split inside a longer one
    .sort((a, b) => b.length - a.length)
    .forEach((h) => {
      if (!s.includes(`**${h}**`)) s = s.split(h).join(`**${h}**`);
    });
  const spans: MdSpan[] = [];
  const re = /\*\*(.+?)\*\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) !== null) {
    if (m.index > last) spans.push({ text: s.slice(last, m.index), bold: false });
    spans.push({ text: m[1] ?? '', bold: true });
    last = m.index + m[0].length;
  }
  if (last < s.length) spans.push({ text: s.slice(last), bold: false });
  return spans.length ? spans : [{ text: s, bold: false }];
};

/** Parse a small markdown string into blocks. Blank lines separate paragraphs. */
export const parseMarkdown = (md: string | null | undefined): MdBlock[] => {
  if (!md) return [];
  const blocks: MdBlock[] = [];
  md.split('\n').forEach((raw) => {
    const line = raw.trim();
    if (!line) return;
    if (line.startsWith('#')) {
      blocks.push({ kind: 'heading', spans: parseInline(line.replace(/^#+\s*/, '')) });
    } else if (/^(-|\*|\d+\.)\s+/.test(line)) {
      blocks.push({ kind: 'listItem', spans: parseInline(line.replace(/^(-|\*|\d+\.)\s+/, '')) });
    } else {
      blocks.push({ kind: 'paragraph', spans: parseInline(line) });
    }
  });
  return blocks;
};
