// Renders a question's body. Faculty HTML can carry formatting, inline <img> images, TABLES and
// LaTeX — so a rich body goes through the shared `RichText` (the SAME renderer the objective /
// adaptive / practice-test flows use), which means tables + LaTeX render identically here. A truly
// plain-text body keeps the lightweight native <Text> path. Used by the test screen and the
// results screen so both show the same content.
import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { isRichContent, RichText } from '@modules/assessments';

interface QuestionBodyProps {
  html: string;
  /** Style for the text portion (matches the surrounding screen's question text). */
  textStyle?: StyleProp<TextStyle>;
  /** Retained for API compatibility; RichText auto-sizes inline images by their aspect ratio. */
  imageHeight?: number;
}

export const QuestionBody = ({ html, textStyle }: QuestionBodyProps): JSX.Element => {
  // A plain-text question (no HTML tags, entities or LaTeX) keeps the native <Text> path — cheap,
  // and identical to what it rendered before. selectable=false is the proctoring no-copy rule
  // (RN <Text> is non-selectable by default; pinned explicitly so a future edit can't re-enable it).
  if (!isRichContent(html)) {
    return (
      <Text style={textStyle} selectable={false}>
        {html}
      </Text>
    );
  }
  // Rich body → shared RichText. Pull the surrounding screen's colour/size off textStyle so the
  // question keeps its styling. selectable=false carries the proctoring no-copy rule into the
  // WebView (math) path too.
  const flat = (StyleSheet.flatten(textStyle) ?? {}) as TextStyle;
  const color = flat.color as string | undefined;
  const fontSize = typeof flat.fontSize === 'number' ? flat.fontSize : undefined;
  return <RichText value={html} color={color} fontSize={fontSize} selectable={false} />;
};
