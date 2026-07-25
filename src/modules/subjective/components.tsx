// Renders a question's HTML body: the plain text plus any inline <img> images
// (the API embeds images in the question string). Used by the test screen and the
// results screen so both show the same content.
import { Image, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';

import { parseQuestion } from './data/exam';

interface QuestionBodyProps {
  html: string;
  /** Style for the text portion (matches the surrounding screen's question text). */
  textStyle?: StyleProp<TextStyle>;
  /** Height of each inline image box (contain-fit). */
  imageHeight?: number;
}

export const QuestionBody = ({
  html,
  textStyle,
  imageHeight = 200,
}: QuestionBodyProps): JSX.Element => {
  const { text, images } = parseQuestion(html);
  return (
    <View>
      {/* selectable=false: proctoring — the question text must never be copyable (RN <Text> is
        non-selectable by default, but we pin it explicitly so a future edit can't re-enable it). */}
      {text ? (
        <Text style={textStyle} selectable={false}>
          {text}
        </Text>
      ) : null}
      {images.map((uri, i) => (
        <Image
          key={`${uri}-${i}`}
          source={{ uri }}
          style={[styles.image, { height: imageHeight }]}
          resizeMode="contain"
          accessibilityLabel="Question image"
        />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  image: { width: '100%', marginTop: 10, borderRadius: 8 },
});
