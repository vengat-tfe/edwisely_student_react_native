// Shared presentational pieces for the Projects module (1:1 with the prototype).
import { useState } from 'react';
import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

import { Touchable } from '@core/components';

import { Icon } from './Icons';
import { FONTS, inkOn, PT, T, type Tone } from './theme';
import type { ProjFile } from './types';

export const Chip = ({
  children,
  color = 'currentColor',
  bg = 'transparent',
  mono,
  icon,
}: {
  children: ReactNode;
  color?: string;
  bg?: string;
  mono?: boolean;
  icon?: ReactNode;
}): JSX.Element => (
  <View style={[styles.chip, { backgroundColor: bg }]}>
    {icon}
    <Text style={{ color, fontSize: 11, fontFamily: mono ? FONTS.mono : FONTS.sansSemibold }}>
      {children}
    </Text>
  </View>
);

export const Eyebrow = ({
  children,
  color = T.muted,
  style,
}: {
  children: ReactNode;
  color?: string;
  style?: object;
}): JSX.Element => <Text style={[styles.eyebrow, { color }, style]}>{children}</Text>;

export const Bar = ({
  value,
  max = 100,
  color,
  height = 6,
  track = T.surfaceAlt,
}: {
  value: number;
  max?: number;
  color: string;
  height?: number;
  track?: string;
}): JSX.Element => (
  <View style={{ height, backgroundColor: track, borderRadius: height, overflow: 'hidden' }}>
    <View
      style={{
        width: `${Math.min(100, (value / max) * 100)}%`,
        height: '100%',
        backgroundColor: color,
        borderRadius: height,
      }}
    />
  </View>
);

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

export const Avatar = ({
  initials,
  size = 34,
  color = PT.solid,
}: {
  initials: string;
  size?: number;
  color?: string;
}): JSX.Element => (
  <View
    style={{
      width: size,
      height: size,
      borderRadius: size,
      backgroundColor: color,
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    <Text style={{ color: '#fff', fontSize: size * 0.38, fontFamily: FONTS.sansBold }}>
      {initials}
    </Text>
  </View>
);

export const ClampText = ({
  text,
  lines = 3,
  style,
}: {
  text: string;
  lines?: number;
  style?: object;
}): JSX.Element => {
  const [open, setOpen] = useState(false);
  const long = (text || '').length > 150;
  return (
    <View>
      <Text style={style} numberOfLines={open ? undefined : lines}>
        {text}
      </Text>
      {long ? (
        <Touchable
          accessibilityLabel={open ? 'Show less' : 'Show more'}
          onPress={() => setOpen((o) => !o)}
        >
          <Text style={styles.clampToggle}>{open ? 'Show less' : 'Show more'}</Text>
        </Touchable>
      ) : null}
    </View>
  );
};

export const PrimaryButton = ({
  label,
  onPress,
  disabled,
  loading,
  tone = PT,
  icon,
  height = 44,
  fontSize = 14,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  tone?: Tone;
  icon?: 'check' | 'plus' | 'arrowUp' | null;
  height?: number;
  fontSize?: number;
}): JSX.Element => {
  const fg = inkOn(tone.solid);
  const Lead =
    icon === 'check'
      ? Icon.check
      : icon === 'plus'
        ? Icon.plus
        : icon === 'arrowUp'
          ? Icon.arrowUp
          : null;
  return (
    <Touchable
      accessibilityLabel={label}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.primaryBtn,
        { backgroundColor: tone.solid, height, opacity: disabled || loading ? 0.5 : 1 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {Lead ? <Lead size={15} color={fg} /> : null}
          <Text style={[styles.primaryLabel, { color: fg, fontSize }]}>{label}</Text>
        </View>
      )}
    </Touchable>
  );
};

export const FileRow = ({
  f,
  onView,
}: {
  f: ProjFile;
  onView: (f: ProjFile) => void;
}): JSX.Element => {
  const ext = (f.name.split('.').pop() || '').toLowerCase();
  return (
    <Touchable
      accessibilityLabel={`View ${f.name}`}
      onPress={() => onView(f)}
      style={styles.fileRow}
    >
      <View style={styles.fileIcon}>
        <Icon.docs size={14} color={PT.solid} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.fileName} numberOfLines={1}>
          {f.name}
        </Text>
        <Text style={styles.fileMeta}>
          {(ext || 'file').toUpperCase()} · {f.size}
        </Text>
      </View>
      <View style={styles.row}>
        <Icon.eye size={14} color={PT.solid} />
        <Text style={styles.fileView}>View</Text>
      </View>
    </Touchable>
  );
};

export const SubHeader = ({
  title,
  sub,
  stepNo,
  stepTotal,
  onBack,
}: {
  title: string;
  sub: string;
  stepNo: number;
  stepTotal: number;
  onBack: () => void;
}): JSX.Element => (
  <View style={styles.subHeader}>
    <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.subBackBtn}>
      <Icon.chevronLeft size={16} color={T.muted} />
    </Touchable>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.subTitle} numberOfLines={1}>
        {title}
      </Text>
      <Text style={styles.subSub} numberOfLines={1}>
        {sub}
      </Text>
    </View>
    <View style={styles.stepPill}>
      <Text style={styles.stepPillText}>
        {stepNo}/{stepTotal}
      </Text>
    </View>
  </View>
);

/** Plum gradient hero background (measured pixels — % gradients don't resolve on Android). */
export const GradientBg = ({
  width,
  height,
  from,
  to,
  extra,
}: {
  width: number;
  height: number;
  from: string;
  to: string;
  extra?: string;
}): JSX.Element | null => {
  if (width <= 0 || height <= 0) return null;
  const hex = (bx: number, by: number, w: number, h: number): string =>
    [
      [bx + 0.25 * w, by + 0.04 * h],
      [bx + 0.75 * w, by + 0.04 * h],
      [bx + 1.0 * w, by + 0.5 * h],
      [bx + 0.75 * w, by + 0.96 * h],
      [bx + 0.25 * w, by + 0.96 * h],
      [bx, by + 0.5 * h],
    ]
      .map(([x, y]) => `${x},${y}`)
      .join(' ');
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
      <Defs>
        <LinearGradient
          id="proj-hero"
          x1="0"
          y1="0"
          x2={width}
          y2={height}
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor={from} />
          <Stop offset="0.6" stopColor={to} />
          <Stop offset="1" stopColor={extra ?? to} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width={width} height={height} fill="url(#proj-hero)" />
      <Polygon points={hex(width - 124, -30, 150, 150)} fill="rgba(255,255,255,0.09)" />
    </Svg>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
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
  eyebrow: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  primaryBtn: {
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryLabel: { fontFamily: FONTS.sansSemibold },
  clampToggle: { marginTop: 4, color: PT.ink, fontFamily: FONTS.sansBold, fontSize: 12 },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 10,
    paddingHorizontal: 13,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 11,
    marginBottom: 7,
  },
  fileIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: PT.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileName: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
  fileMeta: { fontSize: 11, color: T.mutedSoft, fontFamily: FONTS.mono },
  fileView: { fontSize: 11.5, fontFamily: FONTS.monoBold, color: PT.ink },
  subHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  subBackBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  subSub: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
  stepPill: {
    backgroundColor: PT.soft,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  stepPillText: { fontSize: 11, fontFamily: FONTS.monoBold, color: PT.ink },
});
