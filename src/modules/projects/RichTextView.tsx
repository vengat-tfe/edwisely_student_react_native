// Read-only renderer for a saved Written Response. The response is stored as HTML
// (matching the web's `abstract` payload), so we render it in a WebView with KaTeX for
// the `$…$` equation spans. Auto-sizes its height to the content. Plain-text (unformatted)
// responses render fine too — they're just text in the <body>.
//
// Loads fast AND smooth (no blink):
//   • Fast — a WebView can't paint at frame 1, and this doc used to gate its reveal on
//     `window 'load'` (which blocks on the KaTeX CDN downloads) + a 250ms timer, so even an
//     equation-free response waited on the network. Now KaTeX loads ONLY when the content
//     actually contains math (the common case has zero network dependency), and the height
//     is posted the instant the body is parsed (inline script + rAF) instead of after
//     `load`.
//   • Smooth — the WebView is kept invisible (opacity 0) at its measured height until it has
//     actually painted, then FADED in. It never swaps a placeholder for real content and
//     `source` is memoized so state changes don't reload it — the two things that caused the
//     earlier iOS blink. `opaque={false}` also stops WKWebView's white first-paint showing.
//
// ⚠️ WebView-based: verify rendering on device (and note equations need network for the
//    KaTeX CDN; they fall back to the raw `$…$` text offline).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Platform } from 'react-native';
import { WebView } from 'react-native-webview';

import { RichHtml, type RichHtmlColors, type RichHtmlFonts } from '@core/components';

import { FONTS, PRIMARY, T } from './theme';

// Does the response actually contain math? The web wraps equations as
// `<span class="pr-eq pr-eq-katex" data-latex="…">$…$</span>`; plain `$…$` also counts.
// When false we skip the KaTeX <link>/<script> entirely — no CDN round-trip, instant load.
// A backslash-prefixed LaTeX macro (\left, \dfrac, \tan, …) is an UNAMBIGUOUS math signal — more
// reliable than the `$…$` heuristic and (unlike it) it survives a formula spanning multiple LINES.
const LATEX_MACRO_RE =
  /\\(left|right|frac|dfrac|tfrac|cdot|times|div|sqrt|sum|prod|int|lim|infty|pi|theta|alpha|beta|gamma|delta|lambda|sigma|omega|phi|rho|tau|mu|nu|sin|cos|tan|cot|sec|csc|log|ln|exp|leq|geq|neq|approx|equiv|pm|mp|vec|hat|overline|underline|begin|end|binom|partial|nabla|forall|exists|subset|supset|cup|cap|rightarrow|leftarrow|Rightarrow|angle|circ|prime|ldots|cdots|mathbb|mathrm|mathbf|boldsymbol|text)\b/;
const hasMath = (html: string): boolean =>
  /data-latex|pr-eq|katex/i.test(html) || /\$[^$\n]+\$/.test(html) || LATEX_MACRO_RE.test(html);

const buildDoc = (html: string): string => {
  const math = hasMath(html);
  const katexHead = math
    ? `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css">
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/contrib/auto-render.min.js"></script>`
    : '';
  // When math is present, re-render it once its (deferred) scripts finish, then re-post the
  // height — the text is already visible by then (via the immediate post below), so math
  // upgrades in place instead of blocking the whole reveal.
  // Shrink any INLINE formula wider than the viewport to fit (else it clips off the right edge —
  // the WebView doesn't scroll). Reducing the KaTeX font-size reflows it smaller in width AND
  // height (no vertical clip); below a readable floor it caps and the box scrolls. Re-fit after the
  // KaTeX fonts load (a formula reflows wider) and on rotation.
  const mathScript = math
    ? `var MIN_FIT=0.5;
function unwrap(k){var p=k.parentNode;if(p&&p.className==='katex-fit'){p.parentNode.insertBefore(k,p);p.parentNode.removeChild(p);}}
function fitMath(){try{var cw=document.body.clientWidth;if(!cw)return;Array.prototype.forEach.call(document.querySelectorAll('.katex'),function(k){if(k.closest&&k.closest('.katex-display'))return;k.style.fontSize='';var r=k.getBoundingClientRect();if(r.width<=cw+1||r.width===0){unwrap(k);return;}var ratio=cw/r.width;var s=Math.max(ratio,MIN_FIT);var base=parseFloat((window.getComputedStyle(k).fontSize))||16;k.style.fontSize=(base*s)+'px';if(ratio<MIN_FIT){if(!(k.parentNode&&k.parentNode.className==='katex-fit')){var w=document.createElement('span');w.className='katex-fit';k.parentNode.insertBefore(w,k);w.appendChild(k);}}else{unwrap(k);}});}catch(e){}}
window.addEventListener('load',function(){if(window.renderMathInElement){try{renderMathInElement(document.body,{delimiters:[{left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false},{left:'\\\\(',right:'\\\\)',display:false},{left:'\\\\[',right:'\\\\]',display:true}]});}catch(e){}}function fp(){fitMath();post();}fp();if(document.fonts&&document.fonts.ready){try{document.fonts.ready.then(fp);}catch(e){}}setTimeout(fp,250);setTimeout(fp,700);window.addEventListener('resize',fp);});`
    : '';
  return `<!doctype html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
${katexHead}
<style>
  /* Mirror the editor's spacing model (RichTextEditor's EDITOR_CSS): NO per-element
     margins + a uniform 8px gap BETWEEN blocks. This makes the content hug its box —
     the first block has no top margin and the last no bottom margin — so there's no
     stray whitespace above/below the text (the previous default 1em <p> margins were
     what padded the top & bottom of the submission tile). The card's own padding then
     defines the breathing room. */
  html,body{margin:0;padding:0;background:transparent}
  body{font-family:-apple-system,"Segoe UI",Roboto,sans-serif;font-size:14px;line-height:1.55;color:#161614;word-wrap:break-word}
  body > * + *{margin-top:8px}
  p{margin:0}
  h1,h2,h3{margin:0;font-weight:700;line-height:1.3}
  h3{font-size:17px}
  ul,ol{margin:0;padding-left:22px}
  li{margin:2px 0}
  blockquote{margin:0;padding-left:12px;border-left:3px solid #E7E3DB;color:#6A6A65}
  pre{margin:0;background:#161614;color:#fff;padding:10px 12px;border-radius:8px;overflow:auto;font-size:13px}
  code{font-family:"SF Mono",Menlo,monospace}
  /* A formula wider than the screen used to clip off the right edge (the WebView doesn't scroll).
     Display math ($$…$$) scrolls horizontally; a wide INLINE formula is shrunk to fit by fitMath()
     — reducing the KaTeX font-size reflows it smaller in width AND height (no vertical clip) — and
     only falls back to horizontal scroll below a readable floor. */
  .katex-display{overflow-x:auto;overflow-y:hidden;padding:2px 0}
  .katex-fit{display:block;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}
</style></head>
<body>${html}
<script>
  function post(){try{window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(String(document.body.scrollHeight));}catch(e){}}
  post();
  requestAnimationFrame(function(){requestAnimationFrame(post);});
  ${mathScript}
</script></body></html>`;
};

// Projects (plum) tokens + base text style for the native @core RichHtml renderer.
const PROJ_FONTS: RichHtmlFonts = {
  sans: FONTS.sans,
  bold: FONTS.sansBold,
  italic: FONTS.serifItalic,
  mono: FONTS.mono,
  monoBold: FONTS.monoBold,
};
const PROJ_COLORS: RichHtmlColors = {
  ink: T.ink,
  muted: T.muted,
  primary: PRIMARY,
  line: T.line,
  surfaceAlt: T.surfaceAlt,
};
const RICH_TEXT_STYLE = {
  color: T.ink,
  fontSize: 14,
  lineHeight: 22,
  fontFamily: FONTS.sans,
} as const;

// A saved Written Response is HTML. Math responses keep the WebView + KaTeX path
// (RichHtml can't typeset LaTeX); everything else renders natively via @core RichHtml —
// instant, offline, no WebView. Newly-authored (Froala) responses never contain KaTeX
// markup, so they always take the fast native path.
export const RichTextView = ({ html }: { html: string }): JSX.Element =>
  hasMath(html) ? (
    <MathWebView html={html} />
  ) : (
    <RichHtml html={html} fonts={PROJ_FONTS} colors={PROJ_COLORS} textStyle={RICH_TEXT_STYLE} />
  );

const MathWebView = ({ html }: { html: string }): JSX.Element => {
  const [height, setHeight] = useState(0);
  const doc = useMemo(() => buildDoc(html), [html]);
  // Memoize the source object so per-render state changes (height) don't hand the WebView a
  // new `source` identity — on iOS a fresh source object triggers a reload (a blink); a
  // stable reference lets it load exactly once.
  const source = useMemo(() => ({ html: doc }), [doc]);
  // Fade the WebView in once it has painted, so content appears smoothly instead of
  // popping/blinking. Held at 0 until then.
  const opacity = useRef(new Animated.Value(0)).current;
  const shownRef = useRef(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const reveal = (): void => {
    if (shownRef.current) return;
    shownRef.current = true;
    Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }).start();
  };

  useEffect(() => {
    // Reset if the rendered response changes (defensive — the same instance is normally
    // mounted per screen with a stable `html`).
    shownRef.current = false;
    opacity.setValue(0);
    setHeight(0);
    // Safety: reveal even if the height message never arrives, so content can't get stuck
    // invisible.
    timersRef.current.push(setTimeout(reveal, 1800));
    const timers = timersRef.current;
    return () => {
      timers.forEach(clearTimeout);
      timersRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html]);

  const onMessage = (n: number): void => {
    if (n <= 0) return;
    setHeight(n);
    if (shownRef.current) return;
    // Settle so the WebView paints at its full (now-known) height before we fade it in —
    // otherwise the fade would start over a not-yet-rasterized frame. iOS needs a touch
    // longer to composite than Android.
    const delay = Platform.OS === 'ios' ? 110 : 32;
    timersRef.current.push(setTimeout(reveal, delay));
  };

  return (
    <Animated.View style={{ height: height || 1, opacity }}>
      <WebView
        originWhitelist={['*']}
        source={source}
        style={{ height: height || 1, backgroundColor: 'transparent' }}
        // Transparent background so WKWebView's opaque white first paint never flashes.
        opaque={false}
        scrollEnabled={false}
        showsVerticalScrollIndicator={false}
        onMessage={(e) => onMessage(Number(e.nativeEvent.data))}
      />
    </Animated.View>
  );
};
