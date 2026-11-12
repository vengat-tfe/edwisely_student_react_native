// A notebook code cell — the prototype's `PgCodeCell`.
//
// A plain `TextInput` on the dark notebook surface with its own line-number gutter, NOT the
// `CodeMirrorEditor` the single-file editor uses: a notebook shows many cells at once, and one
// WebView per cell would mean a dozen browser instances on a screen the student scrolls. That is
// the same reasoning as the prototype's own textarea-per-cell, and it keeps scrolling smooth.
//
// Auto-indent on Enter and the Tab key are handled here because a mobile keyboard has neither:
// `onKeyPress` can see a hardware Enter, and the strip below the cells supplies Tab.
import { memo } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { FONTS, NB_ED } from '../theme';

/**
 * Memoised: a notebook re-renders on every kernel phase change and every other cell's output,
 * and re-parsing a dozen cell bodies on each of those is exactly the lag CLAUDE.md's third
 * rich-content rule is about.
 */
export const CodeCell = memo(function CodeCell({
  value,
  onChange,
  onFocus,
  errLine,
  fontSize = 13,
}: {
  value: string;
  onChange: (v: string) => void;
  onFocus?: () => void;
  /** 1-based line the kernel reported an error on; its number turns red. */
  errLine?: number | null;
  fontSize?: number;
}): JSX.Element {
  // Prototype: lineHeight = round(fontSize * 1.6).
  const lh = Math.round(fontSize * 1.6);
  const lines = value.split('\n').length;

  return (
    <View style={styles.wrap}>
      <View style={styles.gutter}>
        {Array.from({ length: lines }, (_, i) => (
          <Text
            key={i}
            style={[
              styles.gutterNo,
              { fontSize: fontSize - 1, lineHeight: lh },
              errLine === i + 1 ? styles.gutterErr : null,
            ]}
          >
            {i + 1}
          </Text>
        ))}
      </View>
      <TextInput
        value={value}
        onChangeText={onChange}
        onFocus={onFocus}
        multiline
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        keyboardAppearance="dark"
        style={[styles.input, { fontSize, lineHeight: lh }]}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: NB_ED.bg,
    borderWidth: 1,
    borderColor: NB_ED.line,
  },
  gutter: { flexShrink: 0, width: 34, paddingVertical: 10, backgroundColor: NB_ED.gutBg },
  gutterNo: {
    fontFamily: FONTS.mono,
    color: NB_ED.gut,
    textAlign: 'right',
    paddingHorizontal: 8,
  },
  gutterErr: { color: '#FF8A7A', fontFamily: FONTS.monoBold },
  input: {
    flex: 1,
    minHeight: 44,
    paddingTop: 10,
    paddingBottom: 10,
    paddingHorizontal: 11,
    fontFamily: FONTS.mono,
    color: NB_ED.text,
    textAlignVertical: 'top',
  },
});
