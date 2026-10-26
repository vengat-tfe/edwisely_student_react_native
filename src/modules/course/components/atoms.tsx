// Shared presentational atoms for the Course module (transcribed from the prototype).
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

import { Touchable } from '@core/components';

import { Icon, type IconProps } from '../Icons';
import { FONTS, inkOn, ORANGE, T, type Tone } from '../theme';
import type { ComponentType } from 'react';

export const Bar = ({
  value,
  max = 100,
  color,
  height = 6,
  track = 'rgba(0,0,0,0.06)',
  style,
}: {
  value: number;
  max?: number;
  color: string;
  height?: number;
  track?: string;
  style?: ViewStyle;
}): JSX.Element => (
  <View
    style={[{ height, backgroundColor: track, borderRadius: height, overflow: 'hidden' }, style]}
  >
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
  const mid = size / 2;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={mid} cy={mid} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <Circle
          cx={mid}
          cy={mid}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={c}
          strokeDashoffset={off}
          strokeLinecap="round"
          rotation={-90}
          origin={`${mid}, ${mid}`}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
        {children}
      </View>
    </View>
  );
};

// Solid plum avatar (prototype uses a 135° gradient; a solid plum reads the same at this size).
// With `uri` it shows the photo and falls back to the initials circle on load error.
export const Avatar = ({
  initials,
  size = 28,
  uri,
}: {
  initials: string;
  size?: number;
  uri?: string | null;
}): JSX.Element => {
  const [imgError, setImgError] = useState(false);
  if (uri && !imgError) {
    return (
      <Image
        source={{ uri }}
        onError={() => setImgError(true)}
        style={{ width: size, height: size, borderRadius: size, backgroundColor: T.surfaceAlt }}
      />
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size,
        backgroundColor: ORANGE.solid,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: '#fff', fontSize: size * 0.38, fontFamily: FONTS.sansBold }}>
        {initials}
      </Text>
    </View>
  );
};

// The prototype's clip-path hexagon, rotated like its `transform: rotate(12deg)` — the
// points are rotated about the box centre here (no view transform: SVG + transform crashes
// on the New Arch).
const HEX_ROT = (12 * Math.PI) / 180;
const hex = (bx: number, by: number, w: number, h: number): string => {
  const cx = bx + w / 2;
  const cy = by + h / 2;
  const cos = Math.cos(HEX_ROT);
  const sin = Math.sin(HEX_ROT);
  return [
    [bx + 0.25 * w, by + 0.04 * h],
    [bx + 0.75 * w, by + 0.04 * h],
    [bx + w, by + 0.5 * h],
    [bx + 0.75 * w, by + 0.96 * h],
    [bx + 0.25 * w, by + 0.96 * h],
    [bx, by + 0.5 * h],
  ]
    .map(([x, y]) => {
      const dx = (x as number) - cx;
      const dy = (y as number) - cy;
      return `${cx + dx * cos - dy * sin},${cy + dx * sin + dy * cos}`;
    })
    .join(' ');
};

// Diagonal plum gradient + the decorative rotated hexagon used on cards/hero.
export const GradientBg = ({
  width,
  height,
  tone,
  hexSize = 130,
  hexTop = -34,
  hexRight = -18,
  id,
}: {
  width: number;
  height: number;
  tone: Tone;
  hexSize?: number;
  hexTop?: number;
  hexRight?: number;
  id: string;
}): JSX.Element | null => {
  if (width <= 0 || height <= 0) return null;
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height} pointerEvents="none">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2={width} y2={height} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={tone.solid} />
          <Stop offset="1" stopColor={tone.ink} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width={width} height={height} fill={`url(#${id})`} />
      <Polygon
        // CSS `right: hexRight` → the box's left edge is width - size - right.
        points={hex(width - hexSize - hexRight, hexTop, hexSize, hexSize)}
        fill="rgba(255,255,255,0.1)"
      />
    </Svg>
  );
};

// Full-screen diagonal backdrop for overlays — prototype's
// `linear-gradient(160deg, tone.ink, #1d141f)`. Self-measures via onLayout and feeds
// explicit pixel dims to the SVG (react-native-svg's percentage sizing doesn't fill
// reliably, which left the bottom flat). The ~160° angle is set in user-space coords.
export const ScreenGradient = ({ tone, id }: { tone: Tone; id: string }): JSX.Element => {
  const [size, setSize] = useState({ w: 0, h: 0 });
  // 160° from CSS "to top" → direction (sin160, cos160) ≈ (0.342, -0.940); the
  // gradient runs top-ish-left to bottom-ish-right across the measured box.
  const x2 = size.w * 0.342;
  const y2 = size.h;
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {size.w > 0 && size.h > 0 ? (
        <Svg width={size.w} height={size.h}>
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2={x2} y2={y2} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={tone.ink} />
              <Stop offset="1" stopColor="#1d141f" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={size.w} height={size.h} fill={`url(#${id})`} />
        </Svg>
      ) : null}
    </View>
  );
};

export const SubHead = ({
  icon: Ic,
  label,
  eyebrow,
  right,
  color = ORANGE.solid,
}: {
  icon?: ComponentType<IconProps>;
  label: string;
  eyebrow?: string;
  right?: ReactNode;
  color?: string;
}): JSX.Element => (
  <View style={styles.subHead}>
    {Ic ? <Ic size={14} color={color} /> : null}
    <Text style={styles.subLabel} numberOfLines={1}>
      {label}
    </Text>
    {/* SGC-15/17: a long eyebrow ellipsizes on one line instead of spilling past the
        card's right edge. */}
    {eyebrow ? (
      <Text style={styles.subEyebrow} numberOfLines={1}>
        · {eyebrow}
      </Text>
    ) : null}
    {right ? <View style={{ marginLeft: 'auto' }}>{right}</View> : null}
  </View>
);

// Solid CTA (prototype primaryBtn). leadingIcon/trailingIcon are icon components.
export const SolidButton = ({
  label,
  onPress,
  tone,
  disabled,
  loading,
  leadingIcon: Lead,
  trailingIcon: Trail,
  height = 34,
  fontSize = 13,
  style,
}: {
  label: string;
  onPress: () => void;
  tone?: string;
  disabled?: boolean;
  loading?: boolean;
  leadingIcon?: ComponentType<IconProps>;
  trailingIcon?: ComponentType<IconProps>;
  height?: number;
  fontSize?: number;
  style?: ViewStyle;
}): JSX.Element => {
  const bg = tone ?? ORANGE.solid;
  const fg = inkOn(bg);
  return (
    <Touchable
      accessibilityLabel={label}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.solid,
        { backgroundColor: bg, height, opacity: disabled || loading ? 0.5 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {Lead ? <Lead size={Math.round(fontSize) + 1} color={fg} /> : null}
          <Text style={[styles.solidLabel, { color: fg, fontSize }]}>{label}</Text>
          {Trail ? <Trail size={Math.round(fontSize) + 1} color={fg} /> : null}
        </View>
      )}
    </Touchable>
  );
};

// Outlined CTA (prototype ghostBtn).
export const GhostButton = ({
  label,
  onPress,
  tone,
  leadingIcon: Lead,
  trailingIcon: Trail,
  height = 34,
}: {
  label: string;
  onPress: () => void;
  tone: Tone;
  leadingIcon?: ComponentType<IconProps>;
  trailingIcon?: ComponentType<IconProps>;
  height?: number;
}): JSX.Element => (
  <Touchable
    accessibilityLabel={label}
    onPress={onPress}
    style={[styles.ghost, { height, borderColor: tone.solid }]}
  >
    <View style={styles.row}>
      {Lead ? <Lead size={13} color={tone.ink} /> : null}
      <Text style={[styles.ghostLabel, { color: tone.ink }]}>{label}</Text>
      {Trail ? <Trail size={13} color={tone.ink} /> : null}
    </View>
  </Touchable>
);

export { Icon };

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  subHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 11 },
  subLabel: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink },
  subEyebrow: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    flexShrink: 1,
  },
  solid: { borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  solidLabel: { fontFamily: FONTS.sansSemibold },
  ghost: {
    borderRadius: 9,
    borderWidth: 1,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  ghostLabel: { fontFamily: FONTS.sansSemibold, fontSize: 12.5 },
});
