// RN wrapper around the CodeMirror 6 page — the WebView half of the editor.
//
// Division of labour (per codemirror6-react-native-webview.md): the WebView owns ONLY the
// editing surface. Everything else on the test screen — language chips, Run/Submit, the symbol
// bar, the timer, proctoring — stays native, and the source code lives in RN state exactly as
// before. The bridge is a structured JSON protocol, not ad-hoc snippets.
//
// Two rules this component exists to enforce:
//
//  1. `source` is built ONCE and memoized (CLAUDE.md — "a WebView's source MUST be a stable
//     object"). A new object per render makes react-native-webview RELOAD the page, which here
//     would mean losing the student's code mid-test. So every later change — new text, language
//     switch, read-only — is pushed with injectJavaScript instead of re-rendering the source.
//  2. A keystroke must not cost a React render. `onChange` is expected to write into a ref (the
//     test screen's `liveCodeRef`), the same contract the RN editor has.
import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { Touchable } from '@core/components';
import { logger } from '@core/utils';

import { T, FONTS } from '../theme';
import {
  buildCodeMirrorHtml,
  type CodeMirrorLanguage,
  type CodeMirrorTheme,
} from './codeMirrorHtml';

// Re-exported so a consumer needs ONE import for the component and its language ids.
export type { CodeMirrorLanguage } from './codeMirrorHtml';

/** Imperative API — the symbol bar and the language chips drive the editor through this. */
export interface CodeMirror6Handle {
  /** Replace the whole document (Reset, language switch, restoring saved code). */
  setValue: (value: string) => void;
  /** Splice text in at the caret and leave the caret after it. */
  insert: (text: string) => void;
  moveCaret: (dir: 'left' | 'right' | 'up' | 'down') => void;
  setLanguage: (language: CodeMirrorLanguage) => void;
  focus: () => void;
  blur: () => void;
}

interface Props {
  /** Seeds the document on mount. Later changes go through the ref, not this prop. */
  initialValue: string;
  language: CodeMirrorLanguage;
  readOnly?: boolean;
  /** false → paste/drop are cancelled in the page and reported via onPasteBlocked. */
  allowPaste?: boolean;
  fontSize?: number;
  lineHeight?: number;
  onChange: (value: string) => void;
  onPasteBlocked?: () => void;
}

/** Matches the app's own editor (T.editorBg / T.editorInk and the test screen's gutter tints). */
const THEME: CodeMirrorTheme = {
  background: T.editorBg,
  text: T.editorInk,
  gutter: 'rgba(255,255,255,0.03)',
  lineNumber: '#5d5870',
  caret: T.editorInk,
  selection: 'rgba(154,106,168,0.35)',
};

/** The page is a data: document; a real https base is what lets its ESM imports resolve. */
const BASE_URL = 'https://esm.sh/';

/** How long to wait for the page's `ready` before calling the CDN load a failure. */
const READY_TIMEOUT_MS = 12000;

interface Incoming {
  type: 'ready' | 'change' | 'pasteBlocked' | 'error';
  value?: string;
  message?: string;
}

export const CodeMirror6Editor = memo(
  forwardRef<CodeMirror6Handle, Props>(function CodeMirror6Editor(
    {
      initialValue,
      language,
      readOnly = false,
      allowPaste = false,
      fontSize = 13,
      lineHeight = 20,
      onChange,
      onPasteBlocked,
    },
    ref,
  ) {
    const webRef = useRef<WebView>(null);
    const [ready, setReady] = useState(false);
    const [failure, setFailure] = useState<string | null>(null);
    // Bumped by Retry to deliberately rebuild the page (the ONLY thing that may change `source`).
    const [reloadKey, setReloadKey] = useState(0);

    // The freshest document, so a reload can re-seed the page with the student's actual code
    // rather than the value this component first mounted with.
    const latest = useRef(initialValue);
    // Calls made before the page is ready (a fast tap on the symbol bar) — replayed on ready.
    const queue = useRef<string[]>([]);
    // What we last pushed down, so the `code` effect doesn't echo the page's own change back.
    const pushed = useRef(initialValue);

    const run = useCallback(
      (js: string): void => {
        if (!ready) {
          queue.current.push(js);
          return;
        }
        webRef.current?.injectJavaScript(js);
      },
      [ready],
    );

    useEffect(() => {
      if (!ready) return;
      const pending = queue.current;
      queue.current = [];
      pending.forEach((js) => webRef.current?.injectJavaScript(js));
    }, [ready]);

    // Built once per reload — NOT per render. Reads the refs so a Retry re-seeds current code.
    const source = useMemo(
      () => ({
        html: buildCodeMirrorHtml({
          value: latest.current,
          language,
          theme: THEME,
          fontSize,
          lineHeight,
          readOnly,
          allowPaste,
        }),
        baseUrl: BASE_URL,
      }),
      // `language`/`readOnly`/`allowPaste` are the MOUNT values; later changes are pushed over
      // the bridge (see the effects below), never by rebuilding this.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [reloadKey],
    );

    useImperativeHandle(
      ref,
      (): CodeMirror6Handle => ({
        setValue: (value) => {
          latest.current = value;
          pushed.current = value;
          run(`window.__cm && window.__cm.setValue(${JSON.stringify(value)}); true;`);
        },
        insert: (text) => run(`window.__cm && window.__cm.insert(${JSON.stringify(text)}); true;`),
        moveCaret: (dir) =>
          run(`window.__cm && window.__cm.moveCaret(${JSON.stringify(dir)}); true;`),
        setLanguage: (lang) =>
          run(`window.__cm && window.__cm.setLanguage(${JSON.stringify(lang)}); true;`),
        focus: () => run('window.__cm && window.__cm.focus(); true;'),
        blur: () => run('window.__cm && window.__cm.blur(); true;'),
      }),
      [run],
    );

    // Language + read-only are reconfigured in place (CodeMirror Compartments), so switching
    // language keeps the caret, the scroll position and the undo history.
    useEffect(() => {
      run(`window.__cm && window.__cm.setLanguage(${JSON.stringify(language)}); true;`);
    }, [language, run]);

    useEffect(() => {
      run(`window.__cm && window.__cm.setReadOnly(${readOnly ? 'true' : 'false'}); true;`);
    }, [readOnly, run]);

    const handleMessage = (e: WebViewMessageEvent): void => {
      let msg: Incoming;
      try {
        msg = JSON.parse(e.nativeEvent.data) as Incoming;
      } catch {
        return; // Non-JSON noise (console bridges, etc.)
      }
      if (msg.type === 'change' && typeof msg.value === 'string') {
        latest.current = msg.value;
        pushed.current = msg.value;
        onChange(msg.value);
        return;
      }
      if (msg.type === 'ready') {
        setFailure(null);
        setReady(true);
        return;
      }
      if (msg.type === 'pasteBlocked') {
        onPasteBlocked?.();
        return;
      }
      if (msg.type === 'error') {
        logger.warn(`[codemirror6] page error: ${msg.message ?? 'unknown'}`);
        setFailure(msg.message ?? 'The editor could not load.');
      }
    };

    // The page can fail without ever running our error handler (no network at all, blocked
    // host). Nothing arrives, so time it out and offer a retry rather than sit on a black box.
    useEffect(() => {
      if (ready) return undefined;
      const timer = setTimeout(() => {
        setFailure((cur) => cur ?? 'The editor could not load. Check your connection.');
      }, READY_TIMEOUT_MS);
      return () => clearTimeout(timer);
    }, [ready, reloadKey]);

    const retry = (): void => {
      setFailure(null);
      setReady(false);
      queue.current = [];
      setReloadKey((k) => k + 1);
    };

    return (
      <View style={styles.wrap}>
        <WebView
          key={reloadKey}
          ref={webRef}
          source={source}
          onMessage={handleMessage}
          originWhitelist={['*']}
          javaScriptEnabled
          domStorageEnabled={false}
          // The editor scrolls itself (cm-scroller); a scrolling WebView on top of that fights
          // the caret and double-scrolls on Android.
          scrollEnabled={false}
          automaticallyAdjustContentInsets={false}
          // iOS: without this, focus() from JS can't raise the keyboard.
          keyboardDisplayRequiresUserAction={false}
          // iOS: the native accessory bar would sit between the keyboard and our symbol bar.
          hideKeyboardAccessoryView
          // An exam surface: the page must never be able to navigate anywhere. Only the initial
          // document and the CDN module fetches are allowed through.
          onShouldStartLoadWithRequest={(req) =>
            req.url === 'about:blank' || req.url.startsWith(BASE_URL)
          }
          setSupportMultipleWindows={false}
          javaScriptCanOpenWindowsAutomatically={false}
          allowsFullscreenVideo={false}
          mediaPlaybackRequiresUserAction
          style={styles.web}
          // Same background as the page, so the gap before first paint isn't a white flash.
          containerStyle={styles.web}
          onError={({ nativeEvent }) => {
            logger.warn(`[codemirror6] webview error: ${nativeEvent.description}`);
            setFailure(nativeEvent.description || 'The editor could not load.');
          }}
        />
        {!ready && !failure ? (
          <View style={styles.overlay} pointerEvents="none">
            <ActivityIndicator size="small" color={T.editorInk} />
            <Text style={styles.overlayTx}>Loading editor…</Text>
          </View>
        ) : null}
        {failure ? (
          <View style={styles.overlay}>
            <Text style={styles.failTitle}>Editor unavailable</Text>
            <Text style={styles.failBody}>{failure}</Text>
            <Touchable onPress={retry} style={styles.retryBtn}>
              <Text style={styles.retryTx}>Retry</Text>
            </Touchable>
          </View>
        ) : null}
      </View>
    );
  }),
);

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: T.editorBg, overflow: 'hidden' },
  web: { flex: 1, backgroundColor: T.editorBg },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 24,
    backgroundColor: T.editorBg,
  },
  overlayTx: { fontFamily: FONTS.mono, fontSize: 11.5, color: T.editorMuted },
  failTitle: { fontFamily: FONTS.sansSemiBold, fontSize: 14, color: T.editorInk },
  failBody: {
    fontFamily: FONTS.sans,
    fontSize: 12,
    lineHeight: 18,
    color: T.editorMuted,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 4,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: T.primary,
  },
  retryTx: { fontFamily: FONTS.sansSemiBold, fontSize: 12.5, color: '#fff' },
});
