// Shared presentational pieces for the Help Center (1:1 with the prototype).
import { Linking, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import RenderHtml, { defaultSystemFonts } from 'react-native-render-html';

import { Touchable } from '@core/components';

import { Icon } from './Icons';
import { FONTS, inkOn, T, TONE, type Tone } from './theme';

// ── card style helper ───────────────────────────────────────────────
export const cardStyle = {
  backgroundColor: T.surface,
  borderWidth: 1,
  borderColor: T.line,
  borderRadius: 14,
  padding: 14,
} as const;

// ── MessageBody (a ticket message: HTML via render-html, else plain text) ──
// HTML bodies (the original issue + support replies) render like the email —
// paragraphs, bold, links — via native Text/View (no WebView, no <script>). The
// plain body is only the optimistic reply shown before the server echoes it back.
const MESSAGE_FONTS = [
  ...defaultSystemFonts,
  FONTS.sans,
  FONTS.sansMedium,
  FONTS.sansSemibold,
  FONTS.sansBold,
];

export const MessageBody = ({
  body,
  isHtml,
  staff,
}: {
  body: string;
  isHtml?: boolean;
  staff?: boolean;
}): JSX.Element => {
  const { width } = useWindowDimensions();
  const color = staff ? T.ink : inkOn(TONE.solid);

  if (!isHtml) {
    return (
      <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, lineHeight: 20, color }}>{body}</Text>
    );
  }

  return (
    <RenderHtml
      // Bubbles are ≤ 80% of the screen with 13px side padding — a safe wrap width.
      contentWidth={Math.max(0, width * 0.8 - 26)}
      source={{ html: body }}
      baseStyle={{
        color,
        fontFamily: FONTS.sans,
        fontSize: 13.5,
        lineHeight: 20,
        margin: 0,
        padding: 0,
      }}
      systemFonts={MESSAGE_FONTS}
      tagsStyles={{
        a: { color: staff ? TONE.solid : inkOn(TONE.solid), textDecorationLine: 'underline' },
        p: { marginTop: 0, marginBottom: 8 },
        b: { fontFamily: FONTS.sansBold },
        strong: { fontFamily: FONTS.sansBold },
      }}
      renderersProps={{
        a: {
          onPress: (_event, href) => {
            void Linking.openURL(href);
          },
        },
      }}
      defaultTextProps={{ selectable: true }}
      enableExperimentalMarginCollapsing
    />
  );
};

// ── PageHeader (back + serif title + subtitle) ──────────────────────
export const PageHeader = ({
  title,
  subtitle,
  onBack,
  topInset = 0,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  topInset?: number;
}): JSX.Element => (
  <View style={[styles.pageHeader, { paddingTop: 14 + topInset }]}>
    {onBack ? (
      <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.backBtn}>
        <Icon.chevronLeft size={17} color={T.muted} />
      </Touchable>
    ) : null}
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.pageTitle}>{title}</Text>
      {subtitle ? <Text style={styles.pageSub}>{subtitle}</Text> : null}
    </View>
  </View>
);

// ── SecHead (section label + mono eyebrow) ──────────────────────────
export const SecHead = ({ label, eyebrow }: { label: string; eyebrow?: string }): JSX.Element => (
  <View style={styles.secHead}>
    <Text style={styles.secHeadLabel}>{label}</Text>
    {eyebrow ? <Text style={styles.secHeadEyebrow}>· {eyebrow}</Text> : null}
  </View>
);

// ── Avatar (gradient disc + initials) ───────────────────────────────
export const Avatar = ({
  initials,
  size = 32,
  tone = TONE,
}: {
  initials: string;
  size?: number;
  tone?: Tone;
}): JSX.Element => {
  const id = `av-${tone.solid.replace('#', '')}`;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2={size} y2={size} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={tone.solid} />
            <Stop offset="1" stopColor={tone.ink} />
          </LinearGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Text style={{ color: '#fff', fontSize: size * 0.38, fontFamily: FONTS.sansBold }}>
          {initials}
        </Text>
      </View>
    </View>
  );
};

// ── Primary button (solid plum, optional leading/trailing icon) ─────
export const PrimaryButton = ({
  label,
  onPress,
  tone = TONE,
  leftIcon,
  height = 44,
  fontSize = 14,
  style,
}: {
  label: string;
  onPress: () => void;
  tone?: Tone;
  leftIcon?: keyof typeof Icon;
  height?: number;
  fontSize?: number;
  style?: object;
}): JSX.Element => {
  const fg = inkOn(tone.solid);
  const Lead = leftIcon ? Icon[leftIcon] : null;
  return (
    <Touchable
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.primaryBtn, { backgroundColor: tone.solid, height }, style]}
    >
      <View style={styles.row}>
        {Lead ? <Lead size={14} color={fg} /> : null}
        <Text style={[styles.primaryLabel, { color: fg, fontSize }]}>{label}</Text>
      </View>
    </Touchable>
  );
};

// ── Round icon button (chat / reply send) ───────────────────────────
export const SendButton = ({
  onPress,
  tone = TONE,
}: {
  onPress: () => void;
  tone?: Tone;
}): JSX.Element => (
  <Touchable
    accessibilityLabel="Send"
    onPress={onPress}
    style={[styles.sendBtn, { backgroundColor: tone.solid }]}
  >
    <Icon.arrowRight size={16} color={inkOn(tone.solid)} />
  </Touchable>
);

// ── Status pill (ticket Open / Resolved) ────────────────────────────
export const StatusPill = ({
  label,
  fg,
  bg,
  rounded,
}: {
  label: string;
  fg: string;
  bg: string;
  /** pill (999) vs. the compact card variant (4). */
  rounded?: boolean;
}): JSX.Element => (
  <View
    style={[
      styles.statusPill,
      {
        backgroundColor: bg,
        borderRadius: rounded ? 999 : 4,
        paddingVertical: rounded ? 3 : 1,
        paddingHorizontal: rounded ? 9 : 7,
      },
    ]}
  >
    <Text style={[styles.statusPillText, { color: fg }]}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  center: { alignItems: 'center', justifyContent: 'center' },
  pageHeader: {
    flexShrink: 0,
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageTitle: {
    fontFamily: FONTS.serif,
    fontSize: 23,
    lineHeight: 25,
    color: T.ink,
    letterSpacing: -0.4,
  },
  pageSub: { fontSize: 11.5, lineHeight: 16, color: T.muted, marginTop: 2 },
  secHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 7,
    marginTop: 2,
    marginBottom: 10,
  },
  secHeadLabel: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink, letterSpacing: -0.1 },
  secHeadEyebrow: {
    fontFamily: FONTS.mono,
    fontSize: 10.5,
    color: T.mutedSoft,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  primaryBtn: {
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryLabel: { fontFamily: FONTS.sansSemibold },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusPill: { alignSelf: 'flex-start' },
  statusPillText: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
});
