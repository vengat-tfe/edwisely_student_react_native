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
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import RenderHtml, {
  defaultSystemFonts,
  TNodeChildrenRenderer,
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
// Aspect ratios already learned from a completed load, keyed by URI and kept for the app's
// lifetime. The height an <img> needs is only knowable AFTER the bytes arrive, so the first
// paint has to guess (0.6) and then correct — a visible jump, and a big one for a phone
// screenshot (720×1558 ⇒ ratio 0.46 ⇒ 2.2× the content width). Remembering the ratio means
// every LATER mount of that image — re-expanding a result card, a re-render, the same image on
// another screen — lays out at the true height on the FIRST frame, so it never jumps again.
// A plain Map (not state): it's a cache, and a miss only costs the old behaviour.
const imgRatioCache = new Map<string, number>();
// URIs with a getSize already in flight — stops prefetchHtmlImageRatios firing twice for the
// same image when a list re-renders.
const imgRatioPending = new Set<string>();

const IMG_SRC_RE = /<img[^>]+src\s*=\s*["']([^"']+)["']/gi;
// Enough for a question list; a hard cap so a pathological body can't fan out to 100 requests.
const MAX_PREFETCH = 24;

// URIs whose PIXELS we've already asked the loader to cache — so we prefetch each image's bytes
// at most once per session.
const imgPixelPending = new Set<string>();

/** Warm one image URL ahead of render: cache its BYTES (`Image.prefetch`, so it paints instantly
 *  when it mounts — this is what removes the ~1s blank-then-appear on expand) AND its aspect ratio
 *  (`getSize`, so it lays out at the right height on the first frame). Both are independent and
 *  either can be already-done; call it as many times as you like. */
export const prefetchImageUrl = (uri: string | null | undefined): void => {
  if (!uri) return;
  if (!imgPixelPending.has(uri)) {
    imgPixelPending.add(uri);
    // Fire-and-forget; a rejection just means the display load will fetch it normally.
    void Image.prefetch(uri).catch(() => imgPixelPending.delete(uri));
  }
  if (!imgRatioCache.has(uri) && !imgRatioPending.has(uri)) {
    imgRatioPending.add(uri);
    Image.getSize(
      uri,
      (w, h) => {
        imgRatioPending.delete(uri);
        if (w > 0 && h > 0) imgRatioCache.set(uri, w / h);
      },
      () => imgRatioPending.delete(uri),
    );
  }
};

/** Warm every `<img>` inside an HTML body BEFORE it is rendered — call it for content that is
 *  about to become visible (e.g. the questions in a result list the user can expand). Each image's
 *  bytes and aspect ratio land in the cache, so when the body finally mounts the image paints
 *  immediately at the right height instead of downloading + resizing under the user.
 *
 *  Fire-and-forget and safe to call repeatedly. Deliberately NOT called from the render path — a
 *  getSize/prefetch burst during layout is the exact thing HtmlImage exists to avoid. */
export const prefetchHtmlImageRatios = (html: string | null | undefined): void => {
  if (!html) return;
  const safe = rewriteHtmlImageUrls(html);
  IMG_SRC_RE.lastIndex = 0;
  let n = 0;
  let m = IMG_SRC_RE.exec(safe);
  while (m && n < MAX_PREFETCH) {
    if (m[1]) {
      prefetchImageUrl(m[1]);
      n++;
    }
    m = IMG_SRC_RE.exec(safe);
  }
};

const HtmlImage = ({
  uri,
  maxWidth,
  maxHeight,
}: {
  uri: string;
  maxWidth: number;
  maxHeight?: number;
}): JSX.Element => {
  // Lazy initialiser — a cached ratio is applied during the FIRST render, not after an effect.
  const [ratio, setRatio] = useState<number | null>(() => imgRatioCache.get(uri) ?? null);
  const fullHeight = ratio ? Math.round(maxWidth / ratio) : Math.round(maxWidth * 0.6);
  // A portrait picture rendered at the full column width can be taller than the screen, which
  // pushes everything under it out of view. It is CLIPPED to the cap rather than scaled to fit:
  // scaling a tall screenshot down to a 180px box leaves a sliver a few dozen points wide that
  // nobody can read. Clipping keeps the picture at full width and shows its top, the way a
  // document preview does, and tap-to-preview (onImagePress) opens the whole thing.
  const capped = maxHeight != null && fullHeight > maxHeight;
  const img = (
    <Image
      source={{ uri }}
      style={{ width: maxWidth, height: fullHeight, maxWidth: '100%' }}
      resizeMode="contain"
      // ⚠️ PLATFORM: Android-only (iOS already decodes to the target size; prop ignored there).
      // Without it Android decodes a network image at FULL resolution — a phone-camera question
      // photo becomes a ~48 MB bitmap and the UI stalls uploading it. "resize" downsamples at
      // decode to roughly the view size; the aspect ratio onLoad reports is unchanged.
      resizeMethod="resize"
      onLoad={(e) => {
        const s = e.nativeEvent?.source;
        if (s?.width && s?.height) {
          const r = s.width / s.height;
          imgRatioCache.set(uri, r);
          setRatio(r);
        }
      }}
    />
  );
  if (!capped) return img;
  // `justifyContent: flex-start` so the visible slice is the TOP of the picture — a question
  // screenshot puts its subject there, and a centred crop would cut the beginning away.
  return <View style={{ width: maxWidth, height: maxHeight, overflow: 'hidden' }}>{img}</View>;
};

// react-native-render-html@6 still uses defaultProps internally, which RN warns about.
// It's harmless — silence the noise so it doesn't flood LogBox (one per rendered node).
LogBox.ignoreLogs(['Support for defaultProps will be removed']);

const styles = StyleSheet.create({
  // A table row: cells flow horizontally and stretch to a shared height (see the `tr` renderer).
  tableRow: { flexDirection: 'row', alignItems: 'stretch' },
});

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
  /** When set, inline `<img>` become tappable and call this with the (URL-fixed) image src, so the
   *  host can open a full-screen preview. Opt-in — omit it and images render exactly as before. */
  onImagePress?: (uri: string) => void;
  /** Cap an inline `<img>`'s rendered height (px), scaling it down rather than cropping. Omit it
   *  and a picture keeps taking whatever height its aspect ratio asks for. */
  maxImageHeight?: number;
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
  onImagePress,
  maxImageHeight,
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
      // Tables: react-native-render-html gives table elements NO layout of their own — every
      // <tr>/<td> defaults to a full-width block, so a multi-column table collapses into a single
      // stacked column (the mobile "table rendering" bug). The `tr` custom renderer below lays each
      // row's cells out horizontally; here the cells are made to share the row width equally
      // (flexBasis:0 + flexGrow:1 = equal columns), matching the web app's N-column table. RN uses
      // border-box, so the cell borders don't add width — no horizontal overflow.
      table: { borderWidth: 1, borderColor: colors.line, marginTop: 0, marginBottom: blockGap },
      td: { flexBasis: 0, flexGrow: 1, borderWidth: 1, borderColor: colors.line, padding: 6 },
      th: {
        flexBasis: 0,
        flexGrow: 1,
        borderWidth: 1,
        borderColor: colors.line,
        padding: 6,
        fontFamily: fonts.bold,
      },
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
        if (!src) return null;
        const img = <HtmlImage uri={src} maxWidth={effWidth} maxHeight={maxImageHeight} />;
        // Opt-in tap-to-preview: when a host passes onImagePress, the image itself is the hit target.
        // Without it the image renders exactly as before (non-interactive), so existing callers are
        // unaffected. `src` here is already URL-fixed (rewriteHtmlImageUrls ran on safeHtml).
        return onImagePress ? (
          <Pressable accessibilityRole="imagebutton" onPress={() => onImagePress(src)}>
            {img}
          </Pressable>
        ) : (
          img
        );
      },
      // Lay a table row's cells out side-by-side. Without this each <td>/<th> renders as its own
      // full-width block and the columns stack vertically (see the `table`/`td`/`th` note above).
      // The cells' own equal-flex + border styling comes from tagsStyles; here we only make the row
      // a horizontal flex container. `alignItems:'stretch'` gives every cell the row's full height.
      tr: ({ tnode }) => (
        <View style={styles.tableRow}>
          <TNodeChildrenRenderer tnode={tnode} />
        </View>
      ),
    }),
    [effWidth, onImagePress, maxImageHeight],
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
