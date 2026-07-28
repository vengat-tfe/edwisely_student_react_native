// Shared presentational pieces for the Personality module (1:1 with the prototype).
import { useState } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

import { Touchable } from '@core/components';

import { Icon } from './Icons';
import { FONTS, T, type Tone } from './theme';
import type { BigFiveTrait } from './types';

/** Rounded card with a measured 135° gradient bg + the decorative rotated hexagon. */
export const GradientHero = ({
  from,
  to,
  radius = 16,
  padding = 20,
  children,
}: {
  from: string;
  to: string;
  radius?: number;
  padding?: number;
  children: ReactNode;
}): JSX.Element => {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const gid = `ph-${from.replace('#', '')}-${to.replace('#', '')}`;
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
    <View
      style={{ borderRadius: radius, overflow: 'hidden', padding }}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
      }}
    >
      {size.w > 0 ? (
        <Svg style={StyleSheet.absoluteFill} width={size.w} height={size.h}>
          <Defs>
            <LinearGradient
              id={gid}
              x1="0"
              y1="0"
              x2={size.w}
              y2={size.h}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0" stopColor={from} />
              <Stop offset="1" stopColor={to} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={size.w} height={size.h} fill={`url(#${gid})`} />
          <G rotation={12} origin={`${size.w - 104}, 40`}>
            <Polygon points={hex(size.w - 184, -40, 160, 160)} fill="rgba(255,255,255,0.1)" />
          </G>
        </Svg>
      ) : null}
      {children}
    </View>
  );
};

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
  color,
}: {
  initials: string;
  size?: number;
  color: string;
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

export const PageHeader = ({
  title,
  subtitle,
  onBack,
  right,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  right?: ReactNode;
}): JSX.Element => (
  <View style={styles.pageHeader}>
    <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.backBtn}>
      <Icon.chevronLeft size={17} color={T.muted} />
    </Touchable>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.pageTitle} numberOfLines={1}>
        {title}
      </Text>
      {subtitle ? (
        <Text style={styles.pageSub} numberOfLines={2}>
          {subtitle}
        </Text>
      ) : null}
    </View>
    {right}
  </View>
);

export const SecHead = ({ label, eyebrow }: { label: string; eyebrow?: string }): JSX.Element => (
  <View style={styles.secHead}>
    <Text style={styles.secLabel}>{label}</Text>
    {eyebrow ? <Text style={styles.secEyebrow}>· {eyebrow}</Text> : null}
  </View>
);

export const TraitBar = ({
  trait,
  score,
  band,
}: {
  trait: BigFiveTrait;
  score: number;
  band: string;
}): JSX.Element => {
  const tone: Tone = trait.tone;
  return (
    <View>
      <View style={styles.traitTop}>
        <View style={[styles.traitKey, { backgroundColor: tone.soft }]}>
          <Text style={[styles.traitKeyText, { color: tone.ink }]}>{trait.key}</Text>
        </View>
        <Text style={styles.traitName}>{trait.name}</Text>
        <View style={[styles.bandPill, { backgroundColor: tone.soft }]}>
          <Text style={[styles.bandText, { color: tone.ink }]}>{band}</Text>
        </View>
        <Text style={styles.traitScore}>{score}</Text>
      </View>
      <Bar value={score} color={tone.solid} height={7} />
    </View>
  );
};

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 14,
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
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
  pageTitle: { fontFamily: FONTS.serif, fontSize: 23, color: T.ink, lineHeight: 26 },
  pageSub: { fontFamily: FONTS.sans, fontSize: 11.5, color: T.muted, marginTop: 2, lineHeight: 16 },
  secHead: { flexDirection: 'row', alignItems: 'baseline', gap: 7, marginBottom: 10 },
  secLabel: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  secEyebrow: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft, letterSpacing: 0.4 },
  traitTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 5 },
  traitKey: {
    width: 24,
    height: 24,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  traitKeyText: { fontFamily: FONTS.monoBold, fontSize: 12 },
  traitName: { flex: 1, fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
  bandPill: { paddingVertical: 2, paddingHorizontal: 8, borderRadius: 999 },
  bandText: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  traitScore: {
    fontFamily: FONTS.monoBold,
    fontSize: 13,
    color: T.ink,
    minWidth: 34,
    textAlign: 'right',
  },
});
