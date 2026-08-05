// <RichTextEditor /> — a reusable WebView-hosted Froala rich-text editor. Drop it in
// any module (pass your palette via `tokens`); the app talks to it only through the
// ref handle + callbacks. The Froala engine ships bundled (offline) and is read from
// disk once, then inlined into the page. See ./types.ts for the full prop contract.
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import * as FileSystem from 'expo-file-system';
import {
  WebView as RNWebView,
  type WebViewMessageEvent,
  type WebViewProps,
} from 'react-native-webview';

import { loadFroalaAssets, type FroalaAssets } from './assets';
import { buildEditorHtml } from './editorHtml';
import { EditorToolSheet } from './EditorToolSheet';
import { injected, parseMessage } from './bridge';
import {
  BridgeEvent,
  type BridgeMessage,
  type RichTextEditorHandle,
  type RichTextEditorProps,
} from './types';

// react-native-webview's root class can collapse props to `never` under stricter
// React types; re-type it as a plain forward-ref component (the instance still
// carries injectJavaScript). Harmless on versions where the cast isn't needed.
type WebViewInstance = InstanceType<typeof RNWebView>;
const WebView = RNWebView as unknown as React.ForwardRefExoticComponent<
  WebViewProps & React.RefAttributes<WebViewInstance>
>;

const DEFAULT_HEIGHT = 210;

/** Turn a picked image (local URI / data: / http) into a src the WebView can render. */
async function toInsertableSrc(uri: string): Promise<string | null> {
  if (!uri) return null;
  if (uri.startsWith('data:') || uri.startsWith('http://') || uri.startsWith('https://'))
    return uri;
  try {
    const b64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    const ext = (uri.split('.').pop() ?? '').toLowerCase();
    const mime =
      ext === 'png'
        ? 'image/png'
        : ext === 'gif'
          ? 'image/gif'
          : ext === 'webp'
            ? 'image/webp'
            : 'image/jpeg';
    return `data:${mime};base64,${b64}`;
  } catch {
    return null;
  }
}

export const RichTextEditor = forwardRef<RichTextEditorHandle, RichTextEditorProps>(
  (
    {
      value,
      onChange,
      placeholder,
      tokens,
      onRequestImage,
      hiddenTools,
      height,
      licenseKey,
      autoFocus,
      onReady,
      onFocus,
      onBlur,
      onEvent,
      style,
    },
    ref,
  ) => {
    const webRef = useRef<WebViewInstance>(null);
    const pending = useRef<Map<string, (html: string) => void>>(new Map());
    const reqCounter = useRef(0);
    // Last HTML we know the WebView holds — so echoing the controlled value back
    // doesn't re-inject (which would fight the caret). Seeded with the mount value.
    const lastHtml = useRef<string>(value);
    // Capture the initial content ONCE; later value changes go through setHtml, not
    // a rebuild (rebuilding the ~1.3 MB page would remount and lose editor state).
    const initialHtmlRef = useRef<string>(value);

    const [assets, setAssets] = useState<FroalaAssets | null>(null);
    const [loadError, setLoadError] = useState(false);
    // Which native tool-sheet is open (colour / font / link / table / …), or null.
    const [toolSheet, setToolSheet] = useState<string | null>(null);
    // Blur suppression: opening a native tool-sheet or the image picker transiently
    // blurs the WebView; don't report that as a real blur (else tap-to-edit collapses).
    const sheetOpenRef = useRef(false);
    const imageBusyRef = useRef(false);

    useEffect(() => {
      let alive = true;
      loadFroalaAssets().then(
        (a) => alive && setAssets(a),
        () => alive && setLoadError(true),
      );
      return () => {
        alive = false;
      };
    }, []);

    const hasNativeImagePicker = !!onRequestImage;
    // Rebuild the page only when its *content-shaping* config changes — keyed on a
    // serialized signature so a caller passing an inline `tokens` object each render
    // (new identity, same values) does NOT remount the editor.
    const hiddenSig = hiddenTools ? hiddenTools.join(',') : '';
    const signature = JSON.stringify({
      tokens,
      placeholder,
      licenseKey,
      hasNativeImagePicker,
      hiddenSig,
      autoFocus,
    });
    const html = useMemo(() => {
      if (!assets) return null;
      return buildEditorHtml({
        froalaJs: assets.js,
        froalaCss: assets.css,
        tokens,
        placeholder,
        initialHtml: initialHtmlRef.current,
        licenseKey,
        hasNativeImagePicker,
        hiddenTools,
        autoFocus,
      });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [assets, signature]);

    useImperativeHandle(
      ref,
      (): RichTextEditorHandle => ({
        setHtml: (v) => {
          lastHtml.current = v;
          webRef.current?.injectJavaScript(injected.setHtml(v));
        },
        exec: (cmd, v) => webRef.current?.injectJavaScript(injected.exec(cmd, v)),
        focus: () => webRef.current?.injectJavaScript(injected.focus()),
        blur: () => webRef.current?.injectJavaScript(injected.blur()),
        closeOverlay: () => webRef.current?.injectJavaScript(injected.closeOverlay()),
        getHtml: () =>
          new Promise<string>((resolve) => {
            const id = `req_${reqCounter.current++}`;
            pending.current.set(id, resolve);
            webRef.current?.injectJavaScript(injected.getHtml(id));
            setTimeout(() => {
              if (pending.current.has(id)) {
                pending.current.delete(id);
                resolve('');
              }
            }, 4000);
          }),
      }),
      [],
    );

    // Controlled sync: push external value changes into the editor, but skip the
    // echo of our own onChange (value === last known editor HTML) to protect the caret.
    useEffect(() => {
      if (value !== lastHtml.current) {
        lastHtml.current = value;
        webRef.current?.injectJavaScript(injected.setHtml(value));
      }
    }, [value]);

    const handleMessage = useCallback(
      (event: WebViewMessageEvent) => {
        const msg: BridgeMessage | null = parseMessage(event.nativeEvent.data);
        if (!msg) return;
        onEvent?.(msg);
        switch (msg.type) {
          case BridgeEvent.READY:
            onReady?.((msg.payload as { version?: string })?.version ?? 'unknown');
            break;
          case BridgeEvent.CHANGE: {
            const h = (msg.payload as { html?: string })?.html ?? '';
            lastHtml.current = h;
            onChange(h);
            break;
          }
          case BridgeEvent.HTML: {
            const { requestId, html: v } =
              (msg.payload as { requestId?: string; html?: string }) ?? {};
            const resolve = requestId && pending.current.get(requestId);
            if (resolve) {
              pending.current.delete(requestId);
              resolve(v ?? '');
            }
            break;
          }
          case BridgeEvent.FOCUS:
            onFocus?.();
            break;
          case BridgeEvent.BLUR:
            // Ignore the transient blur while a tool-sheet or image picker is up.
            if (!sheetOpenRef.current && !imageBusyRef.current) onBlur?.();
            break;
          case BridgeEvent.EVENT: {
            const payload = (msg.payload as { name?: string; kind?: string }) ?? {};
            const name = payload.name;
            if (name === 'image-request' && onRequestImage) {
              imageBusyRef.current = true;
              onRequestImage()
                .then(async (uri) => {
                  if (!uri) return;
                  const src = await toInsertableSrc(uri);
                  if (src) webRef.current?.injectJavaScript(injected.insertImage(src));
                })
                .finally(() => {
                  imageBusyRef.current = false;
                });
            } else if (name === 'sheet' && payload.kind) {
              // The WebView saved the selection; open the matching native picker.
              sheetOpenRef.current = true;
              setToolSheet(payload.kind);
            }
            break;
          }
          default:
            break;
        }
      },
      [onChange, onEvent, onReady, onRequestImage, onFocus, onBlur],
    );

    const boxHeight = height ?? DEFAULT_HEIGHT;

    if (loadError) {
      return (
        <View style={[styles.fallback, { height: boxHeight }, style]}>
          <Text style={styles.fallbackText}>Editor failed to load.</Text>
        </View>
      );
    }
    if (!html) {
      return (
        <View style={[styles.fallback, { height: boxHeight }, style]}>
          <ActivityIndicator />
        </View>
      );
    }

    return (
      <View style={[styles.container, { height: boxHeight }, style]}>
        <WebView
          ref={webRef}
          originWhitelist={['*']}
          // A real baseUrl gives the page a proper origin; without it Froala's
          // document.cookie write throws SecurityError and init aborts.
          source={{ html, baseUrl: 'https://localhost/' }}
          onMessage={handleMessage}
          javaScriptEnabled
          domStorageEnabled
          allowFileAccess
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          mixedContentMode="always"
          keyboardDisplayRequiresUserAction={false}
          hideKeyboardAccessoryView
          androidLayerType="hardware"
          setSupportMultipleWindows={false}
          // Bounded height + internal scroll — the editor lives inside scrolling sheets;
          // the page is exactly viewport height so its .rte-content div scrolls, not the
          // whole WebView, and nestedScroll lets the parent sheet take over at the bounds.
          nestedScrollEnabled
          style={styles.webview}
        />
        <EditorToolSheet
          kind={toolSheet}
          tokens={tokens}
          onClose={() => {
            sheetOpenRef.current = false;
            setToolSheet(null);
          }}
          onPick={(k, value, extra) => {
            webRef.current?.injectJavaScript(injected.toolSheet(k, value, extra));
            sheetOpenRef.current = false;
            setToolSheet(null);
          }}
        />
      </View>
    );
  },
);

RichTextEditor.displayName = 'RichTextEditor';

const styles = StyleSheet.create({
  container: { overflow: 'hidden' },
  webview: { flex: 1, backgroundColor: 'transparent' },
  fallback: { alignItems: 'center', justifyContent: 'center' },
  fallbackText: { fontSize: 13, color: '#6A6A65' },
});
