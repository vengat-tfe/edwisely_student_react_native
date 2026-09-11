// Dark monospace code surface (the prototype's DarkCode).
//
// EDITABLE (GC_043) — the shared `CodeMirrorEditor` from @core/components: CodeMirror 6 inside a
// WebView, the same editor the coding-assessment test screen uses. It replaced
// `@rivascva/react-native-code-editor`, whose transparent-TextInput-over-highlighted-Text design
// meant the caret and the glyphs were laid out by two different engines and drifted apart. Here
// the editor owns document, caret and painting together, so none of that bookkeeping — the
// mirrored text, the transient `selection`, the vendored patch — is needed any more.
//
// The editor is driven IMPERATIVELY through `editorRef` (setValue / insert / moveCaret): the
// document lives inside the page, so the symbol bar splices there rather than in RN state.
//
// READ-ONLY ("My code" / a reference solution) keeps this module's own rendering: a coloured
// <Text> per logical line inside a ScrollView, with the wrap-aware line-number gutter
// (GC_031 — one number per LOGICAL line, positioned from the measured height of each line, so a
// soft-wrapped line still gets exactly one number). Nothing types there, so there is no caret to
// chase, the text stays selectable, and it costs no WebView — which matters because a reference
// solution can appear in a list.
import { useEffect, useMemo, useState, type ReactNode, type RefObject } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { LayoutChangeEvent, TextStyle } from 'react-native';
import Highlighter from 'react-syntax-highlighter';
import { CodeEditorSyntaxStyles } from '@rivascva/react-native-code-editor';

import {
  CodeMirrorEditor,
  type CodeMirrorEditorHandle,
  type CodeMirrorLanguage,
  type CodeMirrorTheme,
} from '@core/components';

import { EDITOR, FONTS, TONE } from './theme';

export interface Selection {
  start: number;
  end: number;
}

const PAD_V = 12;
const PAD_H = 14;
const LINE_H = 20;
const GUTTER_W = 44;

// hast node as react-syntax-highlighter hands it to a custom renderer.
interface HastNode {
  children?: HastNode[];
  properties?: { className?: string[] };
  value?: string;
}

/**
 * Token class → colour ONLY. Everything else in the web stylesheet is dropped: `display`,
 * `overflowX`, `background` and the `em`-unit padding are not React Native styles, and
 * `fontStyle`/`fontWeight` would change the glyph metrics away from the input above (see
 * the header note). The `hljs` root entry is emptied so the wrapper Views get a clean
 * style object and the editor keeps GoCode's own surface colour.
 */
const SYNTAX_COLORS: Record<string, TextStyle> = Object.fromEntries(
  Object.entries(CodeEditorSyntaxStyles.atomOneDark as Record<string, { color?: string }>).map(
    ([cls, style]) => [cls, cls === 'hljs' || !style?.color ? {} : { color: style.color }],
  ),
);

/** GoCode's editor palette, handed to the shared (theme-agnostic) CodeMirror component. */
const EDITOR_THEME: CodeMirrorTheme = {
  background: EDITOR.bg,
  text: EDITOR.text,
  gutter: EDITOR.gutter,
  lineNumber: EDITOR.lineNo,
  caret: EDITOR.text,
  selection: 'rgba(124,92,255,0.32)',
  muted: EDITOR.label,
  accent: TONE.solid,
};

const EDITOR_FONTS = { mono: FONTS.mono, sans: FONTS.sans, sansSemiBold: FONTS.sansSemibold };

/**
 * highlight.js id → CodeMirror language. The page loads five language packages; GoCode offers
 * more (Go, Rust, Kotlin…), and those fall back to `javascript`, whose C-family grammar colours
 * braces/strings/comments sensibly rather than leaving the code flat. The READ-ONLY renderer
 * below still highlights every language properly via react-syntax-highlighter.
 */
const CM_LANGUAGE: Record<string, CodeMirrorLanguage> = {
  python: 'python',
  javascript: 'javascript',
  typescript: 'javascript',
  java: 'java',
  cpp: 'cpp',
  c: 'c',
};

/** hast → nested <Text>. Newlines are stripped: each logical line is its own block. */
const renderTokens = (nodes: HastNode[], key: string): ReactNode[] =>
  nodes.map((node, i) => {
    if (node.children?.length) {
      return (
        <Text
          key={`${key}.${i}`}
          style={(node.properties?.className ?? []).map((c) => SYNTAX_COLORS[c])}
        >
          {renderTokens(node.children, `${key}.${i}`)}
        </Text>
      );
    }
    return (node.value ?? '').replace(/\n/gu, '');
  });

export const DarkCodeEditor = ({
  code,
  language,
  readOnly = false,
  locked = false,
  editorRef,
  onChangeCode,
  onPasteBlocked,
}: {
  code: string;
  /** highlight.js language id (see `highlightLanguage`) — drives the token colours. */
  language: string;
  readOnly?: boolean;
  // GC_023 — freeze typing while a run/submit is in flight WITHOUT swapping to the
  // read-only static render (which would flicker the layout for a 1–2s request).
  locked?: boolean;
  /** Imperative handle onto the editor — setValue / insert / moveCaret (EDITABLE only). */
  editorRef?: RefObject<CodeMirrorEditorHandle | null>;
  onChangeCode?: (v: string) => void;
  /** Fired when the editor rejects a multi-character insert (a paste). */
  onPasteBlocked?: () => void;
}): JSX.Element => {
  // GC_043 — the editor is seeded ONCE (initialValue) and owns its document from then on, so a
  // NEW `code` has to be pushed in. This is what makes a language switch show that language's
  // template / saved draft: `code` changes, the editor is told. Without it the page kept
  // whatever it was first mounted with, and switching language appeared to do nothing.
  // setValue is a no-op inside the page when the text already matches, so the first mount and
  // any flush that wrote this very value cost nothing.
  useEffect(() => {
    if (!readOnly) editorRef?.current?.setValue(code);
  }, [code, readOnly, editorRef]);

  const [viewportH, setViewportH] = useState(0);
  // Measured pixel height of each logical line (accounts for soft-wrapping) — READ-ONLY only.
  const [heights, setHeights] = useState<number[]>([]);

  const lines = useMemo(() => (code.length ? code.split('\n') : ['']), [code]);

  // Top offset of each logical line within the text body (cumulative measured heights).
  const tops = useMemo(() => {
    const out: number[] = [];
    let acc = 0;
    for (let i = 0; i < lines.length; i++) {
      out.push(acc);
      acc += heights[i] ?? LINE_H;
    }
    return out;
  }, [lines, heights]);

  const setLineHeight = (i: number, h: number): void => {
    setHeights((prev) => {
      if (prev[i] === h) return prev;
      const next = prev.slice(0, lines.length);
      next[i] = h;
      return next;
    });
  };

  // One number per LOGICAL line, positioned at that line's measured top (GC_031).
  const gutterNumbers = lines.map((_, i) => (
    <Text key={i} style={[styles.lineNo, { top: PAD_V + (tops[i] ?? 0) }]}>
      {i + 1}
    </Text>
  ));

  // The coloured code layer: one <Text> per logical line, same width and font as the input,
  // measured with onLayout so each line's wrapped height feeds the gutter (GC_031/GC_036).
  // Built inside the highlighter's renderer so a row's tokens and its line number come from
  // the same pass; a line the highlighter didn't produce falls back to its plain text.
  const codeLayer = (
    <Highlighter
      language={language}
      style={SYNTAX_COLORS}
      customStyle={{}}
      PreTag={View}
      CodeTag={View}
      renderer={({ rows }: { rows: HastNode[] }) => (
        <>
          {lines.map((ln, i) => {
            const row = rows[i];
            return (
              <Text
                key={i}
                style={styles.codeText}
                selectable={readOnly}
                onLayout={(e: LayoutChangeEvent) => setLineHeight(i, e.nativeEvent.layout.height)}
              >
                {/* A blank line still needs a glyph's height, hence the space. */}
                {ln.length === 0 ? ' ' : row ? renderTokens([row], `l${i}`) : ln}
              </Text>
            );
          })}
        </>
      )}
    >
      {code}
    </Highlighter>
  );

  // READ-ONLY — static content, so keep the simple outer ScrollView (gutter scrolls in
  // lockstep for free). No typing means no wrap and no iOS auto-scroll flicker here.
  if (readOnly) {
    return (
      <View style={styles.wrap}>
        <ScrollView
          style={{ flex: 1 }}
          onLayout={(e: LayoutChangeEvent) => setViewportH(e.nativeEvent.layout.height)}
          contentContainerStyle={[styles.bodyRow, { minHeight: viewportH || 200 }]}
        >
          <View style={styles.gutter}>{gutterNumbers}</View>
          <View style={styles.codeCol}>
            <View style={styles.readBody}>{codeLayer}</View>
          </View>
        </ScrollView>
      </View>
    );
  }

  // EDITABLE — the shared CodeMirror editor, inside GoCode's own panel. Everything around it
  // (panel, symbol bar, header, action bar) is unchanged; only the editing surface is shared.
  return (
    <View style={styles.wrap}>
      <CodeMirrorEditor
        ref={editorRef}
        // Seeds the document once. Every later change (template, language switch, Reset, a
        // symbol-bar token) is pushed through `editorRef`, so the page is never rebuilt and the
        // caret and focus survive.
        initialValue={code}
        language={CM_LANGUAGE[language] ?? 'javascript'}
        theme={EDITOR_THEME}
        fonts={EDITOR_FONTS}
        // GC_023 — no edits while a run/submit is in flight.
        readOnly={locked}
        // Anti-cheat (#13): the page cancels paste/drop and reports it back.
        allowPaste={false}
        fontSize={12.5}
        lineHeight={LINE_H}
        onChange={onChangeCode ?? (() => {})}
        onPasteBlocked={onPasteBlocked}
      />
    </View>
  );
};

// GC_042 — the always-visible `CodeToolbar` that used to live here is gone: the Editor now uses
// the shared `SymbolBar` from @core/components (keyboard-gated, symbols grouped into two-tap
// tiles, with the ← → ↑ ↓ caret keys as their own tile), the same strip the coding-assessment
// test screen shows.

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    // Low so the editor can shrink when the keyboard resizes the window on Android
    // (a tall minHeight pushed the symbol bar off-screen — GC_016).
    minHeight: 120,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: EDITOR.border,
    backgroundColor: EDITOR.bg,
  },
  // Below here: the READ-ONLY view only (the editable surface is the library's own layout).
  bodyRow: { flexDirection: 'row' },
  gutter: { width: GUTTER_W, backgroundColor: EDITOR.gutter },
  lineNo: {
    position: 'absolute',
    right: 10,
    fontFamily: FONTS.mono,
    fontSize: 12.5,
    lineHeight: LINE_H,
    color: EDITOR.lineNo,
    textAlign: 'right',
  },
  // GC_017 — minWidth:0 lets the column shrink to its container so a long unbroken line
  // wraps to the next row instead of pushing the code (and the read-only "My code" view)
  // past its bounds on Android.
  codeCol: { flex: 1, minWidth: 0, position: 'relative' },
  codeText: { fontFamily: FONTS.mono, fontSize: 12.5, lineHeight: LINE_H, color: EDITOR.text },
  // Read-only coloured text grows with content inside the outer ScrollView.
  readBody: { flexGrow: 1, paddingVertical: PAD_V, paddingHorizontal: PAD_H },
});
