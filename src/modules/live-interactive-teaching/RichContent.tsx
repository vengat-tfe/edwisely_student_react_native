// Rich content for live questions/options: faculty HTML (`<b><i>…`) + LaTeX ($…$) via an
// auto-height WebView, plus a full-screen image viewer. Mirrors the assessments module's
// RichContent (the codebase keeps a per-module HTML renderer — see challenges/MathText too;
// a shared @core version would be the eventual promotion once a 3rd consumer settles).
//
// ⚠️ PLATFORM: identical on iOS + Android (react-native-webview). KaTeX + remote images need
// network — the live screen already assumes connectivity.
import { useMemo, useState } from 'react';
import { Dimensions, Image, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { Touchable } from '@core/components';

import { Icon } from './Icons';
import { T } from './theme';

const KATEX = 'https://cdn.jsdelivr.net/npm/katex@0.16.9/dist';

/** True when the string carries HTML tags or LaTeX — needs the WebView renderer. */
export const isRichContent = (s: string | null | undefined): boolean =>
  !!s && (/<[a-z!/][\s\S]*?>/i.test(s) || /\$[^$]+\$/.test(s) || /\\\(|\\\[/.test(s));

const sanitize = (html: string): string =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<link[^>]*>/gi, '');

const buildHtml = (
  value: string,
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
  #c img{max-width:100%;height:auto;} #c p{margin:0 0 6px;} #c :last-child{margin-bottom:0;}
  .katex{font-size:1.02em;}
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
    window.addEventListener('load',go);
  </script>
</body></html>`;

export interface RichTextProps {
  value: string;
  color?: string;
  fontSize?: number;
  /** When true (default) the WebView ignores touches so a parent Touchable wins. */
  pointerless?: boolean;
}

export const RichText = ({
  value,
  color = T.ink,
  fontSize = 14.5,
  pointerless = true,
}: RichTextProps): JSX.Element => {
  const minH = Math.round(fontSize * 1.6);
  const [height, setHeight] = useState(minH);
  const html = useMemo(() => buildHtml(value, color, fontSize), [value, color, fontSize]);

  const onMessage = (e: WebViewMessageEvent): void => {
    const h = Number(e.nativeEvent.data);
    if (Number.isFinite(h) && h > 0) setHeight(Math.max(minH, Math.ceil(h)));
  };

  return (
    <View style={[styles.richWrap, { height }]} pointerEvents={pointerless ? 'none' : 'auto'}>
      <WebView
        originWhitelist={['*']}
        source={{ html }}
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

/** Full-screen image viewer — absolute-fill overlay (NOT a native Modal). Closes only via ✕. */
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
