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
import { useMemo, useState } from 'react';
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

/** True when the string carries HTML tags or LaTeX — needs a rich renderer. */
export const isRichContent = (s: string | null | undefined): boolean =>
  !!s && (/<[a-z!/][\s\S]*?>/i.test(s) || /\$[^$]+\$/.test(s) || /\\\(|\\\[/.test(s));

/** True when the string carries LaTeX math — must use the WebView+KaTeX path (RichHtml,
 *  the native renderer, can't typeset math). HTML-without-math renders natively instead.
 *  Errs toward the WebView (a false positive only keeps the safe math path). */
const hasMath = (s: string): boolean =>
  /data-latex|pr-eq|katex/i.test(s) || /\$[^$\n]+\$/.test(s) || /\\\(|\\\[/.test(s);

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

/** Put each top-level statement on its own line: insert a break after a `;` that TERMINATES a
 *  statement — but only one that is NOT inside `(…)`/`[…]` (so `for(i=0;i<n;i++)` headers and calls
 *  are untouched) and NOT inside a `"…"` string. Never breaks on braces (that would explode array
 *  initializers like `{ {1},{2} }`) and never touches a `;` a newline already follows — so
 *  well-formatted code is left exactly as authored; this only rescues code jammed onto one line. */
const splitStatements = (code: string): string => {
  let out = '';
  let paren = 0;
  let inStr = false;
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    if (inStr) {
      out += ch;
      if (ch === '"' && code[i - 1] !== '\\') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      out += ch;
      continue;
    }
    if (ch === '(' || ch === '[') paren++;
    else if (ch === ')' || ch === ']') paren = Math.max(0, paren - 1);
    out += ch;
    if (ch === ';' && paren === 0) {
      const rest = code.slice(i + 1);
      if (rest.trim() !== '' && rest[0] !== '\n' && rest[0] !== '\r') {
        out += '\n';
        while (code[i + 1] === ' ' || code[i + 1] === '\t') i++; // drop the now-leading inline space
      }
    }
  }
  return out;
};

const escapeCodeBlocks = (html: string): string =>
  html
    .replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_m, inner: string) => {
      const codeInner = inner.replace(/^\s*<code\b[^>]*>([\s\S]*?)<\/code>\s*$/i, '$1');
      return `<pre>${escapeCodeInner(splitStatements(codeInner))}</pre>`;
    })
    .replace(
      /<code\b[^>]*>([\s\S]*?)<\/code>/gi,
      (_m, inner: string) => `<code>${escapeCodeInner(inner)}</code>`,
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
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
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
     lets lines wrap; overflow-wrap/word-break catch unbroken tokens. */
  #c pre,#c code{font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
     white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;}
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
  /* Belt-and-braces for the same phantom-line problem sanitize() trims: an empty block or a
     trailing <br> still reserves a line box, inflating the measured height. */
  #c p:empty,#c div:empty,#c br:last-child{display:none;}
  .katex{font-size:1.02em;}${selectable ? '' : NO_SELECT_CSS}
</style></head>
<body>
  <div id="c">${sanitize(value)}</div>
  <script>
    function post(){try{window.ReactNativeWebView.postMessage(String(document.body.scrollHeight));}catch(e){}}
    function go(){
      var c=document.getElementById('c');
      try{renderMathInElement(c,{delimiters:[{left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false},
        {left:'\\\\(',right:'\\\\)',display:false},{left:'\\\\[',right:'\\\\]',display:true}],throwOnError:false});}catch(e){}
      try{Array.prototype.forEach.call(c.getElementsByTagName('img'),function(im){im.onload=post;im.onerror=post;});}catch(e){}
      post();setTimeout(post,250);setTimeout(post,700);
    }
    window.addEventListener('load',go);${selectable ? '' : NO_SELECT_JS}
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
}

// Hybrid renderer. Math (LaTeX) content takes the WebView+KaTeX path (MathWebView, below);
// HTML-without-math renders natively via @core RichHtml — no WebView, so it's faster,
// offline-capable, and avoids mounting a WebView per option on exam screens. Plain content
// renders fine through RichHtml too.
export const RichText = ({
  value,
  color = T.ink,
  fontSize = 14.5,
  pointerless = true,
  selectable = true,
  showLoadingPlaceholder = false,
}: RichTextProps): JSX.Element => {
  if (!hasMath(value)) {
    // pointerEvents mirrors the WebView path so a parent Touchable still wins the tap.
    return (
      <View pointerEvents={pointerless ? 'none' : 'auto'}>
        <RichHtml
          html={value}
          fonts={RICH_FONTS}
          colors={RICH_COLORS}
          textStyle={{ color, fontSize }}
          compact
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
};

const MathWebView = ({
  value,
  color = T.ink,
  fontSize = 14.5,
  pointerless = true,
  selectable = true,
  showLoadingPlaceholder = false,
}: RichTextProps): JSX.Element => {
  const minH = Math.round(fontSize * 1.6);
  const [height, setHeight] = useState(minH);
  // Flips true on the WebView's first height post — i.e. once the content has actually rendered.
  const [loaded, setLoaded] = useState(false);
  const html = useMemo(
    () => buildHtml(value, color, fontSize, selectable),
    [value, color, fontSize, selectable],
  );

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
        source={{ html }}
        onMessage={onMessage}
        scrollEnabled={false}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        style={[styles.web, showPlaceholder && styles.hidden]}
        androidLayerType="software"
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
};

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
  web: { flex: 1, backgroundColor: 'transparent' },
  // Kept mounted (so it can measure) but invisible while the shimmer is up.
  hidden: { opacity: 0 },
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
