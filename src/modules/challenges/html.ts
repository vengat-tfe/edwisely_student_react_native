// Faculty-authored coding-challenge content arrives as HTML: the problem statement and
// hint carry real markup, and other fields (title, examples, constraints, test cases)
// routinely carry at least entities — `&lt;`, `&gt;`, `&nbsp;` — because they describe
// code.
//
// Two different treatments are needed, which is why this isn't one function:
//   • BLOCK content (statement, hint) keeps its markup and renders on the NATIVE
//     `RichHtml` path, so paragraphs, lists, <code> and <b> survive. Never a WebView —
//     only LaTeX earns one (CLAUDE.md, rich question content).
//   • INLINE/one-line content (card titles, a test case's input) must be flat text: it
//     renders in a `<Text numberOfLines={1}>` or a monospace row where a tag would show
//     up literally and a block renderer makes no sense.

/** `&lt;` → `<` etc. `&amp;` is decoded LAST so `&amp;lt;` doesn't collapse to `<`. */
export const decodeEntities = (s: string): string =>
  (s || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&amp;/gi, '&');

/** True when the string still contains real markup AFTER entity decoding — which is
 *  what decides whether it needs RichHtml or a plain `<Text>`. Checking before decoding
 *  would miss entity-encoded markup (`&lt;p&gt;…`), the exact case that renders as
 *  visible tag soup. */
export const hasHtml = (s: string): boolean => /<\/?[a-z][^>]*>/i.test(decodeEntities(s || ''));

/** Entity-ENCODED tags, e.g. `&lt;p&gt;` — markup the backend escaped on the way out. */
const ENCODED_TAG = /&lt;\/?[a-z][^&]*&gt;/i;

const stripTags = (s: string): string =>
  s
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|tr)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<\/li>/gi, '\n')
    .replace(/<[^>]+>/g, '');

/**
 * Flatten markup to readable plain text for one-line / monospace contexts. Block-level
 * tags become line breaks and list items get a bullet, so a flattened statement still
 * reads as sentences rather than one run-on line.
 *
 * ORDER MATTERS, and it differs per input — doing it one way for everything loses data:
 *   • Decode-then-strip is required for entity-ENCODED markup (`&lt;p&gt;x&lt;/p&gt;`),
 *     which would otherwise survive stripping and print as visible tags.
 *   • Strip-then-decode is required for everything else, because these are CODE
 *     descriptions: decoding `Print x &lt; y &amp;&amp; y &gt; 0` first would turn it
 *     into `x < y && y > 0`, and the tag regex would then eat `< y && y >` as a tag.
 * So detect which kind it is, once, and pick the order accordingly.
 */
export const htmlToPlain = (s: string): string => {
  const raw = s || '';
  const flat = ENCODED_TAG.test(raw)
    ? stripTags(decodeEntities(raw))
    : decodeEntities(stripTags(raw));
  return flat
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};

/** Same, but collapsed to a SINGLE line — for titles and list rows. */
export const htmlToOneLine = (s: string): string =>
  htmlToPlain(s)
    .replace(/\s*\n+\s*/g, ' ')
    .trim();
