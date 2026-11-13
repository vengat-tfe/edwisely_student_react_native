// Self-learning question / option / solution text. Faculty HTML with optional LaTeX:
// LaTeX → the KaTeX WebView (RichText), other HTML → native RichHtml, plain text → <Text>.
// memo'd — the players re-render on every tap and timer tick (CLAUDE.md rich-content rules).
import { memo } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';

import { RichHtml } from '@core/components';

import { RichText } from '../ppt/MathText';
import { shouldTypeset } from '../ppt/latex';
import { FONTS, T } from '../theme';

const FONTS_RICH = { sans: FONTS.sans, bold: FONTS.sansBold, mono: FONTS.mono };
const COLORS_RICH = {
  ink: T.ink,
  muted: T.muted,
  primary: T.ink,
  line: T.line,
  surfaceAlt: T.surfaceAlt,
};
const HAS_TAG = /<[a-z][\s\S]*>/i;

/** RichHtml collapses whitespace (so long code wraps), which flattens code blocks: line breaks and
 *  indentation are made explicit inside <pre>, and ``` fences become <pre> (ISS_004). */
const escapeHtml = (t: string): string =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const hardenCode = (code: string): string =>
  code
    // Odd entries are real tags; a bare `<` in code (if i<2) is text.
    .split(/(<\/?[a-zA-Z][^>]*>)/)
    .map((part, k) =>
      k % 2
        ? part
        : part
            .replace(/</g, '&lt;')
            .replace(/\t/g, '    ')
            .replace(/\r?\n/g, '<br/>')
            .replace(/ {2}/g, '&nbsp;&nbsp;')
            .replace(/(^|<br\/>) /g, '$1&nbsp;'),
    )
    .join('')
    .replace(/^((?:<[^>]+>)*)<br\/>/, '$1')
    .replace(/<br\/>((?:<\/[^>]+>)*)$/, '$1');
/** HTML → plain text with its line breaks, for the maths renderer. */
const htmlToText = (h: string): string =>
  HAS_TAG.test(h)
    ? h
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|li|h\d|tr|pre)>/gi, '\n')
        .replace(/<li[^>]*>/gi, '• ')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, '&')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
    : h;

export const keepCodeLayout = (html: string): string =>
  html
    .replace(
      /```[\w+-]*[ \t]*\r?\n([\s\S]*?)```/g,
      (_, code: string) => `<pre>${escapeHtml(code)}</pre>`,
    )
    .replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/gi, (block) => {
      const m = /^(<pre\b[^>]*>)([\s\S]*)(<\/pre>)$/i.exec(block);
      return m ? `${m[1]}${hardenCode(m[2] ?? '')}${m[3]}` : block;
    });

export const SLRich = memo(
  ({
    html,
    style,
    background,
  }: {
    html: string | null | undefined;
    style: StyleProp<TextStyle>;
    background?: string;
  }): JSX.Element => {
    const s = keepCodeLayout(html ?? '');
    // The maths renderer shows its input as text — tags in it appeared literally (ISS_063).
    if (shouldTypeset(s))
      return <RichText content={htmlToText(s)} style={style} background={background} />;
    if (HAS_TAG.test(s))
      return (
        <RichHtml html={s} fonts={FONTS_RICH} colors={COLORS_RICH} textStyle={style} compact />
      );
    return <Text style={style}>{s}</Text>;
  },
);
SLRich.displayName = 'SLRich';
