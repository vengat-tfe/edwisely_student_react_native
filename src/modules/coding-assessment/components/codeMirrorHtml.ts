// The page that runs inside the WebView: CodeMirror 6, themed to match the app's own editor.
//
// WHY CodeMirror and not the RN editor: `@rivascva/react-native-code-editor` (the current
// editor) is a transparent TextInput sitting on top of a syntax-highlighted text layer, so
// every caret/metrics mismatch between those two layers is visible — which is what the
// vendored patch and the UPRIGHT_SYNTAX_STYLE workaround in the test screen exist to fight.
// CodeMirror owns the document, the caret and the painting in ONE component, so that class of
// bug disappears; the cost is a WebView.
//
// ⚠️ LOADS FROM A CDN (esm.sh). That's fine for evaluating the editor, and NOT fine to ship:
// an exam runs on whatever network the student has, and an offline device would get an empty
// editor. The production route is the one `@core/components` RichTextEditor already takes for
// Froala — vendor the bundle as a `.txt` asset (metro.config.js registers the extension) and
// inline it here, which also removes the CDN as an exam-time dependency.
//
// ⛔ EVERY VERSION IS PINNED EXACTLY, and `?deps=` forces the shared packages. Two reasons,
// both learned the hard way:
//
//  1. `codemirror@6` (a RANGE) resolves to **6.65.7**, which is a mis-published CodeMirror *5*
//     build and the highest 6.x on npm — the real CM6 meta-package line is 6.0.x. It exports
//     none of the CM6 API, so the page died on `EditorView.theme` with "Cannot read properties
//     of undefined". Never use a range for `codemirror`.
//  2. CodeMirror breaks if two copies of @codemirror/state meet. `?deps=` makes esm.sh build
//     every package against ONE state/view/language, so `codemirror`, the language packages and
//     the theme all import the identical module URLs.
//
// Bumping a version means re-checking BOTH: that the version is a real CM6 release, and that
// every import still lands on the same `state` build.

/** Editor languages this page understands (`c` is served by lang-cpp — CM6 has no separate C). */
export type CodeMirrorLanguage = 'python' | 'javascript' | 'java' | 'cpp' | 'c';

export interface CodeMirrorTheme {
  /** Editor background — the app's `T.editorBg`. */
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
}

export interface CodeMirrorHtmlOptions {
  value: string;
  language: CodeMirrorLanguage;
  theme: CodeMirrorTheme;
  fontSize: number;
  lineHeight: number;
  readOnly: boolean;
  /** false → paste and drop are cancelled in the page and reported to RN. */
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
  autocomplete: `${CDN}/@codemirror/autocomplete@6.20.3?deps=${SHARED}`,
} as const;

/**
 * Completion words for the languages whose CodeMirror package ships NO completion source.
 * `lang-python` and `lang-javascript` bring their own (which is why Python was the only
 * language suggesting anything); `lang-cpp` and `lang-java` are grammar-only — they give
 * highlighting and indentation, no autocomplete. These lists are what fills that gap.
 *
 * Keywords first, then the library calls a student actually reaches for in a coding test, so
 * the popup is useful rather than just grammatically complete. Space-separated to keep the
 * generated page small; split at runtime.
 */
const COMPLETION_WORDS: Record<'c' | 'cpp' | 'java', { keyword: string; api: string }> = {
  c: {
    keyword:
      'auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while',
    api: 'printf scanf sprintf snprintf sscanf puts putchar getchar gets fgets fputs malloc calloc realloc free memset memcpy memmove strlen strcpy strncpy strcmp strncmp strcat strstr strtok atoi atof abs fabs pow sqrt qsort exit fopen fclose fread fwrite fprintf fscanf NULL size_t FILE stdin stdout stderr include define',
  },
  cpp: {
    keyword:
      'alignas alignof and asm auto bool break case catch char char8_t char16_t char32_t class concept const consteval constexpr constinit const_cast continue co_await co_return co_yield decltype default delete do double dynamic_cast else enum explicit export extern false float for friend goto if inline int long mutable namespace new noexcept not nullptr operator or private protected public register reinterpret_cast requires return short signed sizeof static static_assert static_cast struct switch template this thread_local throw true try typedef typeid typename union unsigned using virtual void volatile wchar_t while',
    api: 'std cout cin cerr endl string vector map unordered_map set unordered_set multiset pair queue priority_queue stack deque array tuple push_back pop_back emplace_back push pop top front back begin end rbegin rend size empty clear insert erase find count sort reverse unique lower_bound upper_bound max min max_element min_element accumulate swap abs pow sqrt gcd to_string stoi stoll stod substr length resize first second make_pair getline printf scanf memset iostream vector algorithm',
  },
  java: {
    keyword:
      'abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try var void volatile while true false null record yield',
    api: 'String System out err println print printf Integer Long Double Boolean Character Math Object Arrays Collections List ArrayList LinkedList Map HashMap TreeMap Set HashSet TreeSet Queue Deque ArrayDeque Scanner BufferedReader InputStreamReader StringBuilder Exception RuntimeException IOException length size add get put remove contains containsKey keySet values equals hashCode toString valueOf parseInt parseLong parseDouble charAt substring indexOf split trim toLowerCase toUpperCase append sort nextInt nextLine nextDouble hasNext main args static void',
  },
};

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
      { EditorView, basicSetup },
      { Compartment, EditorState },
      { python },
      { cpp },
      { java },
      { javascript },
      { oneDark },
      { completeFromList, completeAnyWord },
    ] = await Promise.all([
      import('${M.core}'),
      import('${M.state}'),
      import('${M.python}'),
      import('${M.cpp}'),
      import('${M.java}'),
      import('${M.javascript}'),
      import('${M.oneDark}'),
      import('${M.autocomplete}'),
    ]);
    // Fail LOUDLY on a bad resolve rather than dying later on \`undefined.theme\` — this is
    // exactly what the mis-published codemirror@6.65.7 did (see the note at the top).
    if (!EditorView || !EditorState || !basicSetup) {
      throw new Error('CodeMirror loaded but is missing its core exports (version skew?)');
    }

    const LANGS = { python, cpp, c: cpp, java, javascript };
    const WORDS = ${enc(COMPLETION_WORDS)};

    // Suggestions for C / C++ / Java. Python and JavaScript come with their own completion
    // source inside their language package — which is the whole reason Python was the only
    // language suggesting anything — so they're left exactly as they are.
    //
    // Two sources per language, both attached as language DATA so autocompletion (already in
    // basicSetup) picks them up for that language only:
    //   • the keyword/API list below, and
    //   • completeAnyWord — identifiers already present in the student's own buffer, so their
    //     own function and variable names complete too, which a fixed list can never do.
    const completionsFor = (id) => {
      const w = WORDS[id];
      if (!w) return [];
      const list = [
        ...w.keyword.split(' ').map((label) => ({ label, type: 'keyword' })),
        ...w.api.split(' ').map((label) => ({ label, type: 'function' })),
      ];
      return [{ autocomplete: completeFromList(list) }, { autocomplete: completeAnyWord }];
    };

    const langOf = (id) => {
      const support = (LANGS[id] || javascript)();
      const extra = completionsFor(id);
      // language.data.of is per-language, so switching language switches the word list with
      // it — C++ suggestions can't leak into a Java file.
      return extra.length > 0
        ? [support, ...extra.map((d) => support.language.data.of(d))]
        : support;
    };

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

    // ── Auto-closing brackets, done ourselves ───────────────────────────────────────────────
    // basicSetup DOES include CodeMirror's own closeBrackets, but it never fires under a phone
    // keyboard: it hooks the beforeinput/inputHandler path, and a soft keyboard delivers
    // characters through composition + DOM observation instead. So typing \`(\` produced no \`)\`.
    //
    // ✅ BOTH PLATFORMS by construction: this reacts to the TRANSACTION (the document actually
    // changed) rather than to a keyboard event, so it is identical whether the character came
    // from an Android IME, the iOS keyboard, a hardware keyboard or a paste. There is no
    // Platform branch here and there must not be one — a per-platform path is exactly how the
    // two would drift apart.
    //
    // It also can't double up with closeBrackets where that DOES fire (iOS hardware keyboard,
    // desktop): that extension inserts BOTH characters in one change, and the single-character
    // guard below skips any such transaction.
    const PAIRS = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '\`': '\`' };
    const CLOSERS = new Set([')', ']', '}', '"', "'", '\`']);
    const WORD = /[A-Za-z0-9_$]/;

    const autoPairs = EditorState.transactionFilter.of((tr) => {
      if (!tr.docChanged || !tr.isUserEvent('input.type')) return tr;

      // Exactly one inserted character, inserted (not replacing a selection).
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
      // it, so closing \`f(g(|))\` by typing \`))\` leaves \`f(g())\` and not \`f(g()))))\`.
      if (CLOSERS.has(ch) && next === ch) {
        return [tr, { changes: { from: pos, to: pos + 1 }, sequential: true }];
      }

      const close = PAIRS[ch];
      if (!close) return tr;
      // A quote straight after a word is an apostrophe (don't → don''t), not an opening quote.
      if (close === ch && WORD.test(doc.sliceString(Math.max(0, pos - 2), pos - 1))) return tr;
      // Don't wedge a closer in front of an identifier: \`(\` before \`foo\` is a wrap, not a pair.
      if (next && WORD.test(next)) return tr;

      // Caret stays BETWEEN the pair — set explicitly rather than relying on how CodeMirror maps
      // a selection across an insertion at its own position.
      return [
        tr,
        { changes: { from: pos, insert: close }, selection: { anchor: pos }, sequential: true },
      ];
    });

    const view = new EditorView({
      parent: document.getElementById('root'),
      state: EditorState.create({
        doc: ${enc(value)},
        extensions: [
          basicSetup,
          autoPairs,
          oneDark,
          appTheme,
          langComp.of(langOf(${enc(language)})),
          editableComp.of(EditorView.editable.of(${readOnly ? 'false' : 'true'})),
          EditorView.lineWrapping,
          // Report every document change back to RN. Cheap by design: the RN side writes it
          // into a ref (never state), so a keystroke costs no React render.
          EditorView.updateListener.of((u) => {
            if (u.docChanged) post({ type: 'change', value: u.state.doc.toString() });
          }),
        ],
      }),
    });

    const ALLOW_PASTE = ${allowPaste ? 'true' : 'false'};
    if (!ALLOW_PASTE) {
      // Anti-cheating parity with the RN editor's \`contextMenuHidden\` + paste guard. Capture
      // phase so CodeMirror's own handler never sees the event.
      const block = (e) => {
        e.preventDefault();
        e.stopPropagation();
        post({ type: 'pasteBlocked' });
      };
      view.dom.addEventListener('paste', block, true);
      view.dom.addEventListener('drop', block, true);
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
