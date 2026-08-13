// Dark monospace code surface (the prototype's DarkCode). Editable multiline
// TextInput or read-only view, with a line-number gutter and window chrome.
//
// Line numbers (GC_031): faculty/students write long lines that soft-wrap. A wrapped
// line still occupies ONE logical line, so it gets ONE number, aligned to the top of
// the block — continuation rows stay blank. We can't get per-line offsets out of an
// editable TextInput, so an invisible mirror (one <Text> per logical line, same width
// and font as the input) is measured with onLayout; the cumulative heights give each
// number's y-offset.
//
// Scrolling (GC_019) — iOS flicker fix. The EDITABLE input scrolls ITSELF
// (scrollEnabled, the RN default) and the gutter is translated in lockstep from the
// input's own onScroll. The previous design put a `scrollEnabled={false}` input inside an
// outer ScrollView; on iOS, UIKit then auto-scrolled that outer ScrollView to "reveal the
// caret" and briefly landed at the top (y=0) on every soft-wrap — the flicker (Android's
// EditText doesn't do this, so Android was fine). A self-scrolling input has no outer view
// to yank and its native caret-follow doesn't jump. The READ-ONLY view is a plain <Text>
// (can't self-scroll), so it keeps the outer ScrollView — harmless, it never types/wraps.
import { useMemo, useRef, useState, type RefObject } from 'react';
import { Animated, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type {
  LayoutChangeEvent,
  NativeSyntheticEvent,
  TextInputScrollEventData,
  TextInputSelectionChangeEventData,
} from 'react-native';

import { Touchable } from '@core/components';

import { EDITOR_KEYS } from './constants';
import { EDITOR, FONTS, T, TONE } from './theme';

export interface Selection {
  start: number;
  end: number;
}

const PAD_V = 12;
const PAD_H = 14;
const LINE_H = 20;
const GUTTER_W = 44;

export const DarkCodeEditor = ({
  code,
  readOnly = false,
  locked = false,
  fileName = 'solution.txt',
  footer,
  selection,
  inputRef,
  onChangeCode,
  onSelectionChange,
}: {
  code: string;
  readOnly?: boolean;
  // GC_023 — freeze typing while a run/submit is in flight WITHOUT swapping to the
  // read-only static render (which would flicker the layout for a 1–2s request).
  locked?: boolean;
  fileName?: string;
  footer?: string;
  selection?: Selection;
  // GC_016 — a handle to the underlying TextInput so a rejected paste can be reverted
  // imperatively (setNativeProps), which stops the pasted text flashing on Android.
  inputRef?: RefObject<TextInput | null>;
  onChangeCode?: (v: string) => void;
  onSelectionChange?: (s: Selection) => void;
}): JSX.Element => {
  const [viewportH, setViewportH] = useState(0);
  // Measured pixel height of each logical line (accounts for soft-wrapping).
  const [heights, setHeights] = useState<number[]>([]);
  // The editable input's own scroll offset, driving the gutter translate (GC_031).
  const scrollY = useRef(new Animated.Value(0)).current;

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

  // Invisible measurement mirror: one <Text> per logical line, same width and font as the
  // code, so each line's wrapped height feeds the gutter (GC_031).
  const mirror = (
    <View style={styles.mirror} pointerEvents="none">
      {lines.map((ln, i) => (
        <Text
          key={i}
          style={styles.codeText}
          onLayout={(e: LayoutChangeEvent) => setLineHeight(i, e.nativeEvent.layout.height)}
        >
          {ln.length ? ln : ' '}
        </Text>
      ))}
    </View>
  );

  const chrome = (
    <View style={styles.chrome}>
      <View style={[styles.dot, { backgroundColor: EDITOR.dot1 }]} />
      <View style={[styles.dot, { backgroundColor: EDITOR.dot2 }]} />
      <View style={[styles.dot, { backgroundColor: EDITOR.dot3 }]} />
      <Text style={styles.fileName}>{fileName}</Text>
      {footer ? <Text style={styles.footer}>{footer}</Text> : null}
    </View>
  );

  // READ-ONLY — static content, so keep the simple outer ScrollView (gutter scrolls in
  // lockstep for free). No typing means no wrap and no iOS auto-scroll flicker here.
  if (readOnly) {
    return (
      <View style={styles.wrap}>
        {chrome}
        <ScrollView
          style={{ flex: 1 }}
          onLayout={(e: LayoutChangeEvent) => setViewportH(e.nativeEvent.layout.height)}
          contentContainerStyle={[styles.bodyRow, { minHeight: viewportH || 200 }]}
        >
          <View style={styles.gutter}>{gutterNumbers}</View>
          <View style={styles.codeCol}>
            <Text style={[styles.codeText, styles.readInput]} selectable>
              {code}
            </Text>
            {mirror}
          </View>
        </ScrollView>
      </View>
    );
  }

  // EDITABLE — the TextInput scrolls itself; the gutter is translated by the input's own
  // scroll offset so the numbers track the code without any outer ScrollView to jump.
  return (
    <View style={styles.wrap}>
      {chrome}
      <View style={[styles.bodyRow, styles.bodyFill]}>
        <View style={[styles.gutter, styles.gutterClip]}>
          <Animated.View style={{ transform: [{ translateY: Animated.multiply(scrollY, -1) }] }}>
            {gutterNumbers}
          </Animated.View>
        </View>
        <View style={styles.codeCol}>
          <TextInput
            ref={inputRef}
            value={code}
            onChangeText={onChangeCode}
            // Selection is CONTROLLED only transiently (toolbar token / arrow keys / reset);
            // `undefined` while typing so the native caret stands on its own.
            selection={selection}
            onSelectionChange={(e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) =>
              onSelectionChange?.(e.nativeEvent.selection)
            }
            multiline
            // GC_023 — no edits while a run/submit is in flight.
            editable={!locked}
            // Self-scroll (GC_019) — the input keeps its own caret visible natively; no outer
            // ScrollView for iOS to yank to the top on a soft-wrap. Gutter follows via onScroll.
            onScroll={(e: NativeSyntheticEvent<TextInputScrollEventData>) =>
              scrollY.setValue(e.nativeEvent.contentOffset.y)
            }
            spellCheck={false}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            // Anti-cheat (#13): tell Android's IME NOT to learn/autofill this field, which
            // also drops the keyboard's clipboard/paste SUGGESTION chip. NOTE: we deliberately
            // do NOT use `secureTextEntry` (the classic "strip clipboard" trick) — it masks the
            // code as •••• and forces the input single-line, breaking this multiline editor.
            // The keyboard's clipboard TOOLBAR button can't be removed by any field prop (it's
            // the keyboard's own UI); the real guarantee is the paste reject in EditorScreen.
            importantForAutofill="no"
            textAlignVertical="top"
            selectionColor={TONE.solid}
            // Anti-cheat (#13): hide the selection context menu (Cut/Copy/Paste). Works on
            // iOS, but is unreliable on Android multiline inputs — the real paste block is the
            // multi-char reject in EditorScreen.onChangeCode.
            contextMenuHidden
            style={[styles.codeText, styles.editInput]}
          />
          {mirror}
        </View>
      </View>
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
  chrome: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: EDITOR.border,
    backgroundColor: EDITOR.chrome,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  fileName: { marginLeft: 6, fontFamily: FONTS.mono, fontSize: 11, color: EDITOR.label },
  footer: {
    marginLeft: 'auto',
    fontFamily: FONTS.mono,
    fontSize: 10,
    color: EDITOR.label,
    letterSpacing: 0.4,
  },
  bodyRow: { flexDirection: 'row' },
  // Editable body fills the space below the chrome so the input has a bounded height to
  // scroll within (self-scroll needs a fixed frame, not a growing one).
  bodyFill: { flex: 1 },
  gutter: { width: GUTTER_W, backgroundColor: EDITOR.gutter },
  // Clip the translated numbers to the gutter viewport so they don't spill past the fold.
  gutterClip: { overflow: 'hidden' },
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
  // Editable input fills the code column and scrolls its own content.
  editInput: { flex: 1, paddingVertical: PAD_V, paddingHorizontal: PAD_H },
  // Read-only text grows with content inside the outer ScrollView.
  readInput: { flexGrow: 1, paddingVertical: PAD_V, paddingHorizontal: PAD_H },
  // Same box as the code text (top+sides), zero opacity — measured, never seen.
  mirror: { position: 'absolute', top: PAD_V, left: PAD_H, right: PAD_H, opacity: 0 },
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
