// <RichHtml /> — faithful HTML → React Native renderer for the rich text authored by
// <RichTextEditor /> (Froala). It draws native Text/View via react-native-render-html
// (no WebView, never runs <script>), so the SAME styling the editor produced — bold,
// italic, underline, strike, colour, highlight, font size, headings, alignment,
// sub/superscript, lists, blockquote, code, links, tables — shows wherever a question or
// option is displayed (previews, list items, read-only field displays).
//
// A `@core` component can't import a module's theme, so fonts/colours are passed IN
// (same pattern as RichTextEditor tokens). The module keeps its thin `RichText` wrapper
// that forwards its palette here.
import { useMemo, useState } from 'react';
import {
  Image,
  Linking,
  LogBox,
  StyleSheet,
  View,
  useWindowDimensions,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import RenderHtml, {
  defaultSystemFonts,
  type CustomBlockRenderer,
  type MixedStyleDeclaration,
  type MixedStyleRecord,
} from 'react-native-render-html';

import { rewriteHtmlImageUrls } from '../utils/media';

// Custom <img> renderer. The library's DEFAULT img renderer calls Image.getSize(uri) — a
// SEPARATE network request per image just to measure it before layout. With several images
// (esp. slow Google Drive URLs) that burst of measure-fetches blocks the JS thread: styled +
// image questions load slowly on iOS and can hang on Android. This renders a plain RN <Image>
// and derives the aspect ratio from onLoad (which the display load already provides) — no
// getSize, no extra request, no blocking.
const HtmlImage = ({ uri, maxWidth }: { uri: string; maxWidth: number }): JSX.Element => {
  const [ratio, setRatio] = useState<number | null>(null);
  const width = maxWidth;
  const height = ratio ? Math.round(width / ratio) : Math.round(width * 0.6);
  return (
    <Image
      source={{ uri }}
      style={{ width, height, maxWidth: '100%' }}
      resizeMode="contain"
      onLoad={(e) => {
        const s = e.nativeEvent?.source;
        if (s?.width && s?.height) setRatio(s.width / s.height);
      }}
    />
  );
};

// react-native-render-html@6 still uses defaultProps internally, which RN warns about.
// It's harmless — silence the noise so it doesn't flood LogBox (one per rendered node).
LogBox.ignoreLogs(['Support for defaultProps will be removed']);

/** Font families for each role (a module passes its own; Inter has no italic file, so
 *  `italic` is typically a serif italic face — omit to fall back to skewed `fontStyle`). */
export interface RichHtmlFonts {
  sans: string;
  bold: string;
  italic?: string;
  mono?: string;
  monoBold?: string;
}
export interface RichHtmlColors {
  ink: string;
  muted: string;
  primary: string;
  line: string;
  surfaceAlt: string;
}

export interface RichHtmlProps {
  html: string;
  fonts: RichHtmlFonts;
  colors: RichHtmlColors;
  /** Base color / fontSize / lineHeight / fontFamily. fontFamily falls back to fonts.sans. */
  textStyle?: StyleProp<TextStyle>;
  /** Clamp to N lines (list previews). */
  numberOfLines?: number;
  /** Zero block margins so it sits tight in a row (e.g. an inline option). */
  compact?: boolean;
  /** Wrap width for layout; defaults to the window width minus a small margin. */
  contentWidth?: number;
  style?: StyleProp<ViewStyle>;
}

export const RichHtml = ({
  html,
  fonts,
  colors,
  textStyle,
  numberOfLines,
  compact,
  contentWidth,
  style,
}: RichHtmlProps): JSX.Element => {
  const { width } = useWindowDimensions();
  const flat = (StyleSheet.flatten(textStyle) ?? {}) as TextStyle;
  const fontSize = typeof flat.fontSize === 'number' ? flat.fontSize : 14;
  const lineHeight =
    typeof flat.lineHeight === 'number' ? flat.lineHeight : Math.round(fontSize * 1.5);
  const color = (flat.color as string | undefined) ?? colors.ink;
  const baseFamily = (flat.fontFamily as string | undefined) ?? fonts.sans;
  const blockGap = compact ? 0 : 6;

  const systemFonts = useMemo(
    () =>
      [
        ...defaultSystemFonts,
        fonts.sans,
        fonts.bold,
        fonts.italic,
        fonts.mono,
        fonts.monoBold,
      ].filter((f): f is string => !!f),
    [fonts.sans, fonts.bold, fonts.italic, fonts.mono, fonts.monoBold],
  );

  const baseStyle: MixedStyleDeclaration = {
    color,
    fontFamily: baseFamily,
    fontSize,
    lineHeight,
    margin: 0,
    padding: 0,
    whiteSpace: 'normal',
  };

  const italicStyle: MixedStyleDeclaration = fonts.italic
    ? { fontFamily: fonts.italic }
    : { fontStyle: 'italic' };

  const tagsStyles: MixedStyleRecord = useMemo(
    () => ({
      b: { fontFamily: fonts.bold },
      strong: { fontFamily: fonts.bold },
      i: italicStyle,
      em: italicStyle,
      u: { textDecorationLine: 'underline' },
      s: { textDecorationLine: 'line-through' },
      strike: { textDecorationLine: 'line-through' },
      del: { textDecorationLine: 'line-through' },
      a: { color: colors.primary, textDecorationLine: 'underline' },
      // whiteSpace:'normal' makes long code WRAP inside the content width instead of running
      // off-screen on one line (the horizontal-scroll / clipped-code problem on Android).
      code: {
        fontFamily: fonts.mono ?? baseFamily,
        backgroundColor: colors.surfaceAlt,
        whiteSpace: 'normal',
      },
      pre: {
        fontFamily: fonts.mono ?? baseFamily,
        backgroundColor: colors.surfaceAlt,
        padding: 10,
        borderRadius: 8,
        marginTop: 0,
        marginBottom: blockGap,
        whiteSpace: 'normal',
      },
      blockquote: {
        borderLeftWidth: 3,
        borderLeftColor: colors.line,
        paddingLeft: 12,
        marginLeft: 0,
        marginTop: 0,
        marginBottom: blockGap,
        color: colors.muted,
      },
      h1: {
        fontFamily: fonts.bold,
        fontSize: Math.round(fontSize * 1.6),
        marginTop: 0,
        marginBottom: blockGap,
      },
      h2: {
        fontFamily: fonts.bold,
        fontSize: Math.round(fontSize * 1.4),
        marginTop: 0,
        marginBottom: blockGap,
      },
      h3: {
        fontFamily: fonts.bold,
        fontSize: Math.round(fontSize * 1.2),
        marginTop: 0,
        marginBottom: blockGap,
      },
      h4: {
        fontFamily: fonts.bold,
        fontSize: Math.round(fontSize * 1.1),
        marginTop: 0,
        marginBottom: blockGap,
      },
      p: { marginTop: 0, marginBottom: compact ? 0 : 8 },
      ul: { marginTop: 0, marginBottom: blockGap, paddingLeft: 20 },
      ol: { marginTop: 0, marginBottom: blockGap, paddingLeft: 20 },
      li: { marginBottom: 2 },
      table: { borderWidth: 1, borderColor: colors.line },
      td: { borderWidth: 1, borderColor: colors.line, padding: 6 },
      th: { borderWidth: 1, borderColor: colors.line, padding: 6, fontFamily: fonts.bold },
    }),
    // italicStyle/baseFamily/blockGap derive from the same inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fonts, colors, fontSize, compact],
  );

  // Fix un-loadable image URLs (e.g. Google Drive share links) in editor <img> markup so
  // embedded images actually render — see rewriteHtmlImageUrls. No-op for normal URLs.
  const safeHtml = useMemo(() => rewriteHtmlImageUrls(html), [html]);

  const effWidth = contentWidth ?? Math.max(1, width - 40);
  const renderers = useMemo<Record<string, CustomBlockRenderer>>(
    () => ({
      img: ({ tnode }) => {
        const src = tnode.attributes?.src;
        return src ? <HtmlImage uri={src} maxWidth={effWidth} /> : null;
      },
    }),
    [effWidth],
  );

  const rendered = (
    <RenderHtml
      contentWidth={effWidth}
      source={{ html: safeHtml }}
      baseStyle={baseStyle}
      systemFonts={systemFonts}
      tagsStyles={tagsStyles}
      renderers={renderers}
      renderersProps={{
        a: {
          onPress: (_e, href) => {
            void Linking.openURL(href);
          },
        },
      }}
      defaultTextProps={numberOfLines ? { numberOfLines, ellipsizeMode: 'tail' } : undefined}
      enableExperimentalMarginCollapsing
    />
  );

  // render-html renders each block as its own Text, so `numberOfLines` alone can't clamp
  // multi-paragraph HTML to N total lines — cap the height too (for list-item previews).
  if (numberOfLines || style) {
    return (
      <View
        style={[
          numberOfLines ? { maxHeight: lineHeight * numberOfLines + 2, overflow: 'hidden' } : null,
          style,
        ]}
      >
        {rendered}
      </View>
    );
  }
  return rendered;
};
