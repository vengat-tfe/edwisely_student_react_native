// A markdown cell, rendered natively — the prototype's `PgMd` / `pgRichInline`.
import { StyleSheet, Text, View } from 'react-native';

import { FONTS, T } from '../theme';
import { mdBlocks, mdInline } from './mdParse';

const Inline = ({ text }: { text: string }): JSX.Element => (
  <>
    {mdInline(text).map((span, i) =>
      'b' in span ? (
        <Text key={i} style={styles.bold}>
          {span.b}
        </Text>
      ) : 'c' in span ? (
        <Text key={i} style={styles.code}>
          {span.c}
        </Text>
      ) : (
        <Text key={i}>{span.t}</Text>
      ),
    )}
  </>
);

export const Markdown = ({ src }: { src: string }): JSX.Element => {
  const blocks = mdBlocks(src);
  if (blocks.length === 0) {
    return <Text style={styles.empty}>Empty note. Tap to write.</Text>;
  }
  return (
    <View>
      {blocks.map((b, i) => {
        if (b.t === 'ul') {
          return (
            <View key={i} style={styles.list}>
              {b.items.map((it, j) => (
                <View key={j} style={styles.li}>
                  <Text style={styles.bullet}>•</Text>
                  <Text style={styles.p}>
                    <Inline text={it} />
                  </Text>
                </View>
              ))}
            </View>
          );
        }
        const style =
          b.t === 'h1' ? styles.h1 : b.t === 'h2' ? styles.h2 : b.t === 'h3' ? styles.h3 : styles.p;
        const spacing = b.t === 'p' ? styles.pSpace : i ? styles.hSpace : styles.hSpaceFirst;
        return (
          <Text key={i} style={[style, spacing]}>
            <Inline text={b.text} />
          </Text>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  // serif 26 / lineHeight 1.15 → 30
  h1: { fontFamily: FONTS.serif, fontSize: 26, lineHeight: 30, color: T.ink },
  h2: { fontFamily: FONTS.serif, fontSize: 21, lineHeight: 26, color: T.ink },
  h3: { fontFamily: FONTS.sansBold, fontSize: 14, lineHeight: 20, color: T.ink },
  // 14 / lineHeight 1.6 → 22
  p: { fontFamily: FONTS.sans, fontSize: 14, lineHeight: 22, color: T.ink },
  pSpace: { marginTop: 4, marginBottom: 4 },
  hSpace: { marginTop: 10, marginBottom: 4 },
  hSpaceFirst: { marginBottom: 4 },
  bold: { fontFamily: FONTS.sansBold },
  code: {
    fontFamily: FONTS.mono,
    fontSize: 12.5,
    backgroundColor: T.surfaceAlt,
    color: T.ink,
  },
  list: { marginTop: 4, marginBottom: 4 },
  li: { flexDirection: 'row', gap: 8, paddingLeft: 4 },
  bullet: { fontFamily: FONTS.sans, fontSize: 14, lineHeight: 22, color: T.muted },
  // The prototype italicises this placeholder. Inter has no italic file embedded (only
  // Instrument Serif does — @core/theme FONT_MAP), and `fontStyle: 'italic'` would make the OS
  // synthesise a slant that does not match. Colour alone carries it.
  empty: { fontFamily: FONTS.sans, fontSize: 13, lineHeight: 19, color: T.mutedSoft },
});
