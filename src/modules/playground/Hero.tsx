// The Playground home hero.
//
// Prototype: `linear-gradient(135deg, #1E1B26 0%, C.orange.ink 70%, C.orange.solid 100%)` with a
// clip-path hexagon bleeding off the top-right corner at `rgba(255,255,255,0.07)`.
// RN has no CSS gradient, so it is drawn with react-native-svg (same approach as gocode's hero)
// and sized from an onLayout measurement. Note the stops are NOT evenly spaced — 0 / 0.7 / 1.
//
// ⚠️ PLATFORM: the hexagon's `animation: lgn-float 9s` (a slow 12px bob) is intentionally NOT
// ported. It is decorative, it would run a native driver loop for the life of the screen on both
// platforms, and the design reads identically static.
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Icon, type IconProps } from './Icons';
import { FONTS, HERO_GRADIENT, HERO_LOCATIONS, T } from './theme';

/** Prototype hexagon clip-path, as polygon points inside a w×h box at (bx, by). */
const hexPoints = (bx: number, by: number, w: number, h: number): string =>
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

export interface HeroPill {
  icon: (p: IconProps) => JSX.Element;
  label: string;
}

export const Hero = ({
  onBack,
  brandLine,
  pills,
  children,
}: {
  onBack: () => void;
  /** The mono sub-line under "Playground", e.g. "SASTRA.ai · Practice". */
  brandLine: string;
  pills: HeroPill[];
  /** The headline + strapline block, so the copy stays with the screen that owns it. */
  children?: ReactNode;
}): JSX.Element => {
  const insets = useSafeAreaInsets();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent): void => {
    const { width, height } = e.nativeEvent.layout;
    if (width !== size.w || height !== size.h) setSize({ w: width, h: height });
  };

  return (
    <View style={[styles.hero, { paddingTop: insets.top + 16 }]} onLayout={onLayout}>
      {size.w > 0 && size.h > 0 ? (
        <Svg style={StyleSheet.absoluteFill} width={size.w} height={size.h}>
          <Defs>
            <LinearGradient
              id="pg-hero"
              x1="0"
              y1="0"
              x2={size.w}
              y2={size.h}
              gradientUnits="userSpaceOnUse"
            >
              {HERO_GRADIENT.map((c, i) => (
                <Stop key={c} offset={`${HERO_LOCATIONS[i]}`} stopColor={c} />
              ))}
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={size.w} height={size.h} fill="url(#pg-hero)" />
          {/* top: -38, right: -26, 150×150 */}
          <Polygon
            points={hexPoints(size.w - 150 + 26, -38, 150, 150)}
            fill="rgba(255,255,255,0.07)"
          />
        </Svg>
      ) : null}

      <View style={styles.row}>
        <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.back}>
          <Icon.chevronLeft size={17} color="#fff" />
        </Touchable>
        <View style={styles.badge}>
          <Icon.terminal size={17} color="#fff" />
        </View>
        <View style={styles.flex1}>
          <Text style={styles.name}>Playground</Text>
          <Text style={styles.brand}>{brandLine}</Text>
        </View>
      </View>

      {children}

      {pills.length > 0 ? (
        <View style={styles.pills}>
          {pills.map((p) => (
            <View key={p.label} style={styles.pill}>
              <p.icon size={13} color="#fff" />
              <Text style={styles.pillText}>{p.label}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
};

/** Prototype headline: serif 27 / lineHeight 1.12 → 30, letterSpacing -0.4, last phrase italic. */
export const HeroHeadline = ({
  lead,
  accent,
  sub,
}: {
  lead: string;
  accent: string;
  sub: string;
}): JSX.Element => (
  <>
    <Text style={styles.headline}>
      {lead}
      <Text style={styles.headlineAccent}>{accent}</Text>
    </Text>
    <Text style={styles.strap}>{sub}</Text>
  </>
);

const styles = StyleSheet.create({
  flex1: { flex: 1, minWidth: 0 },
  // padding: 16px 18px 20px (top replaced by the safe-area inset + 16).
  hero: {
    flexShrink: 0,
    overflow: 'hidden',
    paddingRight: 18,
    paddingBottom: 20,
    paddingLeft: 18,
    backgroundColor: T.ink,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 14 },
  back: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontFamily: FONTS.sansSemibold, fontSize: 15, color: '#fff' },
  brand: { fontFamily: FONTS.mono, fontSize: 11, color: 'rgba(255,255,255,0.72)' },
  headline: {
    fontFamily: FONTS.serif,
    fontSize: 27,
    lineHeight: 30,
    letterSpacing: -0.4,
    color: '#fff',
  },
  headlineAccent: { fontFamily: FONTS.serifItalic },
  strap: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.86)',
    marginTop: 7,
  },
  pills: { flexDirection: 'row', gap: 8, marginTop: 14 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  pillText: { fontFamily: FONTS.monoBold, fontSize: 12, color: '#fff' },
});
