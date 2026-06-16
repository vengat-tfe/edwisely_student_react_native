// Presentational atoms for the Assignment flow (transcribed from the prototype).
import { useState, type ReactNode } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

import { Icon } from '../Icons';
import { FONTS, GRAD_HEAD, GRAD_HERO, T } from '../theme';

export { Icon };

// Bottom-sheet shell (prototype .overlay/.sheet). Scroll-safe pattern: plain View
// backdrop + absolute Pressable for tap-to-dismiss + a non-Pressable sheet body. A RN
// Modal is a separate native root, so insets are passed in from the parent screen.
export const Sheet = ({
  onClose,
  insets,
  children,
}: {
  onClose: () => void;
  insets: EdgeInsets;
  children: ReactNode;
}): JSX.Element => (
  <Modal visible transparent animationType="fade" onRequestClose={onClose}>
    <View style={sheetStyles.overlay}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      <View style={[sheetStyles.sheet, { paddingBottom: 20 + insets.bottom }]}>
        <View style={sheetStyles.grab} />
        <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
          {children}
        </ScrollView>
      </View>
    </View>
  </Modal>
);

const sheetStyles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(18,16,14,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 18,
    paddingTop: 14,
    maxHeight: '82%',
  },
  grab: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: T.line,
    alignSelf: 'center',
    marginBottom: 12,
  },
});

// Rotated hexagon (prototype .hex clip-path), positioned by its top-left box.
const hex = (bx: number, by: number, w: number, h: number): string =>
  [
    [bx + 0.25 * w, by + 0.04 * h],
    [bx + 0.75 * w, by + 0.04 * h],
    [bx + w, by + 0.5 * h],
    [bx + 0.75 * w, by + 0.96 * h],
    [bx + 0.25 * w, by + 0.96 * h],
    [bx, by + 0.5 * h],
  ]
    .map(([x, y]) => `${x},${y}`)
    .join(' ');

// 135° gradient backdrop, self-measuring (react-native-svg % sizing doesn't fill
// reliably). `stops` are evenly mapped unless `offsets` is given.
const GradientFill = ({
  colors,
  offsets,
  id,
  hexBox,
}: {
  colors: readonly string[];
  offsets?: readonly number[];
  id: string;
  hexBox?: { size: number; top: number; right: number };
}): JSX.Element => {
  const [size, setSize] = useState({ w: 0, h: 0 });
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {size.w > 0 && size.h > 0 ? (
        <Svg width={size.w} height={size.h}>
          <Defs>
            <LinearGradient
              id={id}
              x1="0"
              y1="0"
              x2={size.w}
              y2={size.h}
              gradientUnits="userSpaceOnUse"
            >
              {colors.map((c, i) => (
                <Stop
                  key={i}
                  offset={offsets ? offsets[i] : i / (colors.length - 1)}
                  stopColor={c}
                />
              ))}
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={size.w} height={size.h} fill={`url(#${id})`} />
          {hexBox ? (
            <Polygon
              points={hex(
                size.w - hexBox.size + hexBox.right,
                hexBox.top,
                hexBox.size,
                hexBox.size,
              )}
              fill="rgba(255,255,255,0.09)"
            />
          ) : null}
        </Svg>
      ) : null}
    </View>
  );
};

// Instructions hero backdrop: 135deg #6B3E78 0% → #9A6AA8 55% → #B38FC4 100% + hexagon.
export const GradHead = (): JSX.Element => (
  <GradientFill
    colors={GRAD_HEAD}
    offsets={[0, 0.55, 1]}
    id="asg-head"
    hexBox={{ size: 180, top: -28, right: 32 }}
  />
);

// Results hero card backdrop: 135deg #9A6AA8 → #6B3E78 (no hexagon).
export const HeroGrad = (): JSX.Element => <GradientFill colors={GRAD_HERO} id="asg-hero" />;

// Progress ring (prototype results .ring).
export const Ring = ({
  pct,
  size = 64,
  stroke = 5,
  children,
}: {
  pct: number;
  size?: number;
  stroke?: number;
  children?: ReactNode;
}): JSX.Element => {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const off = c - (Math.min(100, pct) / 100) * c;
  const mid = size / 2;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle
          cx={mid}
          cy={mid}
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth={stroke}
        />
        <Circle
          cx={mid}
          cy={mid}
          r={r}
          fill="none"
          stroke="#fff"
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

// Renders a string containing <b>…</b> as inline bold segments (question text).
export const RichText = ({
  text,
  style,
  boldStyle,
}: {
  text: string;
  style?: StyleProp<TextStyle>;
  boldStyle?: StyleProp<TextStyle>;
}): JSX.Element => {
  const segments: { t: string; bold: boolean }[] = [];
  let bold = false;
  for (const part of text.split(/(<\/?b>)/)) {
    if (part === '<b>') bold = true;
    else if (part === '</b>') bold = false;
    else if (part) segments.push({ t: part, bold });
  }
  return (
    <Text style={style}>
      {segments.map((seg, i) => (
        <Text key={i} style={seg.bold ? [{ fontFamily: FONTS.sansBold }, boldStyle] : undefined}>
          {seg.t}
        </Text>
      ))}
    </Text>
  );
};
