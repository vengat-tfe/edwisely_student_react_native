// Rich content for objective questions/options: HTML (faculty markup like <b><i>…) +
// LaTeX ($…$) rendering, and a full-screen image viewer.
//
// `RichText` is a tiny auto-height WebView that sets the content as innerHTML (so HTML
// tags render — unlike challenges/MathText which uses textContent) and runs KaTeX over
// any $…$. Use `isRichContent` to fall back to a plain <Text> for simple strings so we
// only mount a WebView when needed (a question always; most options don't).
//
// ⚠️ PLATFORM: identical on iOS + Android (react-native-webview). KaTeX loads from a CDN,
// so math needs network — the question/option images are remote too, so the test screen
// already assumes connectivity.
import { memo, useMemo, useState } from 'react';
import { Dimensions, Image, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import {
  RichHtml,
  Skeleton,
  Touchable,
  type RichHtmlColors,
  type RichHtmlFonts,
} from '@core/components';

import { Icon } from './Icons';
import { FONTS, PRIMARY, T } from './theme';

const KATEX = 'https://cdn.jsdelivr.net/npm/katex@0.16.9/dist';
// Code-block chrome (shaded panel + hairline border). Warm tones from the app's neutral scale
// (bg #FAF8F4 · surfaceAlt #F4F1EB · line #E7E3DB) so the panel blends with the page instead of
// reading as a cool grey box on the warm cream background. Fixed values — the WebView is
// transparent over a light surface and a theme token isn't reachable from inside it.
const CODE_BG = '#F4F1EB';
const CODE_BORDER = '#E7E3DB';
// A crisp dark ink for code — higher contrast than body prose so the monospace reads cleanly.
const CODE_FG = '#241E33';

// Tag names faculty HTML actually uses. The list exists so a REAL tag is told apart from code
// that merely looks like one — see HTML_RE.
const HTML_TAGS =
  'p|br|b|i|u|em|strong|span|div|pre|code|img|a|ul|ol|li|dl|dt|dd|table|thead|tbody|tfoot|tr|td|th|' +
  'caption|colgroup|col|h[1-6]|hr|sub|sup|small|big|font|center|blockquote|q|cite|abbr|kbd|samp|var|' +
  'tt|mark|del|ins|s|strike|figure|figcaption|section|article|header|footer|nav|aside|main|label|' +
  'details|summary|picture|source|video|audio|iframe|svg|math';
/** Real HTML: any CLOSING tag, an opening tag with a known HTML name, or an HTML comment.
 *  Deliberately NOT a loose `<…>` match: Java generics (`List<Integer>`, `ArrayList<>`) and
 *  comparisons (`a < b`) would pass that, and a false positive here is destructive — the content
 *  gets routed to the HTML renderer, which parses `<Integer>` as an unclosed element and SWALLOWS
 *  the rest of the string. Generics have no `</…>` and no HTML tag name, so they now read as
 *  plain text. */
const HTML_RE = new RegExp(`</[a-z][a-z0-9]*\\s*>|<(?:${HTML_TAGS})(?:\\s[^<>]*)?/?>|<!--`, 'i');
const ENTITY_RE = /&(?:nbsp|amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/i;

/** True when the string carries HTML tags, HTML entities, or LaTeX — needs a rich renderer. */
export const isRichContent = (s: string | null | undefined): boolean =>
  !!s && (HTML_RE.test(s) || ENTITY_RE.test(s) || /\$[^$]+\$/.test(s) || /\\\(|\\\[/.test(s));

// A backslash-prefixed LaTeX macro (\left, \dfrac, \tan, \sqrt, …) is an UNAMBIGUOUS math signal —
// far more reliable than the `$…$` delimiter heuristic, and (unlike it) it survives a formula that
// spans multiple LINES. That's the fix for stems whose `$…$` block wraps across a newline: the
// `$…$` check below keeps its `\n` guard on purpose (so plain text carrying two `$` amounts —
// currency — isn't mis-routed to KaTeX), and this macro check catches the real multi-line formula
// that guard would otherwise miss. Curated to genuine math commands, `\b`-terminated, so prose and
// Windows-ish paths don't false-positive; and a false positive only keeps the safe WebView path.
const LATEX_MACRO_RE =
  /\\(left|right|frac|dfrac|tfrac|cdot|times|div|sqrt|sum|prod|int|lim|infty|pi|theta|alpha|beta|gamma|delta|lambda|sigma|omega|phi|rho|tau|mu|nu|sin|cos|tan|cot|sec|csc|log|ln|exp|leq|geq|neq|approx|equiv|pm|mp|vec|hat|overline|underline|begin|end|binom|partial|nabla|forall|exists|subset|supset|cup|cap|rightarrow|leftarrow|Rightarrow|angle|circ|prime|ldots|cdots|mathbb|mathrm|mathbf|boldsymbol|text)\b/;

/** True when the string carries LaTeX math — must use the WebView+KaTeX path (RichHtml,
 *  the native renderer, can't typeset math). HTML-without-math renders natively instead.
 *  Errs toward the WebView (a false positive only keeps the safe math path). */
const hasMath = (s: string): boolean =>
  /data-latex|pr-eq|katex/i.test(s) ||
  /\$[^$\n]+\$/.test(s) ||
  /\\\(|\\\[/.test(s) ||
  LATEX_MACRO_RE.test(s);

/** True when the string carries a code block (`<pre>` / `<code>`). Code MUST take the WebView
 *  path: buildHtml preserves indentation + newlines (white-space:pre-wrap) and rescues code
 *  jammed onto one line (splitStatements). The native RichHtml renderer styles code with
 *  whiteSpace:'normal', which collapses all that into a single wrapped blob — so a program
 *  loses its line breaks and reads as run-together text. Errs toward the WebView. */
const hasCode = (s: string): boolean => /<pre[\s>]|<code[\s>]/i.test(s);

// Tokens for the native @core RichHtml renderer (non-math content). `italic` uses the
// bundled Instrument Serif italic (Inter ships no italic face).
const RICH_FONTS: RichHtmlFonts = {
  sans: FONTS.sans,
  bold: FONTS.sansBold,
  italic: FONTS.serifItalic,
  mono: FONTS.mono,
  monoBold: FONTS.monoBold,
};
const RICH_COLORS: RichHtmlColors = {
  ink: T.ink,
  muted: T.muted,
  primary: PRIMARY,
  line: T.line,
  surfaceAlt: T.surfaceAlt,
};

/** Escape `<`, `>`, and bare `&` INSIDE `<pre>` / `<code>` blocks. Faculty author code samples as
 *  `<pre>…</pre>` (or `<pre><code>…</code></pre>`) but leave the code UNESCAPED, so tokens like
 *  `List<String>`, `ArrayList<>` or `a<b` look like HTML tags to the browser's innerHTML parser and
 *  are silently DROPPED — the question then renders blank or with chunks missing. Escaping the code
 *  region keeps it verbatim. Entity-aware (`&(?!entity;)`), so already-escaped code isn't
 *  double-escaped; a nested `<code>` wrapper inside a `<pre>` is unwrapped first so it doesn't
 *  become literal text. Note: a literal `<br>` typed inside a code block becomes visible text — but
 *  code blocks preserve real newlines (white-space:pre-wrap), so faculty use those, not `<br>`. */
const escapeCodeInner = (s: string): string =>
  s
    .replace(/&(?!(?:#\d+|#x[0-9a-f]+|[a-z][a-z0-9]*);)/gi, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

type BraceKind = 'block' | 'init';
interface ScanState {
  paren: number;
  /** Open string delimiter, '' when not in a string. */
  str: string;
  /** Inside a block comment (it spans lines, hence on the shared state). */
  comment: boolean;
  /** Kind of every currently-open `{`, so its `}` is treated the same way. */
  braces: BraceKind[];
  /** Last significant (non-space) char seen — classifies the next `{`. */
  prev: string;
}

/** A `{` opens a BLOCK (class/method/if/for/try/else/lambda body) when the previous significant
 *  char is `)` — `main(String[] args) {`, `for(…) {` — or a word char / `>` — `class Output {`,
 *  `try {`, `else {`, `x -> {`. Anything else (`=`, `,`, `[`, `]`, `{`, `:`) means an ARRAY /
 *  OBJECT INITIALIZER: `int[][] a = { {1,2}, {null} }`, `new int[]{1,2}`. Defaulting the unknown
 *  case to "initializer" is the safe side — an initializer is never broken up, which is exactly
 *  the old behaviour. */
const BLOCK_BEFORE = /[)>\w$]/;

/** `buf` ends with an HTML entity (`&lt;`, `&amp;`, `&#39;`) — its `;` is part of the entity, not a
 *  statement terminator. Mirrors the entity test in escapeCodeInner. */
const ENTITY_END_RE = /&(?:#\d+|#x[0-9a-f]+|[a-z][a-z0-9]*);$/i;

/** Reformat ONE physical line that was authored with several statements/blocks jammed onto it.
 *  Returns the replacement lines. A line holding a single statement comes back unchanged, so
 *  already-well-formatted code survives byte-for-byte. Indentation is emitted relative to the
 *  line's OWN leading whitespace, so re-flowing `  void f() { a(); b(); }` nested inside a class
 *  keeps sitting at the class's indent level. */
const unjamLine = (line: string, st: ScanState): string[] => {
  const base = /^[ \t]*/.exec(line)?.[0] ?? '';
  const src = line.slice(base.length);
  const out: string[] = [];
  let buf = '';
  let depth = 0;
  const flush = (): void => {
    const t = buf.trim();
    if (t !== '') out.push(base + '  '.repeat(depth) + t);
    buf = '';
  };

  for (let i = 0; i < src.length; i++) {
    // charAt (not src[i]) so the type is string, and an out-of-range look-behind/ahead is '' —
    // which compares the same as undefined in every check below.
    const ch = src.charAt(i);

    // Strings, char literals and comments are copied verbatim — a `;` or `{` inside one is text,
    // not a break point (`println("a;b")`, `char c = ';'`, `// set a; then b`).
    if (st.comment) {
      buf += ch;
      if (ch === '/' && src.charAt(i - 1) === '*') st.comment = false;
      st.prev = '/';
      continue;
    }
    if (st.str !== '') {
      buf += ch;
      if (ch === st.str && src.charAt(i - 1) !== '\\') st.str = '';
      st.prev = st.str !== '' ? 'x' : ch;
      continue;
    }
    if (ch === '/' && src.charAt(i + 1) === '*') {
      st.comment = true;
      buf += '/*';
      i++;
      continue;
    }
    if (ch === '/' && src.charAt(i + 1) === '/') {
      buf += src.slice(i); // line comment runs to EOL
      break;
    }
    if (ch === '"' || ch === '`') {
      st.str = ch;
      buf += ch;
      st.prev = 'x';
      continue;
    }
    // Only a real char literal ('x' / '\n') — so an apostrophe in prose can't open a "string".
    const charLit = ch === "'" ? /^'(?:\\.|[^'\\])'/.exec(src.slice(i)) : null;
    if (charLit) {
      buf += charLit[0];
      i += charLit[0].length - 1;
      st.prev = "'";
      continue;
    }
    if (ch === '(' || ch === '[') {
      st.paren++;
      buf += ch;
      st.prev = ch;
      continue;
    }
    if (ch === ')' || ch === ']') {
      st.paren = Math.max(0, st.paren - 1);
      buf += ch;
      st.prev = ch;
      continue;
    }
    if (ch === '{') {
      const isBlock =
        st.paren === 0 &&
        st.braces[st.braces.length - 1] !== 'init' && // a brace inside an initializer is one too
        BLOCK_BEFORE.test(st.prev);
      st.braces.push(isBlock ? 'block' : 'init');
      st.prev = ch;
      buf += ch;
      if (isBlock) {
        flush();
        depth++;
      }
      continue;
    }
    if (ch === '}') {
      const kind = st.braces.pop() ?? 'init';
      st.prev = ch;
      if (kind !== 'block') {
        buf += ch;
        continue;
      }
      flush(); // whatever preceded the `}` ends here
      depth = Math.max(0, depth - 1);
      buf = ch;
      // Keep `} else {`, `} catch (…) {`, `} while (…);`, `};`, `},`, `})` on one line; otherwise
      // close here so the next statement starts fresh.
      if (!/^\s*(?:else\b|catch\b|finally\b|while\b|[;,)\]}])/.test(src.slice(i + 1))) flush();
      continue;
    }
    buf += ch;
    if (!/\s/.test(ch)) st.prev = ch;
    // A statement terminator — but NOT a `for(;;)` header (paren>0) and NOT the `;` that closes an
    // HTML entity. Faculty often paste code ALREADY escaped, so `List&lt;String&gt; l = …` reaches
    // us with two entities; breaking on their `;` tore it into `List&lt;` / `String&gt;` / `l = …`.
    if (ch === ';' && st.paren === 0 && !ENTITY_END_RE.test(buf)) flush();
  }
  flush();
  return out;
};

/** Rescue code that was authored jammed onto one line: put each top-level statement and each
 *  block boundary (`{` / `}`) on its own line, indented by nesting depth. Runs line by line and
 *  only rewrites a line that actually holds more than one statement/block — so code the faculty
 *  already formatted (the common case) comes back EXACTLY as authored, including its own
 *  indentation. Array/object initializers (`{ {1,2,3}, {null} }`) are detected and never split,
 *  and `for(i=0;i<n;i++)` headers, strings, char literals and comments are left alone. */
export const splitStatements = (code: string): string => {
  const st: ScanState = { paren: 0, str: '', comment: false, braces: [], prev: '' };
  const out: string[] = [];
  for (const line of code.split('\n')) {
    const expanded = unjamLine(line, st);
    if (expanded.length === 0)
      out.push(line); // blank / whitespace-only — keep verbatim
    else out.push(...expanded);
  }
  return out.join('\n');
};

/** True when a code block's inner is ALREADY syntax-highlighted HTML — a Prism/highlight.js
 *  `<span class="token …">` / `<span class="hljs-…">` wrapping. That markup is real HTML around
 *  already-escaped text, so it must be kept VERBATIM: escaping it would turn every wrapper into
 *  literal `<span…>` text (the code then shows as tag soup), and splitStatements would corrupt the
 *  markup. Raw (un-highlighted) code has no such spans and still gets escaped + one-line-split. */
const isHighlighted = (s: string): boolean => /<span[^>]*\sclass=/i.test(s);

const escapeCodeBlocks = (html: string): string =>
  html
    .replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_m, inner: string) => {
      const codeInner = inner.replace(/^\s*<code\b[^>]*>([\s\S]*?)<\/code>\s*$/i, '$1');
      if (isHighlighted(codeInner)) return `<pre>${codeInner}</pre>`;
      return `<pre>${escapeCodeInner(splitStatements(codeInner))}</pre>`;
    })
    .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, (_m, inner: string) =>
      isHighlighted(inner) ? `<code>${inner}</code>` : `<code>${escapeCodeInner(inner)}</code>`,
    );

/** Escape code blocks (above), then drop scripts/styles/links from faculty HTML before we inject it
 *  as innerHTML, then trim any trailing blank markup. Faculty HTML often ends with an empty
 *  `<p></p>` / `<p>&nbsp;</p>` / `<br>`; those still generate a line box, so the auto-height WebView
 *  measures a phantom extra line and the block (e.g. an option row) renders taller than its visible
 *  text. Code blocks are escaped FIRST so a `<script>`/`<style>` shown AS a code sample survives the
 *  script/style strip. */
const sanitize = (html: string): string =>
  escapeCodeBlocks(html)
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<link[^>]*>/gi, '')
    .replace(/(?:\s|&nbsp;|<br\s*\/?>|<p[^>]*>(?:\s|&nbsp;|<br\s*\/?>)*<\/p>)+$/gi, '');

/** Hard-blocks text selection/copy inside the WebView (proctoring `disable_copy_paste`).
 *  Belt-and-braces: the wrapper is usually pointerEvents:'none' already, but that's a RN-side
 *  guard — this stops selection even if touches DO reach the page (pointerless={false}, or a
 *  platform quirk). CSS kills the long-press callout + selection; the listeners kill the
 *  context menu and any copy/cut/drag that still gets through. */
const NO_SELECT_CSS = `
  #c,#c *{-webkit-user-select:none!important;user-select:none!important;
          -webkit-touch-callout:none!important;}`;
const NO_SELECT_JS = `
    ['contextmenu','selectstart','copy','cut','dragstart','longpress'].forEach(function(t){
      document.addEventListener(t,function(e){e.preventDefault();return false;},true);
    });`;

const buildHtml = (
  value: string,
  color: string,
  fontSize: number,
  selectable: boolean,
): string => `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" media="print" onload="this.media='all'">
<link rel="stylesheet" href="${KATEX}/katex.min.css">
<script defer src="${KATEX}/katex.min.js"></script>
<script defer src="${KATEX}/contrib/auto-render.min.js"></script>
<style>
  html,body{margin:0;padding:0;background:transparent;}
  #c{color:${color};font-size:${fontSize}px;line-height:1.5;
     font-family:'Inter',-apple-system,Roboto,'Segoe UI',sans-serif;word-wrap:break-word;overflow-wrap:anywhere;}
  #c img{max-width:100%;height:auto;} #c p{margin:0 0 6px;} #c :last-child{margin-bottom:0;}
  /* Code: monospace, and a real code-block look (shaded panel, border, radius) so programming
     snippets read as code — not run together with the prose. Code blocks default to
     white-space:pre, which NEVER wraps — long lines then overflow the fixed-width WebView
     (scrollEnabled={false}) and get clipped off the right edge. pre-wrap keeps the indentation but
     lets lines wrap.
     overflow-wrap is break-word, NOT the 'anywhere' the prose uses (which #c would otherwise pass
     down — it's inherited). 'anywhere' fills the line greedily and then snaps mid-token, so
     '… + ints[1][1].intValue());' came out as '… + ints[1]' / '[1].intValue());' — an identifier
     torn in half reads as a different expression. break-word moves the whole token to the next
     line first and only splits it if it can't fit on a line of its own, so nothing is clipped. */
  #c pre,#c code{font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
     white-space:pre-wrap;overflow-wrap:break-word;word-break:normal;}
  /* Code runs SMALLER than the prose (0.78em, not 0.9) and with a compact tab-size so more chars
     fit per line — deeply-indented code (nested try/catch) then wraps far less, and doesn't spill
     a lone token onto the next line where it reads as a stray statement. */
  #c pre{margin:0 0 10px;max-width:100%;background:${CODE_BG};border:1px solid ${CODE_BORDER};
     border-radius:10px;padding:11px 12px;font-size:0.78em;line-height:1.5;tab-size:2;-moz-tab-size:2;
     color:${CODE_FG};}
  /* Inline <code> (not inside a <pre>): a subtle chip, not a full panel. */
  #c code{background:${CODE_BG};border:1px solid ${CODE_BORDER};border-radius:4px;
     padding:1px 4px;font-size:0.9em;}
  #c pre code{background:transparent;border:0;padding:0;font-size:1em;}
  /* Syntax-highlight token colours (Prism/highlight.js class names) — faculty paste
     already-highlighted code; without these the spans render but monochrome. Tuned for the
     warm cream code panel (dark, saturated enough to read). Untouched tokens inherit CODE_FG. */
  #c .token.comment,#c .token.prolog,#c .token.doctype,#c .token.cdata,#c .hljs-comment{color:#9A9486;font-style:italic;}
  #c .token.punctuation,#c .token.operator{color:#6B6478;}
  #c .token.keyword,#c .token.boolean,#c .hljs-keyword,#c .hljs-built_in{color:#8B34C4;}
  #c .token.string,#c .token.char,#c .hljs-string{color:#0A7A52;}
  #c .token.function,#c .hljs-title{color:#1F6FB2;}
  #c .token.class-name,#c .token.number,#c .hljs-number,#c .hljs-type{color:#B0560A;}
  /* Belt-and-braces for the same phantom-line problem sanitize() trims: an empty block or a
     trailing <br> still reserves a line box, inflating the measured height. */
  #c p:empty,#c div:empty,#c br:last-child{display:none;}
  .katex{font-size:1.02em;}
  /* A formula wider than the screen used to clip off the right edge (the WebView doesn't scroll).
     Display math ($$…$$) scrolls horizontally in its own box; a wide INLINE formula is shrunk to
     fit by fitMath() below — which reduces the KaTeX font-size (em-based, so the whole formula
     reflows SMALLER in width AND height, no clipping), and only falls back to horizontal scroll if
     fitting would make it too small to read. */
  .katex-display{overflow-x:auto;overflow-y:hidden;padding:2px 0;}
  /* Only the EXTREME case (a formula still too wide after shrinking to the readability floor) gets
     this scroll box. No fixed height and no overflow-y clip — height is auto, so tall fractions
     are never cut top/bottom (the earlier vertical-clip bug). */
  .katex-fit{display:block;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;}${selectable ? '' : NO_SELECT_CSS}
</style></head>
<body>
  <div id="c">${sanitize(value)}</div>
  <script>
    function post(){try{window.ReactNativeWebView.postMessage(String(document.body.scrollHeight));}catch(e){}}
    // Shrink any INLINE formula wider than the content to fit (so the whole thing shows instead of
    // clipping off the right edge). We reduce the KaTeX font-size — em-based, so the formula reflows
    // proportionally SMALLER in width AND height (no fixed-height wrapper, so nothing clips
    // vertically). Idempotent + re-measured each pass: the font-size is reset first, so a re-run
    // after the KaTeX web-fonts load (formula grows) recomputes from the true natural size instead
    // of locking in a stale one. Below a readable floor we cap the shrink and let the box scroll.
    var MIN_FIT=0.5;
    function unwrap(k){ // undo a prior .katex-fit wrap when the formula now fits naturally
      var p=k.parentNode;
      if(p&&p.className==='katex-fit'){p.parentNode.insertBefore(k,p);p.parentNode.removeChild(p);}
    }
    function fitMath(c){
      try{
        var cw=c.clientWidth; if(!cw) return;
        Array.prototype.forEach.call(c.querySelectorAll('.katex'),function(k){
          if(k.closest && k.closest('.katex-display')) return; // display math scrolls via CSS
          k.style.fontSize=''; // back to natural size before measuring (fonts may have changed it)
          var r=k.getBoundingClientRect();
          if(r.width<=cw+1||r.width===0){ unwrap(k); return; }
          var ratio=cw/r.width;
          var s=Math.max(ratio,MIN_FIT);
          var base=parseFloat((window.getComputedStyle(k).fontSize))||16;
          k.style.fontSize=(base*s)+'px';
          // Common case: after shrinking, the formula fits the width — it reflows inline on its own
          // and the line box grows to fit it, so NO wrapper is added (a box with overflow was what
          // clipped the fractions vertically). Only when it's STILL too wide at the floor do we add
          // the horizontal-scroll box.
          if(ratio<MIN_FIT){
            if(!(k.parentNode&&k.parentNode.className==='katex-fit')){
              var wrap=document.createElement('span');
              wrap.className='katex-fit';
              k.parentNode.insertBefore(wrap,k);
              wrap.appendChild(k);
            }
          } else {
            unwrap(k);
          }
        });
      }catch(e){}
    }
    function go(){
      var c=document.getElementById('c');
      try{renderMathInElement(c,{delimiters:[{left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false},
        {left:'\\\\(',right:'\\\\)',display:false},{left:'\\\\[',right:'\\\\]',display:true}],throwOnError:false});}catch(e){}
      try{Array.prototype.forEach.call(c.getElementsByTagName('img'),function(im){im.onload=fp;im.onerror=fp;});}catch(e){}
      // Re-fit after KaTeX web-fonts load (a formula reflows WIDER then) and at the height-measure
      // beats, so the fit uses the final glyph metrics, not the fallback-font width. fitMath resets
      // each formula's size before measuring, so these repeats are idempotent (no accumulation).
      function fp(){fitMath(c);post();}
      fp();
      if(document.fonts&&document.fonts.ready){try{document.fonts.ready.then(fp);}catch(e){}}
      setTimeout(fp,250);setTimeout(fp,700);
      // Re-fit on width changes (rotation portrait<->landscape) — the WebView reflows but doesn't
      // reload, so without this a formula fitted for one orientation stays wrong in the other.
      window.addEventListener('resize',fp);
      // One more fit + height post once EVERYTHING (images, web-fonts) has arrived.
      window.addEventListener('load',fp);
    }
    // Render at DOMContentLoaded, NOT window 'load': 'load' waits for every <img> and font to
    // finish downloading, so a question with a large image showed nothing (and then jumped) for
    // seconds. The deferred KaTeX scripts have already run by DOMContentLoaded; images re-measure
    // via their own onload + the 'load' fp above.
    if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',go);}else{go();}${selectable ? '' : NO_SELECT_JS}
  </script>
</body></html>`;

export interface RichTextProps {
  value: string;
  color?: string;
  fontSize?: number;
  /** When true (default) the WebView ignores touches so a parent Touchable wins. */
  pointerless?: boolean;
  /** false ⇒ text can't be selected/copied inside the WebView (proctoring disable_copy_paste). */
  selectable?: boolean;
  /** Show a shimmer placeholder until the WebView has rendered + measured its content. Use for the
   *  question (a WebView can take a beat to paint — without this the question area is just blank, so
   *  the student can't tell it's still loading). Off by default (options don't need it). */
  showLoadingPlaceholder?: boolean;
  /** Opt-in tap-to-preview for inline <img> (native RichHtml path): when set, each image becomes a
   *  hit target that calls this with its src, and the wrapper lets touches through to it
   *  (`box-none`). Omit it and rendering/touch behaviour is exactly as before. Mirrors the
   *  live-interactive RichText. Images inside a math/code (WebView) body are not previewable. */
  onImagePress?: (uri: string) => void;
}

// Hybrid renderer. Math (LaTeX) content takes the WebView+KaTeX path (MathWebView, below);
// HTML-without-math renders natively via @core RichHtml — no WebView, so it's faster,
// offline-capable, and avoids mounting a WebView per option on exam screens. Plain content
// renders fine through RichHtml too.
// memo: a question screen re-renders on EVERY unrelated state change — most of all on each
// option tap (setSelIds). Without this the whole rich body re-renders per tap, which on the
// WebView path re-sent `source` and re-ran the page (CDN + image reload) — the visible freeze
// when picking an option. Every prop here is a primitive, so the default shallow compare is
// exactly right.
export const RichText = memo(function RichText({
  value,
  color = T.ink,
  fontSize = 14.5,
  pointerless = true,
  selectable = true,
  showLoadingPlaceholder = false,
  onImagePress,
}: RichTextProps): JSX.Element {
  // Math OR code → WebView path (KaTeX / faithful code formatting). Everything else renders
  // natively via RichHtml (faster, offline-capable, no WebView per option).
  if (!hasMath(value) && !hasCode(value)) {
    // pointerEvents mirrors the WebView path so a parent Touchable still wins the tap — except
    // when the host opted into image preview: `box-none` lets the image hit targets receive taps
    // while the wrapper itself still never steals one.
    const pe = onImagePress ? 'box-none' : pointerless ? 'none' : 'auto';
    return (
      <View pointerEvents={pe}>
        <RichHtml
          html={value}
          fonts={RICH_FONTS}
          colors={RICH_COLORS}
          textStyle={{ color, fontSize }}
          compact
          onImagePress={onImagePress}
        />
      </View>
    );
  }
  return (
    <MathWebView
      value={value}
      color={color}
      fontSize={fontSize}
      pointerless={pointerless}
      selectable={selectable}
      showLoadingPlaceholder={showLoadingPlaceholder}
    />
  );
});

const MathWebView = memo(function MathWebView({
  value,
  color = T.ink,
  fontSize = 14.5,
  pointerless = true,
  selectable = true,
  showLoadingPlaceholder = false,
}: RichTextProps): JSX.Element {
  const minH = Math.round(fontSize * 1.6);
  const [height, setHeight] = useState(minH);
  // Flips true on the WebView's first height post — i.e. once the content has actually rendered.
  const [loaded, setLoaded] = useState(false);
  const html = useMemo(
    () => buildHtml(value, color, fontSize, selectable),
    [value, color, fontSize, selectable],
  );
  // `source` MUST be a stable object. An inline `source={{ html }}` is a new object on every
  // render, so react-native-webview sees a changed source and re-loads the page — refetching
  // KaTeX and every remote image. That turned an unrelated parent re-render (an option tap,
  // the 1s timer tick) into a full reload of the question. Keyed on `html`, which is memoised
  // above, so the page only ever reloads when the CONTENT actually changes.
  const source = useMemo(() => ({ html }), [html]);

  const onMessage = (e: WebViewMessageEvent): void => {
    const h = Number(e.nativeEvent.data);
    if (Number.isFinite(h) && h > 0) {
      setHeight(Math.max(minH, Math.ceil(h)));
      setLoaded(true);
    }
  };

  const showPlaceholder = showLoadingPlaceholder && !loaded;
  // While loading, reserve ~3 lines so the shimmer has room; the hidden WebView underneath still
  // measures and posts its real height, which then reveals the content at its true size.
  const wrapHeight = showPlaceholder ? minH * 3 : height;

  return (
    <View
      style={[styles.richWrap, { height: wrapHeight }]}
      pointerEvents={pointerless ? 'none' : 'auto'}
    >
      <WebView
        originWhitelist={['*']}
        source={source}
        onMessage={onMessage}
        scrollEnabled={false}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        style={[styles.web, showPlaceholder && styles.hidden]}
        // ⚠️ PLATFORM (Android-only prop; iOS ignores it): this was "software", which makes Android
        // rasterize the whole WebView on the CPU — on a math question (KaTeX glyphs) or one with a
        // large image that froze the UI for seconds. Hardware layer instead; the `opacity: 0.99` in
        // styles.web guards the known crash when a WebView unmounts mid screen-transition.
        androidLayerType="hardware"
        opaque={false}
      />
      {showPlaceholder ? (
        <View style={styles.placeholder} pointerEvents="none">
          <Skeleton width="92%" height={fontSize} radius={5} />
          <Skeleton width="100%" height={fontSize} radius={5} />
          <Skeleton width="60%" height={fontSize} radius={5} />
        </View>
      ) : null}
    </View>
  );
});

// Module constant → the source identity never changes (CLAUDE.md rich-content rule 2).
const PREWARM_SOURCE = { html: '<!DOCTYPE html><html><body></body></html>' };

/** Invisible 1×1 WebView to mount on an intro / instructions screen. The FIRST WebView created in
 *  the app pays the engine's cold-start on the UI thread (Android loads the Chromium provider; iOS
 *  spawns the WebContent process) — without this, that cost landed on the first MATH question
 *  mid-exam and froze the app for ~1–2 s. Paying it while the student reads the instructions makes
 *  every later math WebView start warm. Non-interactive; safe to unmount (the engine stays loaded). */
export const WebViewPrewarm = (): JSX.Element => (
  <View style={styles.prewarm} pointerEvents="none">
    <WebView source={PREWARM_SOURCE} originWhitelist={['*']} />
  </View>
);

/** Full-screen image viewer — an absolute-fill overlay (NOT a native <Modal>, per the app
 *  rule). Shows the image contain-fit on a dim backdrop. Closes ONLY via the ✕ button —
 *  the overlay itself absorbs taps so tapping the image/backdrop does nothing. */
export const ImageViewer = ({
  uri,
  onClose,
}: {
  uri: string;
  onClose: () => void;
}): JSX.Element => {
  const insets = useSafeAreaInsets();
  const { width, height } = Dimensions.get('window');
  return (
    <View style={styles.viewerOverlay}>
      <Image source={{ uri }} style={{ width, height: height * 0.8 }} resizeMode="contain" />
      <Touchable
        accessibilityLabel="Close image"
        onPress={onClose}
        style={[styles.viewerClose, { top: insets.top + 12 }]}
      >
        <Icon.x size={20} color="#fff" />
      </Touchable>
    </View>
  );
};

const styles = StyleSheet.create({
  richWrap: { width: '100%', overflow: 'hidden' },
  // opacity 0.99 → the established react-native-webview workaround for the Android native crash
  // when a hardware-layered WebView unmounts during a screen transition (see androidLayerType).
  web: { flex: 1, backgroundColor: 'transparent', opacity: 0.99 },
  // Kept mounted (so it can measure) but invisible while the shimmer is up.
  hidden: { opacity: 0 },
  // WebViewPrewarm — off-flow, invisible, 1×1 (a 0×0 view can be skipped by layout).
  prewarm: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 1,
    height: 1,
    opacity: 0,
    overflow: 'hidden',
  },
  placeholder: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-start', gap: 7 },
  viewerOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
    backgroundColor: 'rgba(8,6,10,0.94)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerClose: {
    position: 'absolute',
    right: 16,
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
