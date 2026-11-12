// The notebook kernel, as a hook plus the hidden WebView that actually hosts it.
//
// One kernel per notebook screen. It boots when the screen mounts and dies when the screen
// unmounts — the prototype kept a single kernel attached to one notebook at a time, and on a
// phone "the screen you are on" is that notebook. Pushing another screen on top keeps it alive
// (react-navigation keeps the screen below mounted); going back ends the session, which is why
// the UI shows the kernel state rather than pretending it is permanent.
//
// `run` resolves with the cell's result; every pending call is rejected if the kernel dies, so a
// cell can never hang forever.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { isOnline, logger } from '@core/utils';

import { buildKernelHtml } from './kernel/kernelHtml';
import type { MlFacts, OutFile } from '../types';

/**
 * The page is an HTML STRING, which WKWebView loads with an `about:blank` origin — a remote
 * `<script src>` then has no usable base and the Pyodide load fails on iOS while working on
 * Android. Giving the WebView a real https base fixes it, exactly as `@core/components`
 * CodeMirrorEditor does for its ESM imports. Must match the CDN the page actually loads from.
 */
const BASE_URL = 'https://cdn.jsdelivr.net/';

/** How long to wait for Python to be ready before calling the boot a failure. */
const BOOT_TIMEOUT_MS = 180_000;
/** A single cell can't run longer than this. */
const EXEC_TIMEOUT_MS = 120_000;

export type KernelStatus = 'off' | 'booting' | 'idle' | 'busy' | 'failed';

/** One display block the kernel produced. Mirrors the Python `_pg_render` kinds. */
export type KernelDisplay =
  | { kind: 'text'; text: string }
  | {
      kind: 'table';
      columns: string[];
      index: string[];
      rows: string[][];
      shape: [number, number];
      truncated: boolean;
    }
  | {
      kind: 'metrics';
      task: string;
      metrics: [string, number, string][];
      n: number;
      confusion?: { labels: string[]; matrix: number[][] };
    }
  | { kind: 'image'; src: string };

export interface ExecResult {
  stdout: string;
  stderr: string;
  displays: KernelDisplay[];
  error: { ename: string; evalue: string; line: number | null; tb: string } | null;
  vars: [string, string, string][];
  facts: MlFacts & { metrics?: Record<string, number> | null };
  ms: number;
}

export interface ScoreResult {
  score?: number;
  rmse?: number;
  n?: number;
  error?: string;
}

interface Pending {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export interface Kernel {
  status: KernelStatus;
  /** What the kernel is doing right now ("Loading scikit-learn…"), or ''. */
  phase: string;
  /** Why the kernel could not start, when `status` is 'failed'. */
  failure: string | null;
  /** Execution counter — the `[N]` beside a cell. */
  nextCount: () => number;
  run: (src: string, cellNo: number, files: OutFile[]) => Promise<ExecResult>;
  score: (args: {
    hiddenName: string;
    hidden: string;
    target: string;
    task: string;
  }) => Promise<ScoreResult>;
  reset: () => Promise<void>;
  restart: () => void;
  /** Render this somewhere in the screen's tree — it is the kernel. */
  host: JSX.Element;
}

export const useKernel = (): Kernel => {
  const [status, setStatus] = useState<KernelStatus>('off');
  const [phase, setPhase] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  const [generation, setGeneration] = useState(0);

  const webRef = useRef<WebView>(null);
  const pending = useRef(new Map<number, Pending>());
  const seq = useRef(0);
  const counter = useRef(0);
  const bootTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const html = useMemo(() => buildKernelHtml(), []);
  // A new object would reload the page on every unrelated re-render, re-downloading all of
  // Pyodide (the RichHtml/WebView rule in CLAUDE.md). Keyed on `generation` so Restart reloads.
  const source = useMemo(() => ({ html, baseUrl: BASE_URL }), [html]);

  const failAll = useCallback((message: string) => {
    pending.current.forEach((p) => {
      clearTimeout(p.timer);
      p.reject(new Error(message));
    });
    pending.current.clear();
  }, []);

  useEffect(() => {
    setStatus('booting');
    setPhase(isOnline() ? 'Starting Python…' : 'Waiting for a connection…');
    setFailure(null);
    bootTimer.current = setTimeout(() => {
      setStatus('failed');
      setFailure(
        isOnline()
          ? 'Python took too long to start. Tap restart to try again.'
          : 'Python needs a connection the first time it starts.',
      );
      failAll('The kernel did not start.');
    }, BOOT_TIMEOUT_MS);
    return () => {
      if (bootTimer.current) clearTimeout(bootTimer.current);
      failAll('The notebook was closed.');
    };
  }, [generation, failAll]);

  const post = useCallback((msg: Record<string, unknown>) => {
    const json = JSON.stringify(msg).replace(/\\/gu, '\\\\').replace(/'/gu, "\\'");
    webRef.current?.injectJavaScript(`window.__nbMessage && window.__nbMessage('${json}'); true;`);
  }, []);

  const call = useCallback(
    <T,>(msg: Record<string, unknown>, timeoutMs: number): Promise<T> => {
      const id = ++seq.current;
      return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.current.delete(id);
          setStatus('idle');
          reject(new Error('That cell took too long and was stopped.'));
        }, timeoutMs);
        pending.current.set(id, {
          resolve: resolve as (v: unknown) => void,
          reject,
          timer,
        });
        setStatus('busy');
        post({ ...msg, id });
      });
    },
    [post],
  );

  const onMessage = useCallback(
    (e: WebViewMessageEvent) => {
      let msg: {
        type: string;
        text?: string;
        message?: string;
        id?: number;
        res?: unknown;
      };
      try {
        msg = JSON.parse(e.nativeEvent.data);
      } catch {
        return;
      }

      if (msg.type === 'phase') {
        setPhase(msg.text ?? '');
        return;
      }
      if (msg.type === 'ready') {
        if (bootTimer.current) clearTimeout(bootTimer.current);
        setStatus('idle');
        setPhase('');
        return;
      }
      if (msg.type === 'fatal') {
        if (bootTimer.current) clearTimeout(bootTimer.current);
        logger.warn('[playground] notebook kernel failed', msg.message);
        setStatus('failed');
        setFailure(
          isOnline()
            ? 'Python could not start on this device.'
            : 'Python needs a connection the first time it starts.',
        );
        failAll('The kernel stopped.');
        return;
      }
      if (msg.type === 'result' && msg.id != null) {
        const p = pending.current.get(msg.id);
        pending.current.delete(msg.id);
        setStatus(pending.current.size > 0 ? 'busy' : 'idle');
        if (p) {
          clearTimeout(p.timer);
          p.resolve(msg.res);
        }
      }
    },
    [failAll],
  );

  const host = (
    <View style={styles.hidden} pointerEvents="none">
      <WebView
        key={generation}
        ref={webRef}
        source={source}
        originWhitelist={['*']}
        onMessage={onMessage}
        javaScriptEnabled
        domStorageEnabled
        // ⚠️ PLATFORM: Android-only props — react-native-webview ignores them on iOS, where
        // WKWebView already allows what they enable. `allowUniversalAccessFromFileURLs` is what
        // lets the Android WebView fetch the Pyodide bundle from the CDN at all.
        allowFileAccess
        allowUniversalAccessFromFileURLs
        mixedContentMode="always"
        androidLayerType="hardware"
        onError={() => {
          setStatus('failed');
          setFailure('Could not load the Python runtime.');
          failAll('The kernel stopped.');
        }}
      />
    </View>
  );

  return {
    status,
    phase,
    failure,
    nextCount: () => ++counter.current,
    run: (src, cellNo, files) =>
      call<ExecResult>({ type: 'exec', src, cellNo, files }, EXEC_TIMEOUT_MS),
    score: (args) => call<ScoreResult>({ type: 'score', ...args }, EXEC_TIMEOUT_MS),
    reset: async () => {
      await call<unknown>({ type: 'reset' }, 20_000);
      counter.current = 0;
    },
    restart: () => {
      failAll('The kernel was restarted.');
      counter.current = 0;
      setGeneration((g) => g + 1);
    },
    host,
  };
};

const styles = StyleSheet.create({
  // The kernel has no UI. 1×1 rather than 0×0 because a zero-sized WebView is not guaranteed to
  // run its scripts on either platform.
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0, top: 0, left: 0 },
});
