// Shared presentational atoms for Live Class. Same look as the mentoring atoms (gradient header,
// underlined tabs, bordered cards, pill chips) — kept module-local per CONVENTIONS.
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { C, FONTS, T, type Tone } from '../theme';

// ── Header: top gradient screen header ────────────────────────────────
export const Header = ({
  title,
  subtitle,
  onBack,
  tone = C.plum,
  topInset = 0,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  tone?: Tone;
  topInset?: number;
}): JSX.Element => {
  const [size, setSize] = useState({ w: 0, h: 0 });
  return (
    <View
      style={[styles.header, { paddingTop: 12 + topInset }]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
      }}
    >
      {size.w > 0 && size.h > 0 ? (
        <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width={size.w} height={size.h}>
          <Defs>
            <LinearGradient
              id="lc-header"
              x1="0"
              y1="0"
              x2={size.w}
              y2={size.h}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset={0} stopColor={tone.solid} />
              <Stop offset={1} stopColor={tone.ink} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={size.w} height={size.h} fill="url(#lc-header)" />
        </Svg>
      ) : null}
      <View style={styles.headerRow}>
        <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.headerBack}>
          <Icon.chevronLeft size={17} color="#fff" />
        </Touchable>
        <View style={styles.headerText}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.headerSub} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
};

// ── Tabs (underlined, equal width) ─────────────────────────────────────
export const Tabs = <K extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: { k: K; label: string; count?: number }[];
  active: K;
  onChange: (k: K) => void;
}): JSX.Element => (
  <View style={styles.tabsRow}>
    {tabs.map((t) => {
      const on = active === t.k;
      return (
        <Touchable
          key={t.k}
          accessibilityLabel={t.label}
          onPress={() => onChange(t.k)}
          style={[styles.tab, on ? { borderBottomColor: C.plum.solid } : null]}
        >
          <Text
            style={[
              styles.tabLabel,
              {
                color: on ? C.plum.ink : T.muted,
                fontFamily: on ? FONTS.sansBold : FONTS.sansMedium,
              },
            ]}
          >
            {t.label}
          </Text>
          {typeof t.count === 'number' ? (
            <View style={[styles.tabCount, { backgroundColor: on ? C.plum.solid : T.surfaceAlt }]}>
              <Text style={[styles.tabCountText, { color: on ? '#fff' : T.mutedSoft }]}>
                {t.count}
              </Text>
            </View>
          ) : null}
        </Touchable>
      );
    })}
  </View>
);

// ── Chip ───────────────────────────────────────────────────────────────
export const Chip = ({
  label,
  color,
  bg,
  dot,
}: {
  label: string;
  color: string;
  bg: string;
  dot?: boolean;
}): JSX.Element => (
  <View style={[styles.chip, { backgroundColor: bg }]}>
    {dot ? <View style={[styles.chipDot, { backgroundColor: color }]} /> : null}
    <Text style={[styles.chipText, { color }]}>{label}</Text>
  </View>
);

// ── Card ───────────────────────────────────────────────────────────────
export const Card = ({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}): JSX.Element => <View style={[styles.card, style]}>{children}</View>;

// ── SubHead (mono uppercase section label) ─────────────────────────────
export const SubHead = ({ label }: { label: string }): JSX.Element => (
  <Text style={styles.subHead}>{label}</Text>
);

// ── Buttons ────────────────────────────────────────────────────────────
export const PrimaryButton = ({
  label,
  onPress,
  disabled,
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
}): JSX.Element => (
  <Touchable
    accessibilityLabel={label}
    disabled={disabled}
    onPress={onPress}
    style={[styles.btn, disabled ? styles.btnDisabled : styles.btnPrimary, style]}
  >
    {icon}
    <Text style={[styles.btnText, { color: disabled ? T.mutedSoft : '#fff' }]}>{label}</Text>
  </Touchable>
);

export const GhostButton = ({
  label,
  onPress,
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
}): JSX.Element => (
  <Touchable
    accessibilityLabel={label}
    onPress={onPress}
    style={[styles.btn, styles.btnGhost, style]}
  >
    {icon}
    <Text style={[styles.btnText, { color: C.plum.ink }]}>{label}</Text>
  </Touchable>
);

const styles = StyleSheet.create({
  header: { paddingBottom: 15, paddingHorizontal: 14, overflow: 'hidden' },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  headerBack: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1, minWidth: 0 },
  headerTitle: {
    fontSize: 18,
    fontFamily: FONTS.serif,
    color: '#fff',
    letterSpacing: -0.3,
    lineHeight: 21,
  },
  headerSub: {
    fontSize: 11,
    fontFamily: FONTS.mono,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 1,
  },
  tabsRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabLabel: { fontSize: 13 },
  tabCount: { borderRadius: 999, paddingVertical: 1, paddingHorizontal: 6 },
  tabCountText: { fontSize: 9.5, fontFamily: FONTS.monoBold },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  chipDot: { width: 6, height: 6, borderRadius: 3 },
  chipText: { fontSize: 11, fontFamily: FONTS.sansSemibold },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 16,
    paddingVertical: 15,
    paddingHorizontal: 16,
  },
  subHead: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 11,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  btnPrimary: { backgroundColor: C.plum.solid },
  btnDisabled: { backgroundColor: T.surfaceAlt },
  btnGhost: { borderWidth: 1, borderColor: T.line, backgroundColor: T.surface },
  btnText: { fontSize: 13, fontFamily: FONTS.sansSemibold },
});
