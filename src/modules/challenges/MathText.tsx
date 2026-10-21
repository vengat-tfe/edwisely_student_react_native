// Renders question / option content that may contain LaTeX ($…$) and/or an image
// URL. Each piece is a tiny auto-height WebView that typesets math with KaTeX.
//
// ⚠️ PLATFORM: identical on iOS + Android (react-native-webview). KaTeX is loaded
// from a CDN, so math/image rendering needs network (the question images are
// remote too, so the screen already assumes connectivity). Bundling KaTeX as a
// local asset for offline use is a possible follow-up.
//
// Perf: keep instances few — render collapsed list rows with `stripMath()` plain
// text and only mount MathText where content is actually visible (the open card).
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { FONTS, T } from './theme';

/** Strip $…$ delimiters for plain-text contexts (one-line titles, search). */
export const stripMath = (s: string): string =>
  (s || '')
    .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
    .replace(/\$([^$]*)\$/g, '$1')
    .replace(/\\[%&#]/g, (m) => m[1] ?? m)
    .trim();

const KATEX = 'https://cdn.jsdelivr.net/npm/katex@0.16.9/dist';

const buildHtml = (
  value: string,
  image: string,
  color: string,
  fontSize: number,
): string => `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${KATEX}/katex.min.css">
<script defer src="${KATEX}/katex.min.js"></script>
<script defer src="${KATEX}/contrib/auto-render.min.js"></script>
<style>
  html,body{margin:0;padding:0;background:transparent;}
  #c{color:${color};font-size:${fontSize}px;line-height:1.5;
     font-family:'Inter',-apple-system,Roboto,'Segoe UI',sans-serif;word-wrap:break-word;overflow-wrap:anywhere;}
  img.fig{max-width:100%;height:auto;display:block;margin-top:8px;border-radius:8px;}
  .katex{font-size:1.02em;}
  /* A formula wider than the screen used to clip off the right edge (the WebView doesn't scroll).
     Display math ($$…$$) scrolls; a wide INLINE formula is shrunk to fit by fitMath() — reducing
     the KaTeX font-size reflows it smaller in width AND height (no vertical clip) — falling back to
     horizontal scroll below a readable floor. */
  .katex-display{overflow-x:auto;overflow-y:hidden;padding:2px 0;}
  .katex-fit{display:block;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;}
</style></head>
<body>
  <div id="c"></div>
  <script>
    var TXT=${JSON.stringify(value)}, IMG=${JSON.stringify(image)};
    function post(){try{window.ReactNativeWebView.postMessage(String(document.body.scrollHeight));}catch(e){}}
    var MIN_FIT=0.5;
    function unwrap(k){var p=k.parentNode;if(p&&p.className==='katex-fit'){p.parentNode.insertBefore(k,p);p.parentNode.removeChild(p);}}
    function fitMath(c){
      try{
        var cw=c.clientWidth; if(!cw) return;
        Array.prototype.forEach.call(c.querySelectorAll('.katex'),function(k){
          if(k.closest && k.closest('.katex-display')) return;
          k.style.fontSize='';
          var r=k.getBoundingClientRect();
          if(r.width<=cw+1||r.width===0){ unwrap(k); return; }
          var ratio=cw/r.width;
          var s=Math.max(ratio,MIN_FIT);
          var base=parseFloat((window.getComputedStyle(k).fontSize))||16;
          k.style.fontSize=(base*s)+'px';
          if(ratio<MIN_FIT){
            if(!(k.parentNode&&k.parentNode.className==='katex-fit')){
              var wrap=document.createElement('span');wrap.className='katex-fit';
              k.parentNode.insertBefore(wrap,k);wrap.appendChild(k);
            }
          } else { unwrap(k); }
        });
      }catch(e){}
    }
    function go(){
      var c=document.getElementById('c'); c.textContent=TXT;
      try{renderMathInElement(c,{delimiters:[{left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false}],throwOnError:false});}catch(e){}
      if(IMG){var im=document.createElement('img');im.className='fig';im.src=IMG;im.onload=fp;im.onerror=fp;c.appendChild(im);}
      function fp(){fitMath(c);post();}
      fp();
      if(document.fonts&&document.fonts.ready){try{document.fonts.ready.then(fp);}catch(e){}}
      setTimeout(fp,250);setTimeout(fp,700);
      window.addEventListener('resize',fp);
    }
    window.addEventListener('load',go);
  </script>
</body></html>`;

export interface MathTextProps {
  value: string;
  image?: string;
  color?: string;
  fontSize?: number;
  /** When true (default) the WebView ignores touches so a parent Touchable wins. */
  pointerless?: boolean;
}

// `memo` + a stable `source` are the two perf rules for rich question content
// (CLAUDE.md): exam and result screens re-render on every selection / timer tick, and
// without memo each tick re-parses every question body and remounts its images.
export const MathText = memo(function MathText({
  value,
  image,
  color = T.ink,
  fontSize = 14,
  pointerless = true,
}: MathTextProps): JSX.Element {
  const minH = Math.round(fontSize * 1.7);
  const [height, setHeight] = useState(minH);
  // The `source` must be a STABLE OBJECT, not merely stable html: `source={{ html }}`
  // builds a NEW object every render, which makes react-native-webview RELOAD the page
  // — re-running KaTeX and re-fetching every remote image. Memoize the object itself.
  const source = useMemo(
    () => ({ html: buildHtml(value, image ?? '', color, fontSize) }),
    [value, image, color, fontSize],
  );

  const onMessage = (e: WebViewMessageEvent): void => {
    const h = Number(e.nativeEvent.data);
    if (Number.isFinite(h) && h > 0) setHeight(Math.max(minH, Math.ceil(h)));
  };

  return (
    <View style={[styles.wrap, { height }]} pointerEvents={pointerless ? 'none' : 'auto'}>
      <WebView
        originWhitelist={['*']}
        source={source}
        onMessage={onMessage}
        scrollEnabled={false}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        // Transparent so the card background shows through (software layer makes
        // Android honour the transparent background reliably).
        style={styles.web}
        androidLayerType="software"
        opaque={false}
      />
    </View>
  );
});

// Wrap fetched solution-page content in a fully-controlled document: normal text
// size, zoom disabled, the source page's own scripts/styles/links stripped (so its
// odd fonts/broken math renderer don't apply), and KaTeX typesetting the raw LaTeX.
const wrapSolution = (rawHtml: string): string => {
  const bodyMatch = rawHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const inner = (bodyMatch ? bodyMatch[1]! : rawHtml)
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<link[^>]*>/gi, '');
  return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${KATEX}/katex.min.css">
<script defer src="${KATEX}/katex.min.js"></script>
<script defer src="${KATEX}/contrib/auto-render.min.js"></script>
<style>
  html,body{margin:0;padding:0;background:transparent;color:#161614;
    font-family:'Inter',-apple-system,Roboto,'Segoe UI',sans-serif;font-size:14px;line-height:1.6;
    word-wrap:break-word;overflow-wrap:anywhere;}
  body,body *{font-family:'Inter',-apple-system,Roboto,'Segoe UI',sans-serif;}
  img{max-width:100%;height:auto;} table{max-width:100%;}
  .katex,.katex *{font-family:KaTeX_Main,KaTeX_Math,serif !important;}
</style></head>
<body>${inner}
<script>
  function post(){try{window.ReactNativeWebView.postMessage(String(
    Math.max(document.body.scrollHeight, document.documentElement.scrollHeight)));}catch(e){}}
  function go(){
    try{renderMathInElement(document.body,{delimiters:[
      {left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false},
      {left:'\\\\(',right:'\\\\)',display:false},{left:'\\\\[',right:'\\\\]',display:true}],
      throwOnError:false});}catch(e){}
    try{Array.prototype.forEach.call(document.images,function(im){im.onload=post;im.onerror=post;});}catch(e){}
    post();setTimeout(post,300);setTimeout(post,900);setTimeout(post,1800);
  }
  window.addEventListener('load',go);
</script></body></html>`;
};

/** Loads an external solution page (the API returns solution as an .html URL).
 *  Fetches the HTML and re-renders it locally at normal size with KaTeX, then
 *  AUTO-SIZES to its content so the whole solution shows (the screen's ScrollView
 *  scrolls it) — no clipping, no nested scroll. */
export const SolutionWebView = memo(function SolutionWebView({
  url,
}: {
  url: string;
}): JSX.Element {
  const [html, setHtml] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [docHeight, setDocHeight] = useState(160);

  useEffect(() => {
    let alive = true;
    setHtml(null);
    setFailed(false);
    setDocHeight(160);
    fetch(url)
      .then((r) => r.text())
      .then((raw) => {
        if (alive) setHtml(wrapSolution(raw));
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [url]);

  // Stable, so `SolutionDoc`'s memo actually holds across the height updates.
  const onMessage = useCallback((e: WebViewMessageEvent): void => {
    const h = Number(e.nativeEvent.data);
    if (Number.isFinite(h) && h > 0) setDocHeight(Math.max(80, Math.ceil(h)));
  }, []);

  if (failed) {
    return (
      <View style={[styles.solWrap, styles.solCenter, { height: 120 }]}>
        <Text style={styles.solMsg}>Couldn&apos;t load the solution.</Text>
      </View>
    );
  }
  if (html == null) {
    return (
      <View style={[styles.solWrap, styles.solCenter, { height: 120 }]}>
        <ActivityIndicator color={T.muted} />
      </View>
    );
  }
  return <SolutionDoc html={html} height={docHeight} onMessage={onMessage} />;
});

/** The WebView half, split out so its `source` can be memoized on `html` alone — the
 *  parent re-renders on every auto-height message, and an inline `source={{ html }}`
 *  would reload the page each time (CLAUDE.md rule 2). */
const SolutionDoc = memo(function SolutionDoc({
  html,
  height: docHeight,
  onMessage,
}: {
  html: string;
  height: number;
  onMessage: (e: WebViewMessageEvent) => void;
}): JSX.Element {
  const source = useMemo(() => ({ html }), [html]);
  return (
    <View style={[styles.solWrap, { height: docHeight }]}>
      <WebView
        originWhitelist={['*']}
        source={source}
        style={styles.web}
        scalesPageToFit={false}
        scrollEnabled={false}
        onMessage={onMessage}
        androidLayerType="software"
        opaque={false}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { width: '100%', overflow: 'hidden' },
  web: { flex: 1, backgroundColor: 'transparent' },
  solWrap: { width: '100%', overflow: 'hidden', borderRadius: 8, backgroundColor: 'transparent' },
  solCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  solMsg: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted },
});
