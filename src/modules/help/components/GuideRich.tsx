// Rich — renders the **bold** / *italic* / `code` subset of a guide's Inline
// strings as RN <Text> spans (parallel to the web inline.tsx). No HTML.
import { StyleSheet, Text, type TextStyle } from 'react-native';

import { FONTS, T } from '../theme';

const TOKEN = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;

interface RichProps {
  text: string;
  /** Base style for plain spans (color/size come from the caller). */
  style?: TextStyle | TextStyle[];
}

export const Rich = ({ text, style }: RichProps): JSX.Element => {
  const parts = text.split(TOKEN).filter((p) => p.length > 0);
  return (
    <Text style={style}>
      {parts.map((p, i) => {
        if (p.startsWith('**') && p.endsWith('**')) {
          return (
            <Text key={i} style={styles.bold}>
              {p.slice(2, -2)}
            </Text>
          );
        }
        if (p.startsWith('`') && p.endsWith('`')) {
          return (
            <Text key={i} style={styles.code}>
              {p.slice(1, -1)}
            </Text>
          );
        }
        if (p.startsWith('*') && p.endsWith('*')) {
          return (
            <Text key={i} style={styles.italic}>
              {p.slice(1, -1)}
            </Text>
          );
        }
        return <Text key={i}>{p}</Text>;
      })}
    </Text>
  );
};

const styles = StyleSheet.create({
  bold: { fontFamily: FONTS.sansSemibold, color: T.ink },
  italic: { fontFamily: FONTS.sans, fontStyle: 'italic' },
  code: {
    fontFamily: FONTS.mono,
    fontSize: 12.5,
    color: T.ink2,
    backgroundColor: T.chip,
  },
});
