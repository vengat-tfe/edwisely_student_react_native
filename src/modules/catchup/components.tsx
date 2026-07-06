// Shared presentational pieces for the Catch-up module (1:1 with the prototype).
import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

import { Touchable } from '@core/components';

import { Icon, type IconName } from './Icons';
import { FONTS, ST, T, TONE, inkOn, type Tone } from './theme';

// ── card style helper ───────────────────────────────────────────────
export const cardStyle = {
  backgroundColor: T.surface,
  borderWidth: 1,
  borderColor: T.line,
  borderRadius: 14,
  padding: 14,
} as const;

// ── Chip ────────────────────────────────────────────────────────────
export const Chip = ({
  children,
  color = T.muted,
  bg = 'transparent',
  mono,
  icon,
  style,
}: {
  children: ReactNode;
  color?: string;
  bg?: string;
  mono?: boolean;
  icon?: ReactNode;
  style?: object;
}): JSX.Element => (
  <View style={[styles.chip, { backgroundColor: bg }, style]}>
    {icon}
    <Text style={{ color, fontSize: 11, fontFamily: mono ? FONTS.monoBold : FONTS.sansSemibold }}>
      {children}
    </Text>
  </View>
);

// ── Bar ─────────────────────────────────────────────────────────────
export const Bar = ({
  value,
  max = 100,
  color,
  height = 6,
  track = T.surfaceAlt,
  style,
}: {
  value: number;
  max?: number;
  color: string;
  height?: number;
  track?: string;
  style?: object;
}): JSX.Element => (
  <View
    style={[{ height, backgroundColor: track, borderRadius: height, overflow: 'hidden' }, style]}
  >
    <View
      style={{
        width: `${Math.min(100, Math.max(0, (value / max) * 100))}%`,
        height: '100%',
        backgroundColor: color,
        borderRadius: height,
      }}
    />
  </View>
);

// ── Ring (progress circle) ──────────────────────────────────────────
export const Ring = ({
  value,
  size = 46,
  stroke = 5,
  color,
  track = T.surfaceAlt,
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color: string;
  track?: string;
  children?: ReactNode;
}): JSX.Element => {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const off = circ - (Math.min(100, value) / 100) * circ;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={track}
            strokeWidth={stroke}
          />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeDasharray={`${circ}`}
            strokeDashoffset={off}
            strokeLinecap="round"
          />
        </G>
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
};

// ── PageHeader ──────────────────────────────────────────────────────
export const PageHeader = ({
  title,
  subtitle,
  onBack,
  right,
  topInset = 0,
}: {
  title: ReactNode;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
  topInset?: number;
}): JSX.Element => (
  <View style={[styles.pageHeader, { paddingTop: 14 + topInset }]}>
    {onBack ? (
      <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.backBtnLight}>
        <Icon.chevronLeft size={17} color={T.muted} />
      </Touchable>
    ) : null}
    <View style={{ flex: 1, minWidth: 0 }}>
      {typeof title === 'string' ? <Text style={styles.pageTitle}>{title}</Text> : title}
      {subtitle ? <Text style={styles.pageSub}>{subtitle}</Text> : null}
    </View>
    {right}
  </View>
);

// ── PrimaryButton ───────────────────────────────────────────────────
export const PrimaryButton = ({
  label,
  onPress,
  disabled,
  loading,
  tone = TONE,
  leftIcon,
  rightIcon,
  height = 46,
  fontSize = 14.5,
  radius = 9,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  tone?: Tone;
  leftIcon?: IconName;
  rightIcon?: IconName;
  height?: number;
  fontSize?: number;
  radius?: number;
  style?: object;
}): JSX.Element => {
  const fg = inkOn(tone.solid);
  const Lead = leftIcon ? Icon[leftIcon] : null;
  const Tail = rightIcon ? Icon[rightIcon] : null;
  return (
    <Touchable
      accessibilityLabel={label}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.primaryBtn,
        {
          backgroundColor: tone.solid,
          height,
          borderRadius: radius,
          opacity: disabled || loading ? 0.5 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {Lead ? <Lead size={Math.round(fontSize)} color={fg} /> : null}
          <Text style={[styles.primaryLabel, { color: fg, fontSize }]}>{label}</Text>
          {Tail ? <Tail size={Math.round(fontSize)} color={fg} /> : null}
        </View>
      )}
    </Touchable>
  );
};

// ── Segmented control (2 tabs) ──────────────────────────────────────
export const Segmented = ({
  options,
  value,
  onChange,
}: {
  options: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
}): JSX.Element => (
  <View style={styles.segmented}>
    {options.map((o) => {
      const on = o.id === value;
      return (
        <Touchable
          key={o.id}
          accessibilityLabel={o.label}
          onPress={() => onChange(o.id)}
          style={[styles.segItem, on ? styles.segItemOn : null]}
        >
          <Text
            style={{
              fontFamily: on ? FONTS.sansSemibold : FONTS.sansMedium,
              fontSize: 13,
              color: on ? T.ink : T.muted,
            }}
          >
            {o.label}
          </Text>
        </Touchable>
      );
    })}
  </View>
);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  center: { alignItems: 'center', justifyContent: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingVertical: 2,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  pageHeader: {
    paddingTop: 14,
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtnLight: {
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
    color: T.ink,
    letterSpacing: -0.4,
    lineHeight: 25,
  },
  pageSub: { fontSize: 11.5, color: T.muted, marginTop: 2, lineHeight: 16 },
  primaryBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryLabel: { fontFamily: FONTS.sansSemibold },
  segmented: {
    flexDirection: 'row',
    gap: 4,
    backgroundColor: T.surfaceAlt,
    padding: 4,
    borderRadius: 10,
    width: '100%',
  },
  segItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 8,
  },
  segItemOn: {
    backgroundColor: T.surface,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },
});

export { ST };
