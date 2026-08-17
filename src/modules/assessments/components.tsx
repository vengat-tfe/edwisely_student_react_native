// Shared presentational pieces for the Assessments flow (1:1 with the prototype).
import type { ReactNode } from 'react';
import { useState } from 'react';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

import { Touchable } from '@core/components';

import { FONTS, inkOn, PRIMARY, T } from './theme';

/** 135° gradient fill (2 or 3 stops) painted into its measured box — RN has no CSS
 *  gradient and percentage SVG sizes render unreliably. */
export const GradientFill = ({
  from,
  mid,
  to,
}: {
  from: string;
  mid?: string;
  to: string;
}): JSX.Element => {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const gid = `gh-${from}-${mid ?? ''}-${to}`.replace(/#/g, '');
  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setBox((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
      }}
    >
      {box.w > 0 && box.h > 0 ? (
        <Svg width={box.w} height={box.h}>
          <Defs>
            <LinearGradient
              id={gid}
              x1="0"
              y1="0"
              x2={box.w}
              y2={box.h}
              gradientUnits="userSpaceOnUse"
            >
              {[
                <Stop key="a" offset="0" stopColor={from} />,
                ...(mid ? [<Stop key="m" offset="0.52" stopColor={mid} />] : []),
                <Stop key="b" offset="1" stopColor={to} />,
              ]}
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={box.w} height={box.h} fill={`url(#${gid})`} />
        </Svg>
      ) : null}
    </View>
  );
};

/** Dark gradient hero used by Inbox / Intro / Submitted, with the floating hex. */
export const GradientHeader = ({
  from,
  mid,
  to,
  style,
  children,
}: {
  from: string;
  mid?: string;
  to: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}): JSX.Element => (
  <View style={[styles.heroBase, style]}>
    <GradientFill from={from} mid={mid} to={to} />
    <Svg width={170} height={170} style={styles.heroHex} pointerEvents="none">
      <Polygon
        points="42.5,6.8 127.5,6.8 170,85 127.5,163.2 42.5,163.2 0,85"
        fill="rgba(255,255,255,0.09)"
      />
    </Svg>
    {children}
  </View>
);

/** Hexagon-clipped icon badge (the prototype's clip-path hex). */
export const HexIcon = ({
  size = 46,
  from,
  to,
  children,
}: {
  size?: number;
  from: string;
  to: string;
  children: ReactNode;
}): JSX.Element => {
  const gid = `hx-${from}-${to}`.replace(/#/g, '');
  const p = (x: number, y: number): string => `${x * size},${y * size}`;
  const pts = [
    p(0.25, 0.04),
    p(0.75, 0.04),
    p(1, 0.5),
    p(0.75, 0.96),
    p(0.25, 0.96),
    p(0, 0.5),
  ].join(' ');
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to} />
          </LinearGradient>
        </Defs>
        <Polygon points={pts} fill={`url(#${gid})`} />
      </Svg>
      {children}
    </View>
  );
};

export const Chip = ({
  children,
  color = T.ink,
  bg = 'transparent',
  mono,
}: {
  children: ReactNode;
  color?: string;
  bg?: string;
  mono?: boolean;
}): JSX.Element => (
  <View style={[styles.chip, { backgroundColor: bg }]}>
    <Text style={{ fontFamily: mono ? FONTS.mono : FONTS.sansSemibold, fontSize: 11, color }}>
      {children}
    </Text>
  </View>
);

export const Bar = ({
  value,
  max = 100,
  color,
  height = 6,
  track = 'rgba(0,0,0,0.06)',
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

export const Eyebrow = ({
  children,
  color = T.muted,
  style,
}: {
  children: ReactNode;
  color?: string;
  style?: StyleProp<TextStyle>;
}): JSX.Element => <Text style={[styles.eyebrow, { color }, style]}>{children}</Text>;

export const SecHead = ({ label, eyebrow }: { label: string; eyebrow?: string }): JSX.Element => (
  <View style={styles.secHead}>
    <Text style={styles.secHeadLabel}>{label}</Text>
    {eyebrow ? <Text style={styles.secHeadEyebrow}>· {eyebrow}</Text> : null}
  </View>
);

/** Solid CTA matching the prototype's primaryBtn. */
export const PrimaryButton = ({
  label,
  onPress,
  bg = PRIMARY,
  height = 34,
  fontSize = 13,
  leading,
  trailing,
  disabled,
  loading,
  full,
  style,
}: {
  label: string;
  onPress?: () => void;
  bg?: string;
  height?: number;
  fontSize?: number;
  leading?: ReactNode;
  trailing?: ReactNode;
  disabled?: boolean;
  /** In-flight action: shows a spinner in place of the leading icon and blocks the press
   *  (also dims the button, like `disabled`). Use for per-step calls answered inline. */
  loading?: boolean;
  full?: boolean;
  style?: StyleProp<ViewStyle>;
}): JSX.Element => {
  const blocked = disabled || loading;
  return (
    <Touchable
      accessibilityLabel={label}
      onPress={() => {
        if (!blocked) onPress?.();
      }}
      style={[
        styles.primaryBtn,
        { backgroundColor: bg, height, opacity: blocked ? 0.5 : 1, shadowColor: bg },
        full ? { width: '100%' } : null,
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={inkOn(bg)} /> : leading}
      <Text style={{ fontFamily: FONTS.sansSemibold, fontSize, color: inkOn(bg) }}>{label}</Text>
      {loading ? null : trailing}
    </Touchable>
  );
};

export const cardStyle: ViewStyle = {
  backgroundColor: T.surface,
  borderWidth: 1,
  borderColor: T.line,
  borderRadius: 14,
  paddingVertical: 14,
  paddingHorizontal: 15,
};

const styles = StyleSheet.create({
  heroBase: { position: 'relative', overflow: 'hidden' },
  heroHex: { position: 'absolute', top: -36, right: -26 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  eyebrow: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  secHead: { flexDirection: 'row', alignItems: 'baseline', gap: 7, marginTop: 2, marginBottom: 10 },
  secHeadLabel: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink, letterSpacing: -0.1 },
  secHeadEyebrow: {
    fontSize: 10.5,
    color: T.mutedSoft,
    fontFamily: FONTS.mono,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    borderRadius: 9,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 2,
  },
});
