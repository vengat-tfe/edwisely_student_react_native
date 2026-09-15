// BUG_008 — LaTeX in problem descriptions (e.g. `$10^2$`) was shown as raw text. This renders
// it with KaTeX in a tiny auto-height WebView, the SAME technique the challenges module uses
// (`challenges/MathText.tsx`) — copied here because module-to-module imports are ESLint-banned.
//
// Rule of thumb (CONVENTIONS "Rich question content"): ONLY content that actually contains LaTeX
// reaches a WebView — callers gate on `hasMath()` and render plain <Text> otherwise, so a normal
// description costs no WebView. The `source` object is memoised so an unrelated re-render of the
// screen can't make the WebView reload the page.
//
// ⚠️ PLATFORM: identical on iOS + Android (react-native-webview). KaTeX loads from a CDN, so math
// needs network — the problem screen already loads remote content, so that assumption holds.
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { T } from './theme';
import { toMathNotation } from './utils';

/** True when the string contains LaTeX delimiters ($…$, $$…$$, \(…\), \[…\]). Callers use this
 *  to decide between the WebView renderer below and a plain <Text>. */
export const hasMath = (s?: string | null): boolean =>
  !!s && /\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\]/u.test(s);

/** Strip LaTeX delimiters for plain-text contexts (titles, search). */
export const stripMath = (s?: string | null): string =>
  (s || '')
    .replace(/\$\$([\s\S]*?)\$\$/gu, '$1')
    .replace(/\$([^$]*)\$/gu, '$1')
    .replace(/\\[([]/gu, '')
    .replace(/\\[)\]]/gu, '')
    .trim();

const KATEX = 'https://cdn.jsdelivr.net/npm/katex@0.16.9/dist';

const buildHtml = (
  value: string,
  color: string,
  fontSize: number,
): string => `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<link rel="stylesheet" href="${KATEX}/katex.min.css">
<script defer src="${KATEX}/katex.min.js"></script>
<script defer src="${KATEX}/contrib/auto-render.min.js"></script>
<style>
  html,body{margin:0;padding:0;background:transparent;}
  #c{color:${color};font-size:${fontSize}px;line-height:1.6;
     font-family:-apple-system,Roboto,'Segoe UI',sans-serif;word-wrap:break-word;overflow-wrap:anywhere;white-space:pre-wrap;}
  .katex{font-size:1.02em;}
  .katex-display{overflow-x:auto;overflow-y:hidden;padding:2px 0;}
</style></head>
<body>
  <div id="c"></div>
  <script>
    var TXT=${JSON.stringify(value)};
    function post(){try{window.ReactNativeWebView.postMessage(String(document.body.scrollHeight));}catch(e){}}
    function go(){
      var c=document.getElementById('c'); c.textContent=TXT;
      try{renderMathInElement(c,{delimiters:[
        {left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false},
        {left:'\\\\(',right:'\\\\)',display:false},{left:'\\\\[',right:'\\\\]',display:true}],
        throwOnError:false});}catch(e){}
      post();
      if(document.fonts&&document.fonts.ready){try{document.fonts.ready.then(post);}catch(e){}}
      setTimeout(post,250);setTimeout(post,700);
      window.addEventListener('resize',post);
    }
    window.addEventListener('load',go);
  </script>
</body></html>`;

export interface MathTextProps {
  value: string;
  color?: string;
  fontSize?: number;
}

/** Auto-height KaTeX WebView. Only mount this when `hasMath(value)` — otherwise use <Text>. */
export const MathText = ({ value, color = T.ink, fontSize = 14.5 }: MathTextProps): JSX.Element => {
  const minH = Math.round(fontSize * 1.7);
  const [height, setHeight] = useState(minH);
  const html = useMemo(() => buildHtml(value, color, fontSize), [value, color, fontSize]);
  // GC rich-content rule #2 — a NEW source object each render makes the WebView reload the
  // page (refetching KaTeX). Memoise it so only a real `html` change reloads.
  const source = useMemo(() => ({ html }), [html]);

  const onMessage = (e: WebViewMessageEvent): void => {
    const h = Number(e.nativeEvent.data);
    if (Number.isFinite(h) && h > 0) setHeight(Math.max(minH, Math.ceil(h)));
  };

  return (
    <View style={[styles.wrap, { height }]}>
      <WebView
        originWhitelist={['*']}
        source={source}
        onMessage={onMessage}
        scrollEnabled={false}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        style={styles.web}
        androidLayerType="software"
        opaque={false}
      />
    </View>
  );
};

/**
 * Renders `value` with KaTeX when it contains LaTeX, else as a plain <Text> with `style` —
 * so a description/constraint only pays for a WebView when it actually has math. `color`/
 * `fontSize` should mirror `style` so the math branch matches the surrounding text.
 */
export const MathOrText = ({
  value,
  style,
  color,
  fontSize,
}: {
  value: string;
  style?: StyleProp<TextStyle>;
  color?: string;
  fontSize?: number;
}): JSX.Element =>
  hasMath(value) ? (
    <MathText value={value} color={color} fontSize={fontSize} />
  ) : (
    // BUG_009 — render plain-text super/subscripts (10^9 → 10⁹, a_i → aᵢ) even without $…$.
    <Text style={style}>{toMathNotation(value)}</Text>
  );

const styles = StyleSheet.create({
  wrap: { width: '100%', overflow: 'hidden' },
  web: { flex: 1, backgroundColor: 'transparent' },
});
