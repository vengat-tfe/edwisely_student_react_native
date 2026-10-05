/**
 * MathText / RichText — render slide prose / formula blocks that may contain
 * LaTeX, the same way the Faculty app's PPT Engine does. Math-bearing
 * strings are typeset with KaTeX inside a WebView (react-native-webview, already
 * a dependency — no native rebuild); plain prose stays on a normal <Text> so the
 * common case never spawns a WebView.
 *
 * Routing (RichText):
 *   • real delimiters \(…\) / \[…\] / $…$ / $$…$$  → KaTeX WebView (typesets the
 *     delimited spans, leaves surrounding prose as text)
 *   • undelimited stray LaTeX (a lone \frac, x^2, \Omega) → latexToReadable text
 *   • no LaTeX → plain <Text>
 *
 * If KaTeX can't parse a block, the WebView posts back KATEX_FAIL and we collapse
 * to readable text rather than leaving raw source on screen.
 */
import React, { useMemo, useState } from 'react';
import { Platform, StyleProp, StyleSheet, Text, TextStyle } from 'react-native';
import { WebView } from 'react-native-webview';

import { T } from '../theme';
import { hasMath, latexToReadable, shouldTypeset, stripAnsi, toDollarDelimiters } from './latex';

const ANDROID = Platform.OS === 'android';

const flatten = (style?: StyleProp<TextStyle>): TextStyle =>
  (StyleSheet.flatten(style) as TextStyle) || {};

const KATEX = '0.16.9';
const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Produce a KaTeX-auto-render-ready string (delimiters → $ / $$). */
const prepareTex = (content: string, block: boolean): string => {
  if (shouldTypeset(content)) return toDollarDelimiters(content);
  if (!block) return content;
  const t = content.trim();
  // eslint-disable-next-line no-useless-escape
  const body = /^\$\$[\s\S]+\$\$$/.test(t)
    ? t.slice(2, -2)
    : /^\$[\s\S]+\$$/.test(t)
      ? t.slice(1, -1)
      : content;
  return `$$${body}$$`;
};

interface MathTextProps {
  content: string;
  block?: boolean;
  color?: string;
  fontSize?: number;
  align?: 'left' | 'center';
  background?: string;
  fallbackStyle?: StyleProp<TextStyle>;
}

const MathTextBase: React.FC<MathTextProps> = ({
  content,
  block = false,
  color = T.ink,
  fontSize = 13.5,
  align = 'left',
  background,
  fallbackStyle,
}) => {
  const seed = block ? 48 : Math.round(fontSize * 1.7);
  const [height, setHeight] = useState(seed);
  const [failed, setFailed] = useState(false);
  const [shownContent, setShownContent] = useState(content);
  if (shownContent !== content) {
    setShownContent(content);
    setHeight(seed);
    setFailed(false);
  }

  const bg = background ?? (ANDROID ? T.surface : 'transparent');

  const html = useMemo(() => {
    const prepared = prepareTex(stripAnsi(content), block);
    const body = escapeHtml(prepared);
    return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@${KATEX}/dist/katex.min.css">
<script defer src="https://cdn.jsdelivr.net/npm/katex@${KATEX}/dist/katex.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/katex@${KATEX}/dist/contrib/auto-render.min.js"></script>
<style>
  html,body{margin:0;padding:0;background:${bg};overflow:hidden;}
  ::-webkit-scrollbar{display:none;width:0;height:0;}
  #c{font-family:-apple-system,Roboto,"Segoe UI",sans-serif;font-size:${fontSize}px;line-height:1.55;
     color:${color};text-align:${align};overflow-wrap:break-word;word-break:break-word;}
  .katex{font-size:1.05em;}
  .katex-display{margin:0.35em 0 0.55em;overflow-x:auto;overflow-y:hidden;padding-bottom:3px;
     -webkit-overflow-scrolling:touch;touch-action:pan-x;overscroll-behavior-x:contain;}
  /* Show a thin scrollbar ONLY for an overflowing formula, so it's clear it can
     be scrolled sideways (the global rule above hides every other scrollbar). */
  .katex-display::-webkit-scrollbar{display:block;height:5px;}
  .katex-display::-webkit-scrollbar-thumb{background:rgba(128,128,128,0.55);border-radius:3px;}
  .katex-display::-webkit-scrollbar-track{background:transparent;}
  .katex .ParseError, .katex-error{color:inherit !important;}
</style></head>
<body><div id="c">${body}</div>
<script>
  function send(msg){ if(window.ReactNativeWebView) window.ReactNativeWebView.postMessage(msg); }
  var lastH = -1;
  function reportHeight(){
    var el = document.getElementById('c');
    var h = Math.ceil(el.getBoundingClientRect().height);
    if (h === lastH || h <= 0) return;
    lastH = h;
    send('H:' + h);
  }
  function run(){
    var loaded = typeof renderMathInElement === 'function';
    if(!loaded){ send('KATEX_FAIL'); return; }
    try{
      renderMathInElement(document.getElementById('c'),{
        delimiters:[
          {left:'$$',right:'$$',display:true},
          {left:'$',right:'$',display:false}
        ],
        throwOnError:false,
        errorColor:'${color}',
        strict:'ignore',
        trust:false
      });
    }catch(e){}
    var total=document.querySelectorAll('.katex').length;
    var errors=document.querySelectorAll('.katex-error').length;
    if(total===0 || errors>=total){ send('KATEX_FAIL'); return; }
    reportHeight();
    setTimeout(reportHeight,200);
    setTimeout(reportHeight,600);
  }
  if(document.readyState==='complete') run();
  else window.addEventListener('load',run);
</script></body></html>`;
  }, [content, block, color, fontSize, align, bg]);

  const source = useMemo(() => ({ html }), [html]);

  if (failed) {
    return <Text style={fallbackStyle}>{latexToReadable(content)}</Text>;
  }

  return (
    <WebView
      key={content}
      originWhitelist={['*']}
      source={source}
      // A BLOCK formula can overflow sideways (the KaTeX display scrolls
      // horizontally). Keeping the WebView's own scroll OFF made that inner scroll
      // miss touches intermittently, so enable it for block formulas — and
      // nestedScrollEnabled so the horizontal drag isn't stolen by the slide's
      // vertical ScrollView on Android. Inline math stays non-scrollable.
      scrollEnabled={block}
      nestedScrollEnabled={block}
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      cacheEnabled
      mediaPlaybackRequiresUserAction
      onMessage={(e) => {
        const data = e.nativeEvent.data;
        if (data === 'KATEX_FAIL') {
          setFailed(true);
          return;
        }
        if (typeof data === 'string' && data.startsWith('H:')) {
          const h = Math.ceil(Number(data.slice(2)));
          if (Number.isFinite(h) && h > 0) {
            setHeight((prev) => (h > prev + 1 ? h : prev));
          }
        }
      }}
      style={[styles.web, { height, backgroundColor: bg }]}
    />
  );
};

export const MathText = React.memo(MathTextBase);

interface RichTextProps {
  content: string | null | undefined;
  style?: StyleProp<TextStyle>;
  align?: 'left' | 'center';
  /** Container background (so the opaque Android WebView matches a tinted card). */
  background?: string;
}

/** Plain <Text> when there's no LaTeX; KaTeX WebView when there is. */
export const RichText: React.FC<RichTextProps> = ({ content, style, align, background }) => {
  const text = stripAnsi(content ?? '');
  if (!text.trim()) return <Text style={style}>{text}</Text>;

  const st = flatten(style);

  // Real delimiters (\(…\) / \[…\] / $…$ / $$…$$) → KaTeX WebView.
  if (shouldTypeset(text)) {
    return (
      <MathText
        content={text}
        color={(st.color as string) ?? T.ink}
        fontSize={(st.fontSize as number) ?? 13.5}
        align={align ?? (st.textAlign === 'center' ? 'center' : 'left')}
        background={background}
        fallbackStyle={style}
      />
    );
  }

  // Undelimited stray LaTeX → readable inline text (no WebView for one token).
  if (hasMath(text)) {
    return <Text style={style}>{latexToReadable(text)}</Text>;
  }

  // Plain prose — no LaTeX at all.
  return <Text style={style}>{text}</Text>;
};

const styles = StyleSheet.create({
  web: { width: '100%', backgroundColor: 'transparent' },
});

export default MathText;
