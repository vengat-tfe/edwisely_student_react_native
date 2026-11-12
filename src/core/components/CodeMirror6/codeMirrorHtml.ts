// The page that runs inside the WebView: CodeMirror 6, themed to match the app's own editor.
//
// WHY CodeMirror and not an RN editor: @rivascva/react-native-code-editor (which this REPLACED
// in both coding-assessment and gocode) is a transparent TextInput on top of a highlighted layer, so
// every caret/metrics mismatch between those two layers is visible — which is what the
// vendored patch and the UPRIGHT_SYNTAX_STYLE workaround in the test screen exist to fight.
// CodeMirror owns the document, the caret and the painting in ONE component, so that class of
// bug disappears; the cost is a WebView.
//
// ⚠️ LOADS FROM A CDN (esm.sh). That's fine for evaluating the editor, and NOT fine to ship:
// an exam runs on whatever network the student has, and an offline device would get an empty
// editor. The production route is the one @core/components RichTextEditor already takes for
// Froala — vendor the bundle as a .txt asset (metro.config.js registers the extension) and
// inline it here, which also removes the CDN as an exam-time dependency.
//
// ⛔ EVERY VERSION IS PINNED EXACTLY, and ?deps= forces the shared packages. Two reasons,
// both learned the hard way:
//
//  1. codemirror@6 (a RANGE) resolves to **6.65.7**, which is a mis-published CodeMirror *5*
//     build and the highest 6.x on npm — the real CM6 meta-package line is 6.0.x. It exports
//     none of the CM6 API, so the page died on EditorView.theme with "Cannot read properties
//     of undefined". Never use a range for codemirror.
//  2. CodeMirror breaks if two copies of @codemirror/state meet. ?deps= makes esm.sh build
//     every package against ONE state/view/language, so codemirror, the language packages and
//     the theme all import the identical module URLs.
//
// Bumping a version means re-checking BOTH: that the version is a real CM6 release, and that
// every import still lands on the same state build.

/** Editor languages this page understands (`c` is served by lang-cpp — CM6 has no separate C). */
export type CodeMirrorLanguage = 'python' | 'javascript' | 'java' | 'cpp' | 'c';

/**
 * The editor's palette. Passed IN rather than read from a theme module: this lives in `@core`,
 * which must not import `@modules`, and the two modules using it (coding-assessment, gocode)
 * have their own prototype-exact palettes. Same contract as RichHtml / SymbolBar.
 */
export interface CodeMirrorTheme {
  /** Editor background. */
  background: string;
  /** Default text colour. */
  text: string;
  /** Gutter background. */
  gutter: string;
  /** Line-number colour. */
  lineNumber: string;
  /** Caret + active-line accents. */
  caret: string;
  /** Selection background. */
  selection: string;
  /** Dimmed text for the loading / failure overlay. */
  muted: string;
  /** Fill of the Retry button on the failure overlay. */
  accent: string;
}

/** Font families for the failure/loading overlay (the editor page uses a CSS monospace stack). */
export interface CodeMirrorFonts {
  mono: string;
  sans: string;
  sansSemiBold: string;
}

export interface CodeMirrorHtmlOptions {
  value: string;
  language: CodeMirrorLanguage;
  theme: CodeMirrorTheme;
  fontSize: number;
  lineHeight: number;
  readOnly: boolean;
  /** false → paste and drop are cancelled in the page and reported to RN — including the
   *  keyboard clipboard strip (Gboard / QuickType), which never fires a DOM `paste` event. */
  allowPaste: boolean;
}

// U+2028/U+2029 are valid in JSON strings but are LINE TERMINATORS in JS source, so a
// raw one inside the injected doc would break the page script. Built with fromCharCode so
// THIS file never contains one either.
const LS = String.fromCharCode(0x2028);
const PS = String.fromCharCode(0x2029);

/** JSON for embedding in a <script>: `</script>` inside a string would end the tag. */
const enc = (v: unknown): string =>
  JSON.stringify(v ?? null)
    .replace(/</gu, '\\u003c')
    .split(LS)
    .join('\\u2028')
    .split(PS)
    .join('\\u2029');

const CDN = 'https://esm.sh';

/** The three packages every other CodeMirror package must share exactly one copy of. */
const SHARED = '@codemirror/state@6.7.1,@codemirror/view@6.43.9,@codemirror/language@6.12.4';
/** `codemirror` re-exports EditorView + basicSetup; state is imported straight from its own
 *  package (the identical URL every `?deps=` build resolves to). */
const M = {
  core: `${CDN}/codemirror@6.0.2?deps=${SHARED}`,
  state: `${CDN}/@codemirror/state@6.7.1`,
  python: `${CDN}/@codemirror/lang-python@6.2.1?deps=${SHARED}`,
  cpp: `${CDN}/@codemirror/lang-cpp@6.0.3?deps=${SHARED}`,
  java: `${CDN}/@codemirror/lang-java@6.0.2?deps=${SHARED}`,
  javascript: `${CDN}/@codemirror/lang-javascript@6.2.5?deps=${SHARED}`,
  oneDark: `${CDN}/@codemirror/theme-one-dark@6.1.3?deps=${SHARED}`,
  // Needed because the editor is composed by hand instead of using basicSetup — see the
  // extension list. ?deps= pins both to the SAME builds codemirror itself resolves to; a
  // second copy would mean a second set of facets and the extensions would silently do nothing.
  view: `${CDN}/@codemirror/view@6.43.9?deps=@codemirror/state@6.7.1`,
  language: `${CDN}/@codemirror/language@6.12.4?deps=@codemirror/state@6.7.1,@codemirror/view@6.43.9`,
} as const;

export const buildCodeMirrorHtml = ({
  value,
  language,
  theme,
  fontSize,
  lineHeight,
  readOnly,
  allowPaste,
}: CodeMirrorHtmlOptions): string => `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<style>
  html, body { margin: 0; padding: 0; height: 100%; background: ${theme.background}; overflow: hidden; }
  /* Until CodeMirror mounts, the page is just the editor's own background — no white flash. */
  #root { height: 100%; }
  .cm-editor { height: 100%; }
  .cm-editor.cm-focused { outline: none; }
  .cm-scroller { -webkit-overflow-scrolling: touch; }
  /* The student is typing code: never let the OS offer a spelling correction. */
  .cm-content { -webkit-user-select: text; user-select: text; }
</style>
</head>
<body>
<div id="root"></div>
<script type="module">
  const post = (msg) => {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg));
  };
  // Surface a load failure (offline, CDN blocked, version skew) instead of leaving a blank
  // black box — the RN side turns this into a retry affordance.
  window.addEventListener('error', (e) => post({ type: 'error', message: String(e.message || e) }));
  window.addEventListener('unhandledrejection', (e) =>
    post({ type: 'error', message: String((e.reason && e.reason.message) || e.reason || 'load failed') }),
  );

  try {
    const [
      { EditorView, minimalSetup },
      { Compartment, EditorState },
      { python },
      { cpp },
      { java },
      { javascript },
      { oneDark },
      { lineNumbers, highlightActiveLine, highlightActiveLineGutter },
      { indentOnInput, bracketMatching, codeFolding, foldGutter },
    ] = await Promise.all([
      import('${M.core}'),
      import('${M.state}'),
      import('${M.python}'),
      import('${M.cpp}'),
      import('${M.java}'),
      import('${M.javascript}'),
      import('${M.oneDark}'),
      import('${M.view}'),
      import('${M.language}'),
    ]);
    // Fail LOUDLY on a bad resolve rather than dying later on \`undefined.theme\` — this is
    // exactly what the mis-published codemirror@6.65.7 did (see the note at the top).
    if (!EditorView || !EditorState || !minimalSetup) {
      throw new Error('CodeMirror loaded but is missing its core exports (version skew?)');
    }

    const LANGS = { python, cpp, c: cpp, java, javascript };
    const langOf = (id) => (LANGS[id] || javascript)();

    // Compartments = the parts we reconfigure later without rebuilding the editor (which would
    // lose the caret, the scroll position and the undo history).
    const langComp = new Compartment();
    const editableComp = new Compartment();

    // Transcribed from the app's own editor so the two look identical: T.editorBg background,
    // the same 13/20 type scale, the same gutter tint and line-number colour. Applied AFTER
    // oneDark so these win over its palette; oneDark still supplies the token colours.
    const appTheme = EditorView.theme(
      {
        '&': {
          backgroundColor: ${enc(theme.background)},
          color: ${enc(theme.text)},
          fontSize: '${fontSize}px',
          height: '100%',
        },
        '.cm-content': {
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
          lineHeight: '${lineHeight}px',
          padding: '10px 0',
          caretColor: ${enc(theme.caret)},
        },
        '.cm-gutters': {
          backgroundColor: ${enc(theme.gutter)},
          color: ${enc(theme.lineNumber)},
          border: 'none',
          paddingRight: '4px',
        },
        '.cm-lineNumbers .cm-gutterElement': { padding: '0 6px 0 8px', minWidth: '18px' },
        '.cm-activeLine': { backgroundColor: 'rgba(255,255,255,0.035)' },
        '.cm-activeLineGutter': { backgroundColor: 'rgba(255,255,255,0.05)' },
        '.cm-cursor, .cm-dropCursor': { borderLeftColor: ${enc(theme.caret)}, borderLeftWidth: '2px' },
        '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
          backgroundColor: ${enc(theme.selection)},
        },
        '.cm-scroller': { fontFamily: 'inherit', lineHeight: '${lineHeight}px' },
      },
      { dark: true },
    );

    // ── Auto-closing brackets ───────────────────────────────────────────────────────────────
    // ONLY the three bracket pairs. Quotes are deliberately NOT paired: an apostrophe in a
    // comment or a string ("don't") is far more common than an opening quote, and pairing it
    // means the student has to delete a character they never typed.
    //
    // Why this is a transactionFilter and not CodeMirror's own closeBrackets: closeBrackets
    // hooks the beforeinput/inputHandler path, and a phone keyboard delivers characters through
    // composition + DOM observation, so it simply never fires there. This reacts to the
    // TRANSACTION — the document actually changed — so it behaves identically whether the
    // character came from an Android IME, the iOS keyboard, a hardware keyboard, or the symbol
    // bar above the keyboard (which dispatches with the same userEvent).
    const PAIRS = { '(': ')', '[': ']', '{': '}' };
    const CLOSERS = new Set([')', ']', '}']);
    const WORD = /[A-Za-z0-9_$]/;

    const autoPairs = EditorState.transactionFilter.of((tr) => {
      if (!tr.docChanged || !tr.isUserEvent('input.type')) return tr;

      // Exactly ONE inserted character, inserted rather than replacing a selection. This also
      // means a paste, an undo, or CodeMirror's own two-character insert can never trigger it.
      let ch = null;
      let pos = -1;
      let simple = true;
      tr.changes.iterChanges((fromA, toA, fromB, toB, ins) => {
        const s = ins.toString();
        if (ch !== null || fromA !== toA || s.length !== 1) {
          simple = false;
          return;
        }
        ch = s;
        pos = toB;
      });
      if (!simple || ch === null) return tr;

      const sel = tr.newSelection.main;
      if (!sel.empty || sel.head !== pos) return tr;

      const doc = tr.newDoc;
      const next = doc.sliceString(pos, pos + 1);

      // Typing a closer that is already sitting at the caret — step OVER it instead of doubling
      // it, so closing f(g(|)) by typing )) leaves f(g()) and not f(g()))).
      if (CLOSERS.has(ch) && next === ch) {
        return [tr, { changes: { from: pos, to: pos + 1 }, sequential: true }];
      }

      const close = PAIRS[ch];
      if (!close) return tr;
      // Don't wedge a closer in front of an identifier: ( before foo is a wrap, not a pair.
      if (next && WORD.test(next)) return tr;

      // Caret stays BETWEEN the pair — set explicitly rather than relying on how CodeMirror maps
      // a selection across an insertion at its own position.
      return [
        tr,
        { changes: { from: pos, insert: close }, selection: { anchor: pos }, sequential: true },
      ];
    });

    // ── Paste guard ─────────────────────────────────────────────────────────────────────────
    // The DOM \`paste\`/\`drop\` listeners below only see the long-press menu's Paste. On a phone
    // the KEYBOARD's clipboard strip (Gboard, QuickType) and some hardware-keyboard pastes commit
    // the text as ordinary IME input — no paste event at all — so they are caught here, on the
    // TRANSACTION, the same way subjective guards its answer field:
    //   • a transaction CodeMirror itself tags input.paste / input.drop → always blocked;
    //   • a typed transaction whose inserted run EQUALS the clipboard text RN last pushed
    //     (__cm.setClipboard) → blocked, which catches a SHORT paste too;
    //   • a typed transaction inserting more than PASTE_CHAR_THRESHOLD non-whitespace characters
    //     → blocked, the backstop when the clipboard cache is empty or stale. Whitespace is not
    //     counted so Enter's auto-indent on a deeply nested line can never trip it.
    // Only transactions tagged \`input*\` are checked: setValue (Reset, language switch, restoring
    // saved code) carries no userEvent and undo/redo carry their own, so none of them is touched.
    // The symbol bar's insert IS \`input.type\`, but it inserts a single key.
    const ALLOW_PASTE = ${allowPaste ? 'true' : 'false'};
    const PASTE_CHAR_THRESHOLD = 20;
    let clipboardText = '';
    const pasteGuard = EditorState.transactionFilter.of((tr) => {
      if (ALLOW_PASTE || !tr.docChanged) return tr;
      if (tr.isUserEvent('input.paste') || tr.isUserEvent('input.drop')) {
        post({ type: 'pasteBlocked' });
        return [];
      }
      if (!tr.isUserEvent('input')) return tr;
      // The run each change actually inserted — common prefix/suffix with the text it replaced
      // stripped, so an IME rewriting its composing word ("prin" → "print") counts as "t".
      let inserted = '';
      tr.changes.iterChanges((fromA, toA, _fromB, _toB, ins) => {
        const del = tr.startState.doc.sliceString(fromA, toA);
        const a = ins.toString();
        let p = 0;
        while (p < a.length && p < del.length && a[p] === del[p]) p += 1;
        let q = 0;
        while (q < a.length - p && q < del.length - p && a[a.length - 1 - q] === del[del.length - 1 - q]) q += 1;
        inserted += a.slice(p, a.length - q);
      });
      const run = inserted.trim();
      const pastedClip = clipboardText.length >= 2 && run === clipboardText;
      const pastedBlock = run.replace(/\\s/g, '').length > PASTE_CHAR_THRESHOLD;
      if (pastedClip || pastedBlock) {
        post({ type: 'pasteBlocked' });
        return [];
      }
      return tr;
    });

    const view = new EditorView({
      parent: document.getElementById('root'),
      state: EditorState.create({
        doc: ${enc(value)},
        extensions: [
          // ⛔ NOT basicSetup — it bundles autocompletion(), and the suggestion popup is
          // what corrupts typing under a soft keyboard (SGC-22). A phone IME keeps the word in
          // a COMPOSING region and rewrites it on every keystroke; the popup opening and
          // re-filtering redraws the editor mid-composition, the IME loses its place, and the
          // letters pile up — "p" → "pr" → "prr", "print" → "printrintrinrir". It is NOT the
          // bracket auto-close: that only ever fires on ( [ { " ' and the corrupted text has no
          // brackets in it at all.
          //
          // So the setup is composed by hand: everything basicSetup gives, minus autocompletion
          // and minus its closeBrackets (autoPairs below replaces that, and works on mobile).
          //
          // Re-adding autocompletion means retyping a word on a real Android device FIRST — and
          // rebuilding, not just reloading: a stale bundle once made three fixes look like they
          // had done nothing.
          minimalSetup,
          lineNumbers(),
          highlightActiveLine(),
          highlightActiveLineGutter(),
          indentOnInput(),
          bracketMatching(),
          // Code folding: the chevron beside a function's opening line collapses its body to
          // a {…} placeholder. codeFolding() holds the folded ranges, foldGutter() draws the
          // markers — basicSetup bundled both, so both were lost when the setup was composed
          // by hand.
          // No fold KEYMAP: its shortcuts are desktop chords, and the gutter is the whole
          // interaction on a touch screen. Which ranges are foldable comes from each language
          // grammar, so it works for C/C++/Java/Python without any configuration here.
          codeFolding(),
          foldGutter(),
          autoPairs,
          pasteGuard,
          oneDark,
          appTheme,
          langComp.of(langOf(${enc(language)})),
          editableComp.of(EditorView.editable.of(${readOnly ? 'false' : 'true'})),
          EditorView.lineWrapping,
          // Every document change goes back to RN, which owns the source of truth for
          // Run/Submit. Cheap by design — the RN side writes it into a ref (never state), so a
          // keystroke costs no React render.
          EditorView.updateListener.of((u) => {
            if (u.docChanged) post({ type: 'change', value: u.state.doc.toString() });
          }),
        ],
      }),
    });

    if (!ALLOW_PASTE) {
      // Anti-cheating parity with the RN editor's \`contextMenuHidden\` + paste guard. Capture
      // phase so CodeMirror's own handler never sees the event. The transaction filter above
      // (pasteGuard) catches what never raises one of these.
      const block = (e) => {
        e.preventDefault();
        e.stopPropagation();
        post({ type: 'pasteBlocked' });
      };
      view.dom.addEventListener('paste', block, true);
      view.dom.addEventListener('drop', block, true);
      // A paste the browser announces only through beforeinput (no paste event first).
      view.dom.addEventListener(
        'beforeinput',
        (e) => {
          const t = e.inputType || '';
          if (t === 'insertFromPaste' || t === 'insertFromPasteAsQuotation' || t === 'insertFromDrop') {
            block(e);
          }
        },
        true,
      );
    }

    // ── RN → page API ───────────────────────────────────────────────────────────────────────
    window.__cm = {
      setValue(next) {
        if (next === view.state.doc.toString()) return;
        view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: next } });
      },
      /**
       * Splice text in at the caret (the symbol bar) and leave the caret after it.
       *
       * \`userEvent: 'input.type'\` is what makes a symbol-bar \`(\` behave like a typed \`(\`:
       * autoPairs only acts on typing, so without it the bar inserted a bare opener and no
       * closer. It is honest — this IS the student entering a character, just from an on-screen
       * key — and it also gets the bar's keys grouped into undo the way typing is. The
       * step-over rule comes along with it: tapping \`)\` when a \`)\` already sits at the caret
       * moves past it instead of doubling it, same as typing that character.
       */
      insert(text) {
        const sel = view.state.selection.main;
        view.dispatch({
          changes: { from: sel.from, to: sel.to, insert: text },
          selection: { anchor: sel.from + text.length },
          scrollIntoView: true,
          userEvent: 'input.type',
        });
        view.focus();
      },
      moveCaret(dir) {
        const sel = view.state.selection.main;
        const doc = view.state.doc;
        let pos = sel.head;
        if (dir === 'left') pos = Math.max(0, pos - 1);
        else if (dir === 'right') pos = Math.min(doc.length, pos + 1);
        else {
          const line = doc.lineAt(pos);
          const col = pos - line.from;
          const target = dir === 'up' ? line.number - 1 : line.number + 1;
          if (target < 1 || target > doc.lines) return;
          const next = doc.line(target);
          pos = Math.min(next.from + col, next.to);
        }
        view.dispatch({ selection: { anchor: pos }, scrollIntoView: true });
        view.focus();
      },
      setLanguage(id) {
        view.dispatch({ effects: langComp.reconfigure(langOf(id)) });
      },
      /** Put the caret on a 1-based line, select it and scroll it into view. Used by an error
       *  report's "jump to line N" — out-of-range numbers clamp instead of throwing, because the
       *  number comes from a compiler message about code that may since have changed. */
      goToLine(n) {
        const doc = view.state.doc;
        const target = Math.min(Math.max(1, Number(n) || 1), doc.lines);
        const line = doc.line(target);
        view.dispatch({
          selection: { anchor: line.from, head: line.to },
          scrollIntoView: true,
        });
        view.focus();
      },
      /** The device clipboard, read natively by RN (a page can't read it without a prompt) —
       *  what pasteGuard compares a typed run against. */
      setClipboard(text) {
        clipboardText = String(text || '').trim();
      },
      setReadOnly(ro) {
        view.dispatch({ effects: editableComp.reconfigure(EditorView.editable.of(!ro)) });
      },
      focus() {
        view.focus();
      },
      /** Drop focus, which is what actually retracts the soft keyboard for a WebView editor —
       *  RN's Keyboard.dismiss() only reaches native TextInputs, not this contenteditable.
       *  activeElement too: on Android the keyboard can stay up for whatever else in the page
       *  holds focus after the editor lets go. */
      blur() {
        view.contentDOM.blur();
        const active = document.activeElement;
        if (active && typeof active.blur === 'function') active.blur();
      },
    };

    post({ type: 'ready' });
  } catch (err) {
    post({ type: 'error', message: String((err && err.message) || err) });
  }
</script>
</body>
</html>`;
