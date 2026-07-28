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
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { RichTextPreview } from './RichTextPreview';

// Does the response actually contain math? The web wraps equations as
// `<span class="pr-eq pr-eq-katex" data-latex="…">$…$</span>`; plain `$…$` also counts.
// When false we skip the KaTeX <link>/<script> entirely — no CDN round-trip, instant load.
const hasMath = (html: string): boolean =>
  /data-latex|pr-eq|katex/i.test(html) || /\$[^$\n]+\$/.test(html);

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
  const mathScript = math
    ? `window.addEventListener('load',function(){if(window.renderMathInElement){try{renderMathInElement(document.body,{delimiters:[{left:'$',right:'$',display:false}]});}catch(e){}}post();});`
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
</style></head>
<body>${html}
<script>
  function post(){try{window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(String(document.body.scrollHeight));}catch(e){}}
  post();
  requestAnimationFrame(function(){requestAnimationFrame(post);});
  ${mathScript}
</script></body></html>`;
};

export const RichTextView = ({ html }: { html: string }): JSX.Element => {
  // Responses WITHOUT math render fully natively — no WebView at all. Our TenTap editor
  // can't produce equations (its own docs confirm no equation node), so an app-authored
  // response never needs KaTeX; only a web-authored one might. Going native here removes
  // the read-only WebView entirely for the common case, which fixes the iOS jump/expand:
  // the WebView reported a document.body.scrollHeight larger than the content, so the
  // container resized bigger the moment it swapped in over the (correctly-sized) native
  // preview (#018-followup). Native has one exact height, so nothing jumps.
  if (!hasMath(html)) {
    return <RichTextPreview html={html} padded={false} />;
  }
  return <RichTextViewWeb html={html} />;
};

/** WebView path — kept ONLY for responses that contain `$…$` math (KaTeX). */
const RichTextViewWeb = ({ html }: { html: string }): JSX.Element => {
  const [height, setHeight] = useState(0);
  // Painted immediately, in the same pass as the rest of the screen, so the written
  // response never lags the other submission details (#017). The WebView mounts alongside
  // it — positioned absolutely so it contributes no layout — and takes over once it has
  // rendered. RichTextPreview mirrors the WebView document's metrics AND its formatting,
  // so the swap is not a visible restyle.
  const [webviewShown, setWebviewShown] = useState(false);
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
    setWebviewShown(true);
    Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }).start();
  };

  useEffect(() => {
    // Reset if the rendered response changes (defensive — the same instance is normally
    // mounted per screen with a stable `html`).
    shownRef.current = false;
    setWebviewShown(false);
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
    <View>
      {/* Native first paint — instant, no WebView involved, and FORMATTED so the WebView
          swapping in doesn't visibly restyle the text. Unmounted once the real render is
          visible, so content isn't shown twice. */}
      {webviewShown ? null : <RichTextPreview html={html} padded={false} />}
      <Animated.View
        style={[
          // Out of flow until it has painted: the native text above owns the layout, so the
          // card is never 1px tall waiting on the WebView to report its height.
          webviewShown ? { height: height || 1 } : StyleSheet.absoluteFill,
          { opacity },
        ]}
        pointerEvents={webviewShown ? 'auto' : 'none'}
      >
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
    </View>
  );
};
