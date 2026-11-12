// The symbol keys above the keyboard — the prototype's `keys` strip on the editor.
//
// Why not `@core/components` SymbolBar: that one is a two-state, 8-tile × 4-symbol grid designed
// for the coding-assessment / gocode layout. This prototype specifies a flat, scrollable row of
// eleven keys in a fixed order, so transcribing it is the 1:1 rule for a prototype-driven module
// (CONVENTIONS → "Prototype-driven modules"). It stays local; nothing else should reuse it.
//
// Keys that wrap (brackets, quotes) insert the pair and leave the caret INSIDE it.
import { ScrollView, StyleSheet, Text } from 'react-native';

import { Touchable } from '@core/components';

import { FONTS, T } from './theme';

interface Key {
  label: string;
  /** What gets inserted. `indent` means "this language's indent width in spaces". */
  text: string | 'indent';
  /** Characters to step the caret back by after inserting (1 for a pair). */
  back: number;
}

const KEYS: Key[] = [
  { label: 'Tab', text: 'indent', back: 0 },
  { label: '( )', text: '()', back: 1 },
  { label: '{ }', text: '{}', back: 1 },
  { label: '[ ]', text: '[]', back: 1 },
  { label: '" "', text: '""', back: 1 },
  { label: ':', text: ':', back: 0 },
  { label: ';', text: ';', back: 0 },
  { label: '=', text: '=', back: 0 },
  { label: '<', text: '<', back: 0 },
  { label: '>', text: '>', back: 0 },
  { label: '#', text: '#', back: 0 },
];

export const SymbolStrip = ({
  indent,
  onInsert,
}: {
  indent: number;
  /** Receives the text to splice in at the caret. */
  onInsert: (text: string) => void;
}): JSX.Element => (
  <ScrollView
    horizontal
    showsHorizontalScrollIndicator={false}
    keyboardShouldPersistTaps="always"
    style={styles.strip}
    contentContainerStyle={styles.content}
  >
    {KEYS.map((k) => (
      <Touchable
        key={k.label}
        accessibilityLabel={`Insert ${k.label}`}
        onPress={() => onInsert(k.text === 'indent' ? ' '.repeat(indent) : k.text)}
        style={styles.key}
      >
        <Text style={styles.keyText}>{k.label}</Text>
      </Touchable>
    ))}
  </ScrollView>
);

const styles = StyleSheet.create({
  // padding 9px 14px 0
  strip: { flexShrink: 0, flexGrow: 0, paddingTop: 9, paddingHorizontal: 14 },
  content: { gap: 6 },
  key: {
    flexShrink: 0,
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 8,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
  },
  keyText: { fontFamily: FONTS.mono, fontSize: 12, color: T.muted },
});
