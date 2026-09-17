// Symbol keys for a code editor, sitting directly above the keyboard.
//
// A phone keyboard hides the characters code is made of, so this is the strip LeetCode-style
// editors put between the keyboard and the app. Two states, and the SWAP is the whole idea:
//
//   groups   Tab │ # $ │ \ @ │ & │ │ + - │ ' " │ { } │ ( ) │ . : │ ⌄    ← default
//                  ^ %   ~ _   ? !   * /   ` =   [ ]   < >   ; ,
//   one group      {   │   }   │   [   │   ]   │   ×                    ← after a tap
//
// Every symbol is two taps away and nothing scrolls out of sight: the group row packs 32
// symbols into 8 tiles, so it fits the width instead of running under the controls. Keys are
// flex-sized with `minWidth: 0`, so a narrow screen shrinks them rather than pushing the
// controls off the edge.
//
// Theme-agnostic (same contract as RichHtml/RichTextEditor): the palette is passed IN, so a
// prototype-driven module keeps its own exact colours instead of inheriting another module's.
//
// Render it only while the keyboard is up — with the keyboard down there is nothing to type
// into and the strip just eats height.
//
// Performance: the key sets are module-level constants and the component is memoized, so an
// unrelated parent re-render (a countdown tick) never rebuilds it. The state swap is a
// LayoutAnimation, so the height change is animated by the native layout pass with nothing
// running per-frame on the JS thread. Keep `onKey`/`onMoveCaret` identity-stable in the caller
// for the memo to hold.
import { memo, useState } from 'react';
import { LayoutAnimation, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Touchable } from './Touchable';

export interface SymbolBarColors {
  /** Bar background + the controls' fill. */
  surface: string;
  /** Key fill. */
  surfaceAlt: string;
  /** Key + bar borders. */
  line: string;
  /** Symbol glyphs. */
  ink: string;
  /** Group previews, control icons, the Tab label. */
  muted: string;
}

export interface SymbolBarFonts {
  /** Monospace family for the symbols themselves. */
  mono: string;
  /** Sans family for the "Tab" word. */
  label: string;
}

const DEFAULT_FONTS: SymbolBarFonts = {
  mono: 'JetBrainsMono_400Regular',
  label: 'Inter_600SemiBold',
};

/**
 * Eight groups of four. Order within a group is the 2×2 reading order shown on the tile:
 * top-left, top-right, bottom-left, bottom-right.
 */
const GROUPS: readonly (readonly string[])[] = [
  ['#', '$', '^', '%'],
  ['\\', '@', '~', '_'],
  ['&', '|', '?', '!'],
  ['+', '-', '*', '/'],
  ["'", '"', '`', '='],
  ['{', '}', '[', ']'],
  ['(', ')', '<', '>'],
  ['.', ':', ';', ','],
];

/** Caret keys, offered as a 9th tile only when the caller can move the caret. */
const ARROWS = ['←', '→', '↑', '↓'] as const;
export type CaretDirection = (typeof ARROWS)[number];

const TAB = '\t';

const Glyph = ({
  d,
  color,
  size = 15,
}: {
  d: string;
  color: string;
  size?: number;
}): JSX.Element => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d={d} stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const SymbolBar = memo(function SymbolBar({
  colors,
  fonts = DEFAULT_FONTS,
  onKey,
  onHideKeyboard,
  onMoveCaret,
}: {
  colors: SymbolBarColors;
  fonts?: SymbolBarFonts;
  /** Insert this text at the caret. */
  onKey: (token: string) => void;
  onHideKeyboard: () => void;
  /** Provide to add an arrow-keys tile (an editor that can move its own caret). */
  onMoveCaret?: (dir: CaretDirection) => void;
}) {
  // null = the group row; a number = that group's keys, spread individually. `-1` = arrows.
  const [open, setOpen] = useState<number | null>(null);
  // Animate the swap on the native side — smooth, and nothing per-frame on the JS thread
  // while the student is mid-typing.
  const swapTo = (next: number | null): void => {
    LayoutAnimation.easeInEaseOut();
    setOpen(next);
  };

  const bar = [styles.bar, { backgroundColor: colors.surface, borderTopColor: colors.line }];
  const keyStyle = [
    styles.key,
    styles.keyWide,
    { backgroundColor: colors.surfaceAlt, borderColor: colors.line },
  ];
  const ctrlStyle = [styles.ctrl, { backgroundColor: colors.surface, borderColor: colors.line }];

  if (open !== null) {
    const keys: readonly string[] = open === -1 ? ARROWS : (GROUPS[open] ?? []);
    return (
      <View style={bar}>
        <View style={styles.row}>
          {keys.map((s) => (
            <Touchable
              key={s}
              accessibilityLabel={open === -1 ? `Move caret ${s}` : `Insert ${s}`}
              onPress={() => (open === -1 ? onMoveCaret?.(s as CaretDirection) : onKey(s))}
              style={keyStyle}
            >
              <Text style={[styles.keyTx, { fontFamily: fonts.mono, color: colors.ink }]}>{s}</Text>
            </Touchable>
          ))}
          <Touchable
            accessibilityLabel="Back to symbol groups"
            onPress={() => swapTo(null)}
            style={ctrlStyle}
          >
            <Glyph d="M6 6l12 12M18 6L6 18" color={colors.muted} size={14} />
          </Touchable>
        </View>
      </View>
    );
  }

  return (
    <View style={bar}>
      <View style={styles.row}>
        <Touchable accessibilityLabel="Insert tab" onPress={() => onKey(TAB)} style={ctrlStyle}>
          <Text style={[styles.tabTx, { fontFamily: fonts.label, color: colors.muted }]}>Tab</Text>
        </Touchable>
        {GROUPS.map((g, i) => (
          <Touchable
            key={i}
            accessibilityLabel={`Symbols ${g.join(' ')}`}
            onPress={() => swapTo(i)}
            style={keyStyle}
          >
            {/* The tile PREVIEWS its four symbols in a 2×2 — the same reading order the
                expanded row then uses, so the eye can find a symbol before tapping. */}
            <Text style={[styles.tileTx, { fontFamily: fonts.mono, color: colors.muted }]}>
              {g[0] + ' ' + g[1]}
            </Text>
            <Text style={[styles.tileTx, { fontFamily: fonts.mono, color: colors.muted }]}>
              {g[2] + ' ' + g[3]}
            </Text>
          </Touchable>
        ))}
        {onMoveCaret ? (
          <Touchable
            accessibilityLabel="Move the caret"
            onPress={() => swapTo(-1)}
            style={keyStyle}
          >
            <Text style={[styles.tileTx, { fontFamily: fonts.mono, color: colors.muted }]}>
              {ARROWS[0] + ' ' + ARROWS[1]}
            </Text>
            <Text style={[styles.tileTx, { fontFamily: fonts.mono, color: colors.muted }]}>
              {ARROWS[2] + ' ' + ARROWS[3]}
            </Text>
          </Touchable>
        ) : null}
        <Touchable accessibilityLabel="Hide keyboard" onPress={onHideKeyboard} style={ctrlStyle}>
          <Glyph d="M6 9l6 6 6-6" color={colors.muted} />
        </Touchable>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  // Reads as one piece with whatever sits above it: hairline separator, no shadow.
  bar: { borderTopWidth: 1, paddingHorizontal: 6, paddingTop: 6, paddingBottom: 6 },
  // No ScrollView: every key is flex-sized to fit the width, so nothing can end up hidden
  // behind the controls.
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  key: {
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Keys share the row evenly; minWidth 0 lets them shrink below their content on a narrow
  // screen rather than pushing the controls off the edge.
  keyWide: { flex: 1, minWidth: 0 },
  keyTx: { fontSize: 15 },
  // Two stacked lines inside a group tile — small, since four glyphs share one key's width.
  tileTx: { fontSize: 9.5, lineHeight: 12 },
  // Fixed-width controls (Tab, hide-keyboard, back) so the flexible keys divide what's left.
  ctrl: {
    width: 36,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabTx: { fontSize: 11 },
});
