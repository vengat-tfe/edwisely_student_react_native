// Shared dashboard primitives, transcribed 1:1 from the prototype (Ring, Bar,
// SubHead, gradient fill + hexagon decoration). Kept LOCAL to the module.
import { useId, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { C, FONTS, T } from '../theme';

const noop = (): void => {};

// A regular hexagon point string matching the prototype's clip-path
// polygon(25% 4%, 75% 4%, 100% 50%, 75% 96%, 25% 96%, 0% 50%).
export const hexPoints = (x: number, y: number, w: number, h: number): string =>
  [
    [x + 0.25 * w, y + 0.04 * h],
    [x + 0.75 * w, y + 0.04 * h],
    [x + w, y + 0.5 * h],
    [x + 0.75 * w, y + 0.96 * h],
    [x + 0.25 * w, y + 0.96 * h],
    [x, y + 0.5 * h],
  ]
    .map(([px, py]) => `${px},${py}`)
    .join(' ');

// An absolute-fill linear-gradient background (RN has no CSS gradient). Measures its
// own box via onLayout and fills it with an SVG gradient in USER-SPACE px — RN-svg
// percentage dims are unreliable without explicit Svg width/height (the proven
// HeroBg pattern). `dir` 135 ≈ top-left→bottom-right; 165 ≈ steeper/more vertical.
export const GradientFill = ({
  colors,
  dir = 135,
}: {
  colors: readonly string[];
  dir?: number;
}): JSX.Element => {
  const id = useId();
  const [s, setS] = useState({ w: 0, h: 0 });
  // Gradient vector in px (userSpaceOnUse), mapping the two prototype directions.
  const x2 = dir >= 160 ? s.w * 0.4 : s.w;
  const y2 = dir >= 160 ? s.h * 1.2 : s.h;
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setS((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
      }}
    >
      {s.w > 0 && s.h > 0 ? (
        <Svg width={s.w} height={s.h}>
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2={x2} y2={y2} gradientUnits="userSpaceOnUse">
              {colors.map((c, i) => (
                <Stop key={i} offset={i / (colors.length - 1)} stopColor={c} />
              ))}
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={s.w} height={s.h} fill={`url(#${id})`} />
        </Svg>
      ) : null}
    </View>
  );
};

// A single translucent decorative hexagon, placed by absolute corner offsets.
export const HexDecor = ({
  size,
  top,
  right,
  bottom,
  left,
  opacity = 0.1,
}: {
  size: number;
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
  opacity?: number;
}): JSX.Element => (
  <View
    style={{ position: 'absolute', top, right, bottom, left, width: size, height: size }}
    pointerEvents="none"
  >
    <Svg width={size} height={size}>
      <Polygon points={hexPoints(0, 0, size, size)} fill={`rgba(255,255,255,${opacity})`} />
    </Svg>
  </View>
);

// A solid hexagon icon badge with a gradient fill + centered children (prototype `HexIcon`).
export const HexIcon = ({
  size = 46,
  colors,
  children,
}: {
  size?: number;
  colors: readonly [string, string];
  children?: ReactNode;
}): JSX.Element => {
  const id = useId();
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2={size} y2={size} gradientUnits="userSpaceOnUse">
            <Stop offset={0} stopColor={colors[0]} />
            <Stop offset={1} stopColor={colors[1]} />
          </LinearGradient>
        </Defs>
        <Polygon points={hexPoints(0, 0, size, size)} fill={`url(#${id})`} />
      </Svg>
      {children}
    </View>
  );
};

// A gradient circle with initials (prototype `Avatar`).
export const Avatar = ({
  initials,
  size = 34,
  colors,
}: {
  initials: string;
  size?: number;
  colors: readonly [string, string];
}): JSX.Element => (
  <View
    style={{
      width: size,
      height: size,
      borderRadius: size,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    <GradientFill colors={colors} />
    <Text style={{ fontSize: size * 0.38, fontFamily: FONTS.sansBold, color: '#fff' }}>
      {initials}
    </Text>
  </View>
);

// Circular progress ring (prototype `Ring`). `value` 0–100.
export const Ring = ({
  value,
  size = 46,
  stroke = 5,
  color,
  track = 'rgba(0,0,0,0.08)',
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
  const c = 2 * Math.PI * r;
  const off = c - (Math.min(100, value) / 100) * c;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg
        width={size}
        height={size}
        style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}
      >
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={c}
          strokeDashoffset={off}
          strokeLinecap="round"
        />
      </Svg>
      {children}
    </View>
  );
};

// Thin progress bar (prototype `Bar`).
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

// Section header — uppercase mono label + optional right-aligned action link.
export const SubHead = ({
  label,
  action,
  onAction,
}: {
  label: string;
  action?: string;
  onAction?: () => void;
}): JSX.Element => (
  <View style={styles.subHead}>
    <Text style={styles.subLabel}>{label}</Text>
    {action ? (
      <Touchable accessibilityLabel={action} onPress={onAction ?? noop} style={styles.subAction}>
        <Text style={styles.subActionText}>{action}</Text>
        <Icon.chevronRight size={12} color={C.orange.solid} />
      </Touchable>
    ) : null}
  </View>
);

const styles = StyleSheet.create({
  subHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 11,
  },
  subLabel: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  subAction: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  subActionText: { fontSize: 11.5, fontFamily: FONTS.sansSemibold, color: C.orange.ink },
});
