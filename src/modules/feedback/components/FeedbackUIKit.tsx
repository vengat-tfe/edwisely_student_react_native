// Shared presentational pieces for the Feedback module, transcribed from the student web
// app's Feedback components (PageHeader, ProgressBar, FeedbackOptionButton, SectionLabel,
// CustomButton, the info/error banners) onto the module's plum palette.
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Polygon, Stop } from 'react-native-svg';

import { Touchable } from '@core/components';

import { Icon, type IconCmp } from '../Icons';
import { FONTS, inkOn, PRIMARY, PRIMARY_TINT, ST, T } from '../theme';

// ── PageHeader (web features/Common/PageHeader, default variant) ──
export const PageHeader = ({
  title,
  subtitle,
  onBack,
  actions,
  breadcrumb = 'Engage · Feedback',
}: {
  title: string;
  subtitle?: ReactNode;
  onBack: () => void;
  actions?: ReactNode;
  breadcrumb?: string;
}): JSX.Element => {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
      <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.backBtn}>
        <Icon.chevronLeft size={17} color={T.muted} />
      </Touchable>
      <View style={styles.headerBody}>
        {breadcrumb ? <Text style={styles.breadcrumb}>{breadcrumb}</Text> : null}
        <Text style={styles.headerTitle} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.headerSub} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {actions ? <View style={styles.headerActions}>{actions}</View> : null}
    </View>
  );
};

// ── HexIcon (flat-top hexagon badge — clip-path polygon from the prototype) ──
const HEX = (s: number): string =>
  [
    [0.25 * s, 0.04 * s],
    [0.75 * s, 0.04 * s],
    [s, 0.5 * s],
    [0.75 * s, 0.96 * s],
    [0.25 * s, 0.96 * s],
    [0, 0.5 * s],
  ]
    .map(([x, y]) => `${x},${y}`)
    .join(' ');

export const HexIcon = ({
  size,
  bg,
  gradient,
  children,
}: {
  size: number;
  bg?: string;
  /** [from, to] — 135° linear gradient. */
  gradient?: [string, string];
  children: ReactNode;
}): JSX.Element => {
  const gid = gradient ? `fb-hex-${gradient[0].slice(1)}-${gradient[1].slice(1)}` : '';
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        {gradient ? (
          <Defs>
            <LinearGradient
              id={gid}
              x1="0"
              y1="0"
              x2={size}
              y2={size}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0" stopColor={gradient[0]} />
              <Stop offset="1" stopColor={gradient[1]} />
            </LinearGradient>
          </Defs>
        ) : null}
        <Polygon points={HEX(size)} fill={gradient ? `url(#${gid})` : (bg ?? PRIMARY.soft)} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
};

// ── ProgressBar (value 0–100, track = --muted) ──
export const Bar = ({
  value,
  height = 6,
  color = PRIMARY.solid,
}: {
  value: number;
  height?: number;
  color?: string;
}): JSX.Element => {
  const pct = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  return (
    <View
      style={{ height, backgroundColor: T.surfaceAlt, borderRadius: height, overflow: 'hidden' }}
    >
      <View
        style={{ width: `${pct}%`, height: '100%', backgroundColor: color, borderRadius: height }}
      />
    </View>
  );
};
export const pctOf = (done: number, total: number): number =>
  total > 0 ? Math.round((done / total) * 100) : 0;

// ── SectionLabel ──
export const SectionLabel = ({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}): JSX.Element => (
  <View style={[styles.sectionLabelWrap, style]}>
    <Text style={styles.sectionLabel}>{children}</Text>
  </View>
);

// ── Buttons (CustomButton size=lg rounded=lg: default + outline) ──
export const PrimaryButton = ({
  label,
  onPress,
  disabled,
  loading,
  loadingLabel,
  icon: Lead,
  trailing: Trail,
  flex,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  loadingLabel?: string;
  icon?: IconCmp;
  trailing?: IconCmp;
  flex?: boolean;
}): JSX.Element => {
  const fg = inkOn(PRIMARY.solid);
  const off = disabled || loading;
  return (
    <Touchable
      accessibilityLabel={label}
      disabled={off}
      onPress={onPress}
      style={[
        styles.btn,
        styles.btnPrimary,
        flex && styles.flex1,
        { opacity: disabled && !loading ? 0.5 : 1 },
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : Lead ? (
        <Lead size={16} color={fg} />
      ) : null}
      <Text style={[styles.btnLabel, { color: fg }]}>
        {loading && loadingLabel ? loadingLabel : label}
      </Text>
      {!loading && Trail ? <Trail size={16} color={fg} /> : null}
    </Touchable>
  );
};

export const OutlineButton = ({
  label,
  onPress,
  disabled,
  icon: Lead,
  small,
  flex,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  icon?: IconCmp;
  small?: boolean;
  flex?: boolean;
}): JSX.Element => (
  <Touchable
    accessibilityLabel={label}
    disabled={disabled}
    onPress={onPress}
    style={[
      styles.btn,
      styles.btnOutline,
      small && styles.btnSmall,
      flex && styles.flex1,
      { opacity: disabled ? 0.5 : 1 },
    ]}
  >
    {Lead ? <Lead size={small ? 13 : 16} color={T.ink} /> : null}
    <Text style={[styles.btnLabel, small && styles.btnLabelSmall]}>{label}</Text>
  </Touchable>
);

// ── Banners ──
export type BannerTone = 'success' | 'warning' | 'danger' | 'muted';
const BANNER: Record<BannerTone, { bg: string; fg: string }> = {
  success: { bg: ST.successSoft, fg: ST.success },
  warning: { bg: ST.warningSoft, fg: ST.warning },
  danger: { bg: ST.dangerSoft, fg: ST.danger },
  muted: { bg: T.surfaceAlt, fg: T.muted },
};

/** Icon + text notice (web: the anonymity / submitted / reopened / missed callouts). */
/** Campaign description (faculty-authored) shown above a form / hub. Renders nothing when blank. */
export const DescriptionBlock = ({
  text,
  style,
}: {
  text: string | null | undefined;
  style?: StyleProp<ViewStyle>;
}): JSX.Element | null => {
  const t = text?.trim();
  if (!t) return null;
  return (
    <View style={[styles.descBlock, style]}>
      <Text style={styles.descText}>{t}</Text>
    </View>
  );
};

export const Banner = ({
  tone,
  icon: Lead,
  children,
  style,
}: {
  tone: BannerTone;
  icon: IconCmp;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}): JSX.Element => {
  const c = BANNER[tone];
  return (
    <View style={[styles.banner, { backgroundColor: c.bg }, style]}>
      <Lead
        size={15}
        color={c.fg}
        strokeWidth={tone === 'muted' ? 1.6 : 2}
        style={styles.bannerIcon}
      />
      <Text style={[styles.bannerText, { color: c.fg }]}>{children}</Text>
    </View>
  );
};

/** Red error strip with an optional Retry (web: list/route load failures). */
export const ErrorStrip = ({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}): JSX.Element => (
  <View style={styles.errorStrip}>
    <View style={styles.errorStripBody}>
      <Icon.alert size={15} color={ST.danger} strokeWidth={2} />
      <Text style={styles.errorStripText}>{message}</Text>
    </View>
    {onRetry ? (
      <Touchable accessibilityLabel="Retry" onPress={onRetry} style={styles.retryBtn}>
        <Icon.refresh size={13} color={ST.danger} strokeWidth={2} />
        <Text style={styles.retryText}>Retry</Text>
      </Touchable>
    ) : null}
  </View>
);

// ── Option row (FeedbackOptionButton) — radio (round) or checkbox (square) ──
export const OptionRow = ({
  selected,
  square,
  label,
  onPress,
  readOnly,
}: {
  selected: boolean;
  square: boolean;
  label: string;
  onPress: () => void;
  readOnly?: boolean;
}): JSX.Element => (
  <Touchable
    accessibilityLabel={label}
    disabled={readOnly}
    onPress={onPress}
    style={[
      styles.option,
      {
        borderColor: selected ? PRIMARY.solid : T.line,
        backgroundColor: selected ? PRIMARY_TINT : T.surface,
      },
    ]}
  >
    <View
      style={[
        styles.optionMark,
        {
          borderRadius: square ? 6 : 10.5,
          borderColor: selected ? PRIMARY.solid : T.line,
          backgroundColor: selected ? PRIMARY.solid : 'transparent',
        },
      ]}
    >
      {selected ? <Icon.check size={13} color={inkOn(PRIMARY.solid)} strokeWidth={2.5} /> : null}
    </View>
    <Text style={styles.optionLabel}>{label}</Text>
  </Touchable>
);

/** "Answered (option no longer available)" — an answer citing a since-removed option. */
export const OrphanRow = ({ square }: { square: boolean }): JSX.Element => (
  <View style={styles.orphan}>
    <View style={[styles.orphanMark, { borderRadius: square ? 6 : 9 }]}>
      <Icon.check size={11} color={inkOn(PRIMARY.solid)} strokeWidth={2.5} />
    </View>
    <Text style={styles.orphanText}>Answered (option no longer available)</Text>
  </View>
);

const styles = StyleSheet.create({
  descBlock: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  descText: { fontSize: 13, lineHeight: 19, fontFamily: FONTS.sans, color: T.muted },
  center: { alignItems: 'center', justifyContent: 'center' },
  flex1: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.bg,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBody: { flex: 1, minWidth: 0 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  breadcrumb: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: T.mutedSoft,
    marginBottom: 2,
  },
  headerTitle: {
    fontFamily: FONTS.serif,
    fontSize: 26,
    lineHeight: 29,
    letterSpacing: -0.5,
    color: T.ink,
  },
  headerSub: {
    fontSize: 12.5,
    lineHeight: 17,
    fontFamily: FONTS.sans,
    color: T.muted,
    marginTop: 2,
  },
  sectionLabelWrap: { marginHorizontal: 2, marginBottom: 10 },
  sectionLabel: {
    fontSize: 11,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.55,
    color: T.mutedSoft,
  },
  btn: {
    height: 44,
    borderRadius: 11,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  btnPrimary: { backgroundColor: PRIMARY.solid },
  btnOutline: { borderWidth: 1, borderColor: T.line, backgroundColor: T.surface },
  btnSmall: { height: 32, paddingHorizontal: 11, borderRadius: 9, gap: 5 },
  btnLabel: { fontSize: 14, fontFamily: FONTS.sansSemibold, color: T.ink },
  btnLabelSmall: { fontSize: 12.5 },
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    borderRadius: 11,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  bannerIcon: { marginTop: 1 },
  bannerText: { flex: 1, fontSize: 12, lineHeight: 18, fontFamily: FONTS.sans },
  errorStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: ST.dangerSoft,
    paddingVertical: 10,
    paddingHorizontal: 13,
    borderRadius: 11,
  },
  errorStripBody: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  errorStripText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 17,
    fontFamily: FONTS.sansSemibold,
    color: ST.danger,
  },
  retryBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4 },
  retryText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: ST.danger },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderWidth: 1.5,
    borderRadius: 11,
    paddingVertical: 11,
    paddingHorizontal: 13,
    marginBottom: 8,
  },
  optionMark: {
    width: 21,
    height: 21,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionLabel: { flex: 1, fontSize: 13.5, lineHeight: 19, fontFamily: FONTS.sans, color: T.ink },
  orphan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  orphanMark: {
    width: 18,
    height: 18,
    backgroundColor: PRIMARY.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orphanText: { flex: 1, fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.mutedSoft },
});
