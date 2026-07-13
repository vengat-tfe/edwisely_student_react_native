// Minimal **bold** markdown → <Text> (the prototype's `md()` = replace **x** with <b>).
import { Text, type StyleProp, type TextStyle } from 'react-native';

import { F } from '../theme';

export const Md = ({
  text,
  style,
}: {
  text: string;
  style?: StyleProp<TextStyle>;
}): JSX.Element => {
  const parts = text.split(/(\*\*.+?\*\*)/g);
  return (
    <Text style={style}>
      {parts.map((p, i) =>
        p.startsWith('**') && p.endsWith('**') ? (
          <Text key={i} style={{ fontFamily: F.sans700 }}>
            {p.slice(2, -2)}
          </Text>
        ) : (
          p
        ),
      )}
    </Text>
  );
};
