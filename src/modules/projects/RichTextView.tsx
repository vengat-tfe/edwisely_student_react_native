// Read-only renderer for a saved Written Response. The response is stored as HTML
// (matching the web's `abstract` payload), so we render it in a WebView with KaTeX for
// the `$…$` equation spans. Auto-sizes its height to the content. Plain-text (unformatted)
// responses render fine too — they're just text in the <body>.
//
// ⚠️ WebView-based: verify rendering on device (and note equations need network for the
//    KaTeX CDN; they fall back to the raw `$…$` text offline).
import { useState } from 'react';
import { WebView } from 'react-native-webview';

const buildDoc = (html: string): string => `<!doctype html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css">
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/contrib/auto-render.min.js"></script>
<style>
  html,body{margin:0;padding:0;background:transparent}
  body{font-family:-apple-system,"Segoe UI",Roboto,sans-serif;font-size:14px;line-height:1.55;color:#161614;word-wrap:break-word}
  h1,h2,h3{margin:6px 0;font-weight:700}
  ul,ol{margin:6px 0;padding-left:20px}
  pre{background:#161614;color:#fff;padding:10px 12px;border-radius:8px;overflow:auto;font-size:13px}
  code{font-family:"SF Mono",Menlo,monospace}
  blockquote{border-left:3px solid #E7E3DB;margin:6px 0;padding:2px 0 2px 12px;color:#6A6A65}
</style></head>
<body>${html}
<script>
  function done(){ if(window.renderMathInElement){ try{ renderMathInElement(document.body,{delimiters:[{left:'$',right:'$',display:false}]}); }catch(e){} }
    window.ReactNativeWebView && window.ReactNativeWebView.postMessage(String(document.body.scrollHeight)); }
  window.addEventListener('load', function(){ setTimeout(done, 250); });
</script></body></html>`;

export const RichTextView = ({ html }: { html: string }): JSX.Element => {
  const [height, setHeight] = useState(24);
  return (
    <WebView
      originWhitelist={['*']}
      source={{ html: buildDoc(html) }}
      style={{ height, backgroundColor: 'transparent' }}
      scrollEnabled={false}
      showsVerticalScrollIndicator={false}
      onMessage={(e) => {
        const n = Number(e.nativeEvent.data);
        if (n > 0) setHeight(n);
      }}
    />
  );
};
