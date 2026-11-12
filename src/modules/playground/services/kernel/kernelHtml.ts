// The page that hosts the notebook's Python kernel.
//
// The prototype ran Pyodide in a Web Worker. RN has no Worker and no WASM host, so the kernel
// lives in a WebView: the same engine, the same Python (services/kernel/kernelPython.ts), driven
// over `postMessage` instead of `worker.postMessage`. That is the same pattern `@core/components`
// CodeMirrorEditor already uses for its ESM imports, so the CDN-in-a-WebView path is proven here.
//
// ⚠️ BOOT COST: Pyodide plus numpy/pandas/matplotlib is tens of megabytes from the CDN on a cold
// start, and scikit-learn adds more. It needs a connection, it is slow on a mid-range Android,
// and the UI says so (the kernel chip and the "easiest on a laptop" notice). Everything is
// fetched from jsdelivr's pinned Pyodide 0.26.4 build — the same version the design used.
import { KERNEL_PY } from './kernelPython';

/** Pinned so a Pyodide release can never change behaviour under us. */
const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js';

/** Packages loaded at boot; scikit-learn is deferred to the first scoring call. */
const BOOT_PACKAGES = ['numpy', 'pandas', 'matplotlib'];

/** JSON-encode for embedding in the page, escaping what would break out of a <script>. */
const enc = (v: unknown): string =>
  JSON.stringify(v)
    .replace(/</gu, '\\u003c')
    .replace(/\u2028/gu, '\\u2028')
    .replace(/\u2029/gu, '\\u2029');

export const buildKernelHtml = (): string => `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>html,body{margin:0;padding:0;height:100%;background:transparent;overflow:hidden}</style>
</head>
<body>
<script src="${PYODIDE}"></script>
<script>
(function () {
  var py = null;
  var post = function (m) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(m));
  };

  // Any uncaught failure (offline, CDN blocked, WASM refused) must reach RN, or the student
  // waits on a spinner forever.
  window.addEventListener('error', function (e) {
    post({ type: 'fatal', message: String((e && e.message) || e) });
  });
  window.addEventListener('unhandledrejection', function (e) {
    post({ type: 'fatal', message: String((e.reason && e.reason.message) || e.reason || 'load failed') });
  });

  function writeFiles(files) {
    (files || []).forEach(function (f) {
      try { py.FS.writeFile('/nb/' + f.name, f.content); } catch (err) {}
    });
  }

  async function boot() {
    if (typeof loadPyodide !== 'function') throw new Error('Pyodide did not load');
    post({ type: 'phase', text: 'Starting Python…' });
    py = await loadPyodide();
    post({ type: 'phase', text: 'Loading numpy, pandas and matplotlib…' });
    await py.loadPackage(${enc(BOOT_PACKAGES)}, { messageCallback: function () {} });
    try { py.FS.mkdirTree('/nb'); } catch (err) {}
    py.runPython('import os\\nos.chdir("/nb")');
    py.runPython(${enc(KERNEL_PY)});
    post({ type: 'ready' });
  }

  async function handle(m) {
    if (m.type === 'exec') {
      writeFiles(m.files);
      // Pull in whatever the cell imports (sklearn, seaborn, …) before running it, and report
      // the download as a phase so the cell doesn't just sit there.
      await py.loadPackagesFromImports(m.src, {
        messageCallback: function (t) {
          if (/^Loading/.test(t)) post({ type: 'phase', text: t.replace(/, ?/g, ', ') + '…' });
        },
      });
      post({ type: 'phase', text: '' });
      var out = py.globals.get('_pg_exec')(m.src, m.cellNo);
      post({ type: 'result', id: m.id, res: JSON.parse(out) });
      return;
    }
    if (m.type === 'score') {
      writeFiles([{ name: m.hiddenName, content: m.hidden }]);
      post({ type: 'phase', text: 'Loading scikit-learn…' });
      await py.loadPackage(['scikit-learn']);
      post({ type: 'phase', text: '' });
      var scored = py.globals.get('_pg_score')(m.hiddenName, m.target, m.task);
      // The held-back rows never stay on the filesystem where a later cell could read them.
      try { py.FS.unlink('/nb/' + m.hiddenName); } catch (err) {}
      post({ type: 'result', id: m.id, res: JSON.parse(scored) });
      return;
    }
    if (m.type === 'reset') {
      py.globals.get('_pg_reset')();
      post({ type: 'result', id: m.id, res: {} });
    }
  }

  // RN posts here. Errors come back as a cell error rather than killing the kernel.
  window.__nbMessage = function (raw) {
    var m;
    try { m = JSON.parse(raw); } catch (err) { return; }
    if (!py) { post({ type: 'result', id: m.id, res: { error: { ename: 'KernelError', evalue: 'Python is not ready yet.', line: null, tb: 'Python is not ready yet.' } } }); return; }
    handle(m).catch(function (err) {
      var msg = String((err && err.message) || err).slice(0, 400);
      post({ type: 'result', id: m.id, res: { error: { ename: 'KernelError', evalue: msg, line: null, tb: msg } } });
    });
  };

  boot().catch(function (err) {
    post({ type: 'fatal', message: String((err && err.message) || err) });
  });
})();
</script>
</body>
</html>`;
