// Dark monospace code surface (the prototype's DarkCode).
//
// EDITABLE (GC_037) — the EXACT editor the coding-assessment test screen uses:
// `@rivascva/react-native-code-editor`, a transparent-text TextInput over a
// react-syntax-highlighter layer, both fed by ONE piece of state inside the library. That
// single state is the whole point: goCode's own editor drove the input from a prop, so a
// keystroke had to travel native text → onChange → Redux → parent render → child render
// before the colouring caught up, and the caret visibly ran ahead of the glyphs. Anything
// that re-renders this component per keystroke brings that back — see `EditorScreen`'s
// `liveCodeRef`, which keeps typing out of Redux exactly as `CodingAssessmentTestScreen` does.
//
// Three props here are edwisely patches on that library (patches/@rivascva+…+1.2.2.patch):
//   • `value`            — replace the text without a remount (template / switch / Reset /
//                          toolbar insert). Applied only when it differs from what the
//                          editor holds, so echoing back `onChange` costs nothing.
//   • `selection`        — transiently controlled caret, for the symbol toolbar.
//   • `onSelectionChange`— report the caret so the toolbar can splice a token at it.
// Without them the library is uncontrolled and the Tab / {} / [] / () / ← → ↑ bar has
// nowhere to write or read.
//
// READ-ONLY ("My code" / a reference solution) keeps this module's own rendering: a coloured
// <Text> per logical line inside a ScrollView, with the wrap-aware line-number gutter
// (GC_031 — one number per LOGICAL line, positioned from the measured height of each line,
// so a soft-wrapped line still gets exactly one number). Nothing types there, so there is no
// caret to chase, and the text stays selectable.
import { useMemo, useState, type ComponentProps, type ReactNode, type RefObject } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { LayoutChangeEvent, TextStyle } from 'react-native';
import Highlighter from 'react-syntax-highlighter';
import CodeEditor, { CodeEditorSyntaxStyles } from '@rivascva/react-native-code-editor';

import { Touchable } from '@core/components';

import { EDITOR_KEYS } from './constants';
import { EDITOR, FONTS, T } from './theme';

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

/**
 * The stylesheet handed to the LIBRARY editor. Same rules as above, but its highlighter reads
 * `stylesheet.hljs.color` as the base text colour (and would paint atomOneDark's own
 * background), so that entry carries GoCode's editor ink and nothing else.
 */
const EDITOR_SYNTAX = {
  ...SYNTAX_COLORS,
  hljs: { color: EDITOR.text },
} as unknown as typeof CodeEditorSyntaxStyles;

/**
 * Editor metrics. `inputLineHeight` and `highlighterLineHeight` MUST match: the input is
 * transparent and sits on top of the highlighted text, so any difference shows up as a caret
 * that drifts away from the glyphs (this is what those two props exist for). Colours keep
 * GoCode's dark panel — only the editing surface came from the other module, not its look.
 */
const EDITOR_STYLE = {
  fontFamily: FONTS.mono,
  fontSize: 12.5,
  inputLineHeight: LINE_H,
  highlighterLineHeight: LINE_H,
  padding: PAD_V,
  backgroundColor: EDITOR.bg,
  lineNumbersColor: EDITOR.lineNo,
  lineNumbersBackgroundColor: EDITOR.gutter,
  // '100%' (not a measured height) so Yoga resizes it in the same native layout pass as the
  // keyboard-driven padding above it — a React round trip lags a frame and flashes a gap.
  height: '100%',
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
  selection,
  inputRef,
  onChangeCode,
  onSelectionChange,
  onPasteBlocked,
}: {
  code: string;
  /** highlight.js language id (see `highlightLanguage`) — drives the token colours. */
  language: string;
  readOnly?: boolean;
  // GC_023 — freeze typing while a run/submit is in flight WITHOUT swapping to the
  // read-only static render (which would flicker the layout for a 1–2s request).
  locked?: boolean;
  selection?: Selection;
  /** The library forwards its underlying TextInput here. */
  inputRef?: RefObject<TextInput | null>;
  onChangeCode?: (v: string) => void;
  onSelectionChange?: (s: Selection) => void;
  /** Fired when the editor rejects a multi-character insert (a paste). */
  onPasteBlocked?: () => void;
}): JSX.Element => {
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

  // EDITABLE — the coding-assessment editor, inside GoCode's own panel. Everything around it
  // (panel, symbol bar, header, action bar) is unchanged; only the editing surface is theirs.
  return (
    <View style={styles.wrap}>
      <CodeEditor
        ref={inputRef}
        // The library types this as its own union of hljs language names; ours is the same
        // id resolved at runtime by `highlightLanguage` (which falls back to 'plaintext').
        language={language as ComponentProps<typeof CodeEditor>['language']}
        syntaxStyle={EDITOR_SYNTAX}
        showLineNumbers
        // Seeds the very first mount; every LATER change comes through `value` (patched), so
        // a template / language switch / Reset / toolbar insert never remounts the editor
        // and never loses focus or the caret.
        initialValue={code}
        value={code}
        // Transiently controlled: set for one render by the toolbar, undefined while typing.
        selection={selection}
        onSelectionChange={onSelectionChange}
        onChange={onChangeCode}
        // GC_023 — no edits while a run/submit is in flight.
        readOnly={locked}
        // The editor must not steal focus when the screen opens (the library defaults to true).
        autoFocus={false}
        // Anti-cheat (#13): no Cut/Copy/Paste bubble, and reject any change that inserts more
        // than one character at once — the library's own guard, the same one the
        // coding-assessment test screen relies on.
        contextMenuHidden
        onPasteBlocked={onPasteBlocked}
        style={EDITOR_STYLE}
      />
    </View>
  );
};

export const CodeToolbar = ({
  onKey,
  disabled = false,
}: {
  onKey: (token: string) => void;
  // GC_023 — dim + block the whole symbol bar while a run/submit is in flight.
  disabled?: boolean;
}): JSX.Element => (
  <ScrollView
    horizontal
    showsHorizontalScrollIndicator={false}
    contentContainerStyle={styles.toolbar}
    scrollEnabled={!disabled}
    // GC_016 — tapping a symbol must NOT dismiss the keyboard.
    keyboardShouldPersistTaps="always"
    style={disabled ? styles.toolbarDisabled : undefined}
  >
    {EDITOR_KEYS.map((k) => (
      <Touchable
        key={k}
        accessibilityLabel={`Insert ${k === '\t' ? 'tab' : k}`}
        disabled={disabled}
        onPress={() => onKey(k)}
        style={styles.key}
      >
        <Text style={styles.keyText}>{k === '\t' ? 'Tab' : k}</Text>
      </Touchable>
    ))}
  </ScrollView>
);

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
  toolbar: { flexDirection: 'row', gap: 6, paddingVertical: 4 },
  toolbarDisabled: { opacity: 0.45 },
  // Light surfaceAlt keys (prototype) — the previous dark chrome made the strip
  // below the editor look like a second panel (#11).
  key: {
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 8,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
  },
  keyText: { fontFamily: FONTS.mono, fontSize: 12, color: T.muted },
});
