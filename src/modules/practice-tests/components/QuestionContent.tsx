// Renders a question / solution body that MAY contain code blocks.
//
// Faculty author a question as one HTML string: prose, `<pre>` code, images, LaTeX — all mixed.
// This splits it into prose runs and code runs, renders the prose with the shared <RichText>
// (unchanged behaviour: HTML + KaTeX) and the code with <CodeBlock> — the same syntax-highlighting
// editor the coding-assessment module uses.
//
// SAFETY PROPERTY: content with NO `<pre>` block takes the exact same path it did before this
// component existed (isRichContent ? <RichText> : <Text>). Only questions that actually carry a
// code block render differently.
import { Fragment, memo, useMemo } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';

import { isRichContent, RichText, splitStatements } from '@modules/assessments';

import { CodeBlock } from './CodeBlock';

/** `<pre>` is the code-block marker. A bare inline `<code>` stays inline in the prose (it's a
 *  keyword mention like `int`, not a snippet) and is left to RichText. */
const PRE_RE = /<pre\b([^>]*)>([\s\S]*?)<\/pre>/gi;

/** Decode the entities faculty HTML actually contains. Order matters: `&amp;` LAST, otherwise
 *  `&amp;lt;` would decode twice and turn a literal "&lt;" into "<". */
const decodeEntities = (s: string): string =>
  s
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&(?:apos|#0*39);/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_m, d: string) => String.fromCharCode(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&amp;/gi, '&');

/** Turn a `<pre>` inner into plain source text: drop a `<code>` wrapper and any Prism/hljs
 *  `<span class=…>` colouring (the editor re-highlights from scratch), map `<br>` and block ends
 *  to newlines, then decode entities. Finally run the shared one-line-code rescue so a snippet
 *  authored jammed onto a single line still arrives with real line breaks. */
const preToCode = (inner: string): string =>
  splitStatements(
    decodeEntities(
      inner
        .replace(/^\s*<code\b[^>]*>([\s\S]*?)<\/code>\s*$/i, '$1')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(?:div|p|li|tr)>/gi, '\n')
        .replace(/<[^>]+>/g, ''),
    ),
  )
    .replace(/^\n+/, '')
    .replace(/\s+$/, '')
    // Collapse runs of blank lines to a single one — faculty snippets sometimes carry 2–3 blank
    // lines between methods, which render as a big vertical gap in the panel.
    .replace(/\n[ \t]*\n(?:[ \t]*\n)+/g, '\n\n');

/** True once the prose run has something to show — an empty `<p></p>` or stray whitespace left
 *  behind after pulling a `<pre>` out must not render (it would add a blank line / phantom row). */
const hasVisibleProse = (html: string): boolean =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .trim() !== '' || /<img\b/i.test(html);

interface Seg {
  kind: 'html' | 'code';
  text: string;
  hint: string;
}

/** Split the body into alternating prose / code segments, in document order. */
export const segmentContent = (html: string): Seg[] => {
  const segs: Seg[] = [];
  let last = 0;
  PRE_RE.lastIndex = 0;
  let m = PRE_RE.exec(html);
  while (m) {
    const before = html.slice(last, m.index);
    if (hasVisibleProse(before)) segs.push({ kind: 'html', text: before, hint: '' });
    const code = preToCode(m[2] ?? '');
    if (code !== '') segs.push({ kind: 'code', text: code, hint: `${m[1] ?? ''} ${m[2] ?? ''}` });
    last = m.index + m[0].length;
    m = PRE_RE.exec(html);
  }
  const tail = html.slice(last);
  if (hasVisibleProse(tail)) segs.push({ kind: 'html', text: tail, hint: '' });
  return segs;
};

export interface QuestionContentProps {
  value: string;
  color: string;
  fontSize: number;
  /** Style for the plain-<Text> fallback used when a prose run carries no HTML/LaTeX. */
  textStyle?: StyleProp<TextStyle>;
  showLoadingPlaceholder?: boolean;
}

// memo: the exam screen re-renders on every option tap and every timer tick. The question body
// is the expensive part (HTML parse, images, and on the math path a WebView), and none of its
// props change when the selection does — so without this each tap re-rendered the whole thing.
export const QuestionContent = memo(function QuestionContent({
  value,
  color,
  fontSize,
  textStyle,
  showLoadingPlaceholder = false,
}: QuestionContentProps): JSX.Element {
  const segs = useMemo(() => segmentContent(value), [value]);

  // No code block (or nothing parsed out) → the pre-existing path, untouched.
  if (!segs.some((s) => s.kind === 'code')) {
    return isRichContent(value) ? (
      <RichText
        value={value}
        color={color}
        fontSize={fontSize}
        showLoadingPlaceholder={showLoadingPlaceholder}
      />
    ) : (
      <Text style={textStyle}>{value}</Text>
    );
  }

  return (
    <View style={styles.stack}>
      {segs.map((seg, i) => (
        <Fragment key={i}>
          {seg.kind === 'code' ? (
            <CodeBlock code={seg.text} langHint={seg.hint} />
          ) : isRichContent(seg.text) ? (
            <RichText value={seg.text} color={color} fontSize={fontSize} />
          ) : (
            <Text style={textStyle}>{seg.text.trim()}</Text>
          )}
        </Fragment>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  stack: { gap: 10 },
});
