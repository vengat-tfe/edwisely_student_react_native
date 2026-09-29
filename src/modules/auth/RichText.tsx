// Auth-module HTML support for server `message` text (which may carry <b>/<strong>,
// <i>/<em>, <u>, <br>, <a> links, lists). Two consumers:
//   • BANNERS (error / lock / cooldown / success notice) → <AuthRichText/>, which
//     renders the HTML natively via @core RichHtml (react-native-render-html — no
//     WebView, no <script>), forwarding this module's fonts/colors. Plain strings
//     take a <Text> fast path, so a message with no markup renders exactly as before.
//   • TOASTS / global alert popups → stripHtml(), since those are transient / rendered
//     by a shared host that can't take this module's rich markup (a link there would be
//     untappable anyway).
import { Text, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { RichHtml, type RichHtmlColors, type RichHtmlFonts } from '@core/components';

import { FONTS, T, TONE } from './theme';

// Tokens forwarded to @core RichHtml. Inter ships no italic face, so `italic` is left
// unset → RichHtml falls back to a skewed fontStyle for <i>/<em> (fine for a banner).
const RICH_FONTS: RichHtmlFonts = {
  sans: FONTS.sans,
  bold: FONTS.sansBold,
  mono: FONTS.mono,
  monoBold: FONTS.monoBold,
};
const RICH_COLORS: RichHtmlColors = {
  ink: T.ink,
  muted: T.muted,
  primary: TONE.solid,
  line: T.line,
  surfaceAlt: T.surfaceAlt,
};

// Matches the alert/banner body text (parts.tsx `alertText`): Inter 12.5 / 18 line height.
const BASE_FONT_SIZE = 12.5;
const BASE_LINE_HEIGHT = 18;

/** True when the string carries HTML markup (a real tag, a `<br>`, or an HTML entity) —
 *  i.e. it needs the rich renderer. Plain server messages return false → the <Text>
 *  fast path, so there's no visual change and no render-html work for the common case. */
export const hasHtml = (s: string | null | undefined): boolean =>
  !!s &&
  (/<\/?[a-z][a-z0-9]*(?:\s[^<>]*)?\/?>/i.test(s) || /&(?:[a-z]+|#\d+|#x[0-9a-f]+);/i.test(s));

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&nbsp;': ' ',
  '&lt;': '<',
  '&gt;': '>',
  '&#39;': "'",
  '&quot;': '"',
};

/** Plain-text form of an (possibly-HTML) message: drop every tag (turning block/`<br>`
 *  boundaries into spaces so words don't fuse) and decode the common entities. For
 *  toasts + the global alert popup, which render plain strings only. */
export const stripHtml = (s: string | null | undefined): string => {
  if (!s) return '';
  return s
    .replace(/<(?:br|\/p|\/div|\/li)\s*\/?>/gi, ' ') // line/block breaks → space
    .replace(/<[^>]+>/g, '') // remaining tags
    .replace(/&(?:amp|nbsp|lt|gt|#39|quot);/gi, (m) => ENTITIES[m.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
};

export interface AuthRichTextProps {
  /** The message. May be plain text or contain inline HTML. */
  html: string;
  /** Text color (banners tint by kind — danger for errors, ink for lock/success). */
  color: string;
  /** Extra style for the fast-path <Text> and the RichHtml wrapper (e.g. flex:1). */
  style?: StyleProp<ViewStyle & TextStyle>;
}

/**
 * Renders an auth message, rich when it contains HTML and as a plain <Text> otherwise.
 * The fast path keeps non-HTML messages pixel-identical to before (and mounts no
 * render-html tree). Links (`<a href>`, incl. mailto:) are handled by RichHtml's
 * Linking.openURL wiring.
 */
export const AuthRichText = ({ html, color, style }: AuthRichTextProps): JSX.Element => {
  if (!hasHtml(html)) {
    return (
      <Text
        style={[
          { fontFamily: FONTS.sans, fontSize: BASE_FONT_SIZE, lineHeight: BASE_LINE_HEIGHT, color },
          style,
        ]}
      >
        {html}
      </Text>
    );
  }
  return (
    <RichHtml
      html={html}
      fonts={RICH_FONTS}
      colors={RICH_COLORS}
      textStyle={{ color, fontSize: BASE_FONT_SIZE, lineHeight: BASE_LINE_HEIGHT }}
      compact
      style={style}
    />
  );
};
