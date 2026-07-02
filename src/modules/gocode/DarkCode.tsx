// Dark monospace code surface (the prototype's DarkCode). Editable multiline
// TextInput or read-only view, with a line-number gutter and window chrome.
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { NativeSyntheticEvent, TextInputSelectionChangeEventData } from 'react-native';

import { Touchable } from '@core/components';

import { EDITOR_KEYS } from './constants';
import { EDITOR, FONTS, T, TONE } from './theme';

export interface Selection {
  start: number;
  end: number;
}

export const DarkCodeEditor = ({
  code,
  readOnly = false,
  fileName = 'solution.txt',
  footer,
  selection,
  onChangeCode,
  onSelectionChange,
}: {
  code: string;
  readOnly?: boolean;
  fileName?: string;
  footer?: string;
  selection?: Selection;
  onChangeCode?: (v: string) => void;
  onSelectionChange?: (s: Selection) => void;
}): JSX.Element => {
  const lines = code.length ? code.split('\n') : [''];
  return (
    <View style={styles.wrap}>
      <View style={styles.chrome}>
        <View style={[styles.dot, { backgroundColor: EDITOR.dot1 }]} />
        <View style={[styles.dot, { backgroundColor: EDITOR.dot2 }]} />
        <View style={[styles.dot, { backgroundColor: EDITOR.dot3 }]} />
        <Text style={styles.fileName}>{fileName}</Text>
        {footer ? <Text style={styles.footer}>{footer}</Text> : null}
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.bodyRow}>
        <View style={styles.gutter}>
          {lines.map((_, i) => (
            <Text key={i} style={styles.lineNo}>
              {i + 1}
            </Text>
          ))}
        </View>
        {readOnly ? (
          <Text style={styles.codeText} selectable>
            {code}
          </Text>
        ) : (
          <TextInput
            value={code}
            onChangeText={onChangeCode}
            selection={selection}
            onSelectionChange={(e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) =>
              onSelectionChange?.(e.nativeEvent.selection)
            }
            multiline
            spellCheck={false}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            textAlignVertical="top"
            selectionColor={TONE.solid}
            // Anti-cheat (#13): hide the selection context menu (Cut/Copy/Paste).
            // Works on iOS, but is unreliable on Android multiline inputs — the real
            // paste block is the multi-char reject in EditorScreen.onChangeCode.
            contextMenuHidden
            style={[styles.codeText, styles.input]}
          />
        )}
      </ScrollView>
    </View>
  );
};

export const CodeToolbar = ({ onInsert }: { onInsert: (token: string) => void }): JSX.Element => (
  <ScrollView
    horizontal
    showsHorizontalScrollIndicator={false}
    contentContainerStyle={styles.toolbar}
    keyboardShouldPersistTaps="handled"
  >
    {EDITOR_KEYS.map((k) => (
      <Touchable
        key={k}
        accessibilityLabel={`Insert ${k === '\t' ? 'tab' : k}`}
        onPress={() => onInsert(k)}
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
    minHeight: 200,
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
  bodyRow: { flexDirection: 'row', minHeight: '100%' },
  gutter: { paddingVertical: 12, paddingHorizontal: 10, backgroundColor: EDITOR.gutter },
  lineNo: {
    fontFamily: FONTS.mono,
    fontSize: 12.5,
    lineHeight: 20,
    color: EDITOR.lineNo,
    textAlign: 'right',
  },
  codeText: { fontFamily: FONTS.mono, fontSize: 12.5, lineHeight: 20, color: EDITOR.text },
  input: { flex: 1, paddingVertical: 12, paddingHorizontal: 14 },
  toolbar: { flexDirection: 'row', gap: 6, paddingVertical: 4 },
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
